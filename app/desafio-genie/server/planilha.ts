import { createHash } from 'node:crypto';
import express, { type Application, type Request, type Response } from 'express';
import { ErroDados, host, sqlPessoa, tokenDe } from './genieOne';
import { AREAS, areaDe } from './jornada';
import { blocosDaAba, csvDoBloco, detectarCabecalho, letraColuna, nomesColunas, normalizarCsv } from '../shared/planilhaNormal';
import { lerXlsx } from './xlsx';

/**
 * "Subir minha planilha" (JORNADA=dados): private by construction. With the person's own token, the app creates a volume that
 * belongs to the person (CREATE VOLUME, owner = the person), writes the file there (Files API, scope files) and creates the
 * table (CREATE TABLE AS read_files, scope sql, owner = the person). The app never grants anything, so no one else in the area
 * reads the file or the table (the schema gives the group only USE SCHEMA, CREATE TABLE and CREATE VOLUME, never SELECT or
 * READ VOLUME). The app service principal never touches the file.
 */
const LIMITE = 20 * 1024 * 1024;
const FORMATOS: Record<string, string> = { csv: 'csv', txt: 'csv', tsv: 'csv', xlsx: 'excel', xls: 'excel', xlsm: 'excel' };
/** Formats that read_files does not open: the message tells how to save them. */
const OUTROS: Record<string, string> = { ods: 'LibreOffice', numbers: 'Numbers', gsheet: 'Google Sheets', xlsb: 'Excel binário' };
const MAX_ABAS = 5;
const MAX_TABELAS = 10;
/** Clean CSV of one table block of a workbook: numeric cells come as Brazilian decimals (numeroCelula), so the pt-BR rules apply to all. */
export const normalizarBloco = (csv: string) => normalizarCsv(new TextEncoder().encode(csv));

/** Reads a workbook in the app server (no extra library) and splits report-like sheets into table blocks. */
export function lerExcel(buf: Buffer): { blocos: { aba: string; titulo: string | null; csv: string }[]; abasSemCalculo: string[] } {
  const blocos: { aba: string; titulo: string | null; csv: string }[] = []; const abasSemCalculo: string[] = [];
  for (const a of lerXlsx(buf)) {
    if (a.formulasSemValor > 0) abasSemCalculo.push(a.nome);
    for (const b of blocosDaAba(a.grade)) blocos.push({ aba: a.nome, titulo: b.titulo, csv: csvDoBloco(b) });
  }
  return { blocos, abasSemCalculo };
}

const ascii = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Safe identifier part: letters, digits and _, starting with a letter, cut to n characters. */
export const ident = (s: string, n: number) => { const x = ascii(s).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, n).replace(/_+$/, ''); return /^[a-z]/.test(x) ? x : `p_${x}`.slice(0, n); };
/** Table of a spreadsheet: <user>_<file>, unique per person and file name (sending again replaces it). */
export function nomeTabela(email: string, arquivo: string): string {
  // Long file names keep their start plus a short hash of the whole name, so "relatorio_v1" and "relatorio_v2" never collide.
  const inteiro = ident(arquivo.replace(/\.[^.]+$/, ''), 200);
  const parte = inteiro.length <= 24 ? inteiro : `${inteiro.slice(0, 17).replace(/_+$/, '')}_${createHash('sha1').update(inteiro).digest('hex').slice(0, 6)}`;
  return `${pessoa(email, 18)}_${parte}`;
}
/**
 * The person in a name: the part before @ plus a short hash of the whole e-mail, so two people with the same name in different
 * domains (joao.silva@empresa and joao.silva@subsidiaria) never share a volume or a table.
 */
function pessoa(email: string, n: number): string {
  return `${ident(email.split('@')[0], n)}_${createHash('sha1').update(email.trim().toLowerCase()).digest('hex').slice(0, 5)}`;
}
/** Table title of a block for the name: no numbering ("1.", "2)"), no text in parentheses, short. */
export const nomeBloco = (titulo: string) => ident(titulo.replace(/\([^)]*\)/g, ' ').replace(/^\s*\d+(?:\.\d+)*\s*[.)\-:]?\s+/, ''), 28);
/** File name and sheet part of a stored row (old rows kept "file · sheet" in arquivo). */
export function partesLinha(arquivo: string, parte: string | null): { arquivo: string; parte: string | null } {
  if (parte) return { arquivo, parte };
  const i = arquivo.indexOf(' · ');
  return i < 0 ? { arquivo, parte: null } : { arquivo: arquivo.slice(0, i), parte: arquivo.slice(i + 3) };
}
/** The person's private volume in the area spreadsheet schema: u_<user>. */
export const volumeDe = (email: string) => `u_${pessoa(email, 36)}`;
/** CSV separator from the first line: Brazilian spreadsheets usually export with ";". */
export function separador(primeiraLinha: string): string {
  const n = (c: string) => primeiraLinha.split(c).length - 1;
  return [';', ',', '\t'].sort((a, b) => n(b) - n(a))[0];
}
const valido = (fq: string) => /^[\w-]+\.[\w-]+$/.test(fq);
const cite = (fq: string) => fq.split('.').map((p) => `\`${p.replace(/`/g, '')}\``).join('.');
/** A column name as one identifier: names such as "Qtd." keep their dots (cite would split them). */
export const citeCol = (c: string) => '`' + c.replace(/`/g, '``') + '`';
/** Own keys only: "constructor" or "toString" are not formats. */
export const doMapa = (m: Record<string, string>, k: string): string | undefined => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : undefined);

interface Ctx {
  q: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  S: string; userOf: (req: Request) => string;
}

export function rotasPlanilha(app: Application, { q, S, userOf }: Ctx): void {
  const rota = (fn: (req: Request, res: Response) => Promise<void>) => async (req: Request, res: Response) => {
    try { await fn(req, res); } catch (e) {
      if (!(e instanceof ErroDados)) console.error('[planilha]', e);
      if (!res.headersSent) res.status(e instanceof ErroDados ? e.status : 500).json({ error: e instanceof ErroDados ? e.message : 'Erro interno' });
    }
  };
  app.get('/api/dados/planilhas', rota(async (req, res) => {
    const { rows } = await q(`SELECT id, arquivo, parte, tabela, linhas, colunas, criado_em FROM ${S}.planilha WHERE email = $1 ORDER BY criado_em DESC, id`, [userOf(req)]);
    res.json({ planilhas: rows.map((r) => ({ id: String(r.id), ...partesLinha(String(r.arquivo), typeof r.parte === 'string' ? r.parte : null), tabela: String(r.tabela), linhas: Number(r.linhas ?? 0), colunas: Number(r.colunas ?? 0),
      criadoEm: r.criado_em instanceof Date ? r.criado_em.toISOString() : String(r.criado_em) })) });
  }));

  /** Rows of one file of the person (old rows kept "file · sheet" in arquivo). */
  const linhasDoArquivo = async (email: string, arquivo: string) => (await q(`SELECT id, tabela FROM ${S}.planilha WHERE email = $1 AND (arquivo = $2 OR (parte IS NULL AND arquivo LIKE $3))`,
    [email, arquivo, `${arquivo.replace(/[\\%_]/g, (m) => `\\${m}`)} · %`])).rows.map((r) => ({ id: String(r.id), tabela: String(r.tabela) }));
  /** Drops a table of the person, with her login, only inside the spreadsheet schema of her area. False when it was not dropped. */
  const apagarTabela = async (tok: string, fq: string, schema: string): Promise<boolean> => {
    if (!fq.toLowerCase().startsWith(`${schema.toLowerCase()}.`) || fq.split('.').length !== 3) return false;
    try { await sqlPessoa(tok, `DROP TABLE IF EXISTS ${cite(fq)}`, []); return true; } catch (e) { console.error('[planilha] drop', fq, (e as Error).message); return false; }
  };

  // Delete a spreadsheet: its tables (the person owns them), its files in the private volume and the app rows.
  app.delete('/api/dados/planilha', rota(async (req, res) => {
    if (!AREAS) throw new ErroDados(404, 'A jornada Seus dados não está ativa neste app.');
    const arquivo = (typeof req.query.arquivo === 'string' ? req.query.arquivo : '').trim().slice(0, 120);
    if (!arquivo) throw new ErroDados(400, 'Diga qual planilha excluir.');
    const email = userOf(req);
    const area = (await q(`SELECT area FROM ${S}.participante WHERE email = $1`, [email])).rows[0]?.area;
    const a = areaDe(typeof area === 'string' ? area : null, AREAS);
    if (!a.schemaPlanilhas || !valido(a.schemaPlanilhas)) throw new ErroDados(400, 'A sua área ainda não tem um lugar para planilhas.');
    const tok = tokenDe(req);
    const linhas = await linhasDoArquivo(email, arquivo);
    if (!linhas.length) { res.json({ ok: true, tabelas: 0 }); return; }
    const apagadas: typeof linhas = [];
    for (const r of linhas) if (await apagarTabela(tok, r.tabela, a.schemaPlanilhas)) apagadas.push(r);
    // Only the rows of tables that are really gone are removed, so a failed drop can be retried.
    if (apagadas.length) await q(`DELETE FROM ${S}.planilha WHERE id = ANY($1::bigint[])`, [apagadas.map((r) => r.id)]);
    if (apagadas.length < linhas.length) throw new ErroDados(502, 'Não consegui apagar todas as tabelas. Tente de novo em instantes.');
    // Files of this spreadsheet in u_<person>: the upload (<base>.<ext>) and the clean CSVs (<base>.<...>.csv).
    const [cat, sch] = a.schemaPlanilhas.split('.');
    const dir = `/Volumes/${cat}/${sch}/${volumeDe(email)}`;
    const base = nomeTabela(email, arquivo);
    const pedir = (path: string, init: RequestInit = {}) => fetch(`${host()}${path}`, { ...init, headers: { Authorization: `Bearer ${tok}` }, signal: AbortSignal.timeout(30_000) });
    const l = await pedir(`/api/2.0/fs/directories${dir}`).catch(() => null);
    const itens = l && l.ok ? (((await l.json().catch(() => ({}))) as { contents?: { name?: string; is_directory?: boolean }[] }).contents ?? []) : [];
    for (const f of itens) if (!f.is_directory && f.name && f.name.startsWith(`${base}.`)) await pedir(`/api/2.0/fs/files${dir}/${encodeURIComponent(f.name)}`, { method: 'DELETE' }).catch(() => null);
    res.json({ ok: true, tabelas: linhas.length });
  }));

  app.post('/api/dados/planilha', express.raw({ type: '*/*', limit: LIMITE }), rota(async (req, res) => {
    if (!AREAS) throw new ErroDados(404, 'A jornada Seus dados não está ativa neste app.');
    const arquivo = (typeof req.query.nome === 'string' ? req.query.nome : '').trim().slice(0, 120);
    const ext = arquivo.split('.').pop()?.toLowerCase() ?? '';
    const formato = doMapa(FORMATOS, ext);
    if (!formato) throw new ErroDados(400, doMapa(OUTROS, ext) ? `Arquivos do ${doMapa(OUTROS, ext)} não abrem direto: salve como Excel (.xlsx) ou CSV e envie de novo.` : 'Envie uma planilha Excel (.xlsx, .xls, .xlsm) ou um arquivo de texto (.csv, .tsv, .txt).');
    const corpo = req.body as Buffer;
    if (!Buffer.isBuffer(corpo) || corpo.length === 0) throw new ErroDados(400, 'O arquivo está vazio.');
    const email = userOf(req);
    const area = (await q(`SELECT area FROM ${S}.participante WHERE email = $1`, [email])).rows[0]?.area;
    if (typeof area !== 'string' || !area) throw new ErroDados(400, 'Faça o cadastro antes de subir a planilha.');
    const a = areaDe(area, AREAS);
    if (!a.schemaPlanilhas || !valido(a.schemaPlanilhas)) throw new ErroDados(400, 'A sua área ainda não tem um lugar para planilhas. Avise os embaixadores.');
    const tok = tokenDe(req);
    const [cat, sch] = a.schemaPlanilhas.split('.');
    const tabela = nomeTabela(email, arquivo);
    const vol = volumeDe(email);
    const caminho = `/Volumes/${cat}/${sch}/${vol}/${tabela}.${ext}`;
    // The private volume, created by the person (owner = the person). Idempotent.
    try {
      await sqlPessoa(tok, `CREATE VOLUME IF NOT EXISTS ${cite(`${cat}.${sch}.${vol}`)} COMMENT 'Planilhas de ${email.replace(/'/g, '')} no Desafio Genie (privado: só a dona ou o dono lê)'`, []);
    } catch (e) {
      if (/PERMISSION|privilege|not authorized/i.test((e as Error).message)) throw new ErroDados(403, `Você ainda não tem permissão para guardar planilhas em ${a.schemaPlanilhas}. Peça ao time de dados (CREATE VOLUME e CREATE TABLE no schema).`);
      throw e;
    }
    // Files API with the person's token.
    const pedir = (path: string, init: RequestInit) => fetch(`${host()}${path}`, { ...init, headers: { Authorization: `Bearer ${tok}`, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(120_000) });
    const up = await pedir(`/api/2.0/fs/files${caminho}?overwrite=true`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: new Uint8Array(corpo) });
    if (up.status === 401 || up.status === 403) throw new ErroDados(403, `Você ainda não tem permissão para gravar no seu volume em ${a.schemaPlanilhas}. Peça ao time de dados.`);
    if (!up.ok) throw new ErroDados(502, `Não foi possível gravar o arquivo (${up.status}).`);
    const comentario = (aba?: string) => `Planilha de ${a.nome} enviada por ${email} em ${new Date().toISOString().slice(0, 10)} pelo Desafio Genie (arquivo ${arquivo}${aba ? `, aba ${aba}` : ''}).`.replace(/'/g, '');
    const lit = (x: string) => `'${x.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
    const erroSql = (e: unknown): never => {
      const m = (e as Error).message;
      if (/PERMISSION|privilege|not authorized/i.test(m)) throw new ErroDados(403, `Você ainda não tem permissão para criar tabelas em ${a.schemaPlanilhas}. Peça ao time de dados (CREATE TABLE no schema).`);
      // Known problems in plain words; the technical detail goes after "Detalhe:" (the screen keeps it closed).
      const simples = /password|encrypt/i.test(m) ? 'A planilha está protegida por senha. Tire a senha no Excel e envie de novo.'
        : /SHEET_NOT_FOUND|DATA_ADDRESS/i.test(m) ? 'Não encontrei uma aba com dados. Confira se a planilha tem um cabeçalho e linhas abaixo dele.'
        : /UNABLE_TO_INFER_SCHEMA|EMPTY|no data/i.test(m) ? 'A planilha não tem dados que eu consiga ler. Confira se há um cabeçalho e linhas com valores.'
        : /MALFORMED|CORRUPT|zip|not a valid/i.test(m) ? 'O arquivo parece corrompido ou não é uma planilha. Abra no Excel, salve como .xlsx e envie de novo.'
        : 'Não consegui ler a planilha. Abra no Excel, salve como .xlsx e envie de novo.';
      throw new ErroDados(400, `${simples}\nDetalhe: ${m.slice(0, 200)}`);
    };
    /** One table from a read_files source: clean column names, no empty rows, the person as owner. */
    const criar = async (fq: string, fonte: string, aba?: string) => {
      const desc = await sqlPessoa(tok, `DESCRIBE QUERY SELECT * FROM ${fonte}`, []).catch(erroSql);
      const orig = desc.map((r) => String(r[0])).filter((c) => c !== '_rescued_data');
      if (!orig.length) throw new ErroDados(400, 'A planilha não tem colunas.');
      const limpos = nomesColunas(orig);
      const sel = orig.map((c, i) => `${citeCol(c)} AS ${citeCol(limpos[i])}`).join(', ');
      const algum = `coalesce(${orig.map((c) => `cast(${citeCol(c)} AS STRING)`).join(', ')}) IS NOT NULL`;
      await sqlPessoa(tok, `CREATE OR REPLACE TABLE ${cite(fq)} COMMENT ${lit(comentario(aba))} AS SELECT ${sel} FROM ${fonte} WHERE ${algum}`, []).catch(erroSql);
      const [[linhas]] = await sqlPessoa(tok, `SELECT COUNT(*) FROM ${cite(fq)}`, []);
      return { tabela: fq, linhas: Number(linhas ?? 0), colunas: limpos, aba: aba ?? null };
    };
    const criadas: { tabela: string; linhas: number; colunas: string[]; aba: string | null }[] = [];
    const registrar = (lista: typeof criadas) => lista.reduce((p, c) => p.then(() => q(`INSERT INTO ${S}.planilha (email, area, arquivo, parte, tabela, linhas, colunas) VALUES ($1, $2, $3, $4, $5, $6, $7)`, [email, a.nome, arquivo, c.aba, c.tabela, c.linhas, c.colunas.length]).then(() => undefined)), Promise.resolve());
    // If block N fails, tables 1..N-1 already exist: they are registered before the error goes up, so none is left without a record.
    try {
      if (formato === 'csv') {
        // Any CSV/TXT/TSV is normalized here (encoding, separator, header row, Brazilian numbers and dates) before the lake.
        const n = normalizarCsv(new Uint8Array(corpo));
        if (!n.colunas.length || n.linhas === 0) throw new ErroDados(400, 'Não encontrei linhas com dados na planilha.');
        const limpo = caminho.replace(/\.[^.]+$/, '.limpo.csv');
        const up2 = await pedir(`/api/2.0/fs/files${limpo}?overwrite=true`, { method: 'PUT', headers: { 'Content-Type': 'text/csv' }, body: new TextEncoder().encode(n.csv) });
        if (!up2.ok) throw new ErroDados(502, `Não foi possível gravar o arquivo (${up2.status}).`);
        criadas.push(await criar(`${cat}.${sch}.${tabela}`, `read_files(${lit(limpo)}, format => 'csv', header => true, inferSchema => true, sep => ',', multiLine => true)`));
      } else if (ext !== 'xls') {
        // .xlsx/.xlsm read here: saved values (macros do not run), merged cells, several tables per sheet (report layouts).
        let lido: ReturnType<typeof lerExcel>;
        try { lido = lerExcel(corpo); } catch (e) {
          const m = (e as Error).message;
          throw new ErroDados(400, /password|encrypt|CFB/i.test(m) ? 'A planilha está protegida por senha. Tire a senha no Excel e envie de novo.'
            : /too large|maxOutputLength|larger than|BUFFER_TOO_LARGE/i.test(m) ? 'A planilha é grande demais para abrir aqui (mais de 2 milhões de células). Deixe só as abas e as linhas que você vai usar, salve e envie de novo.'
            : `Não consegui abrir a planilha. Abra no Excel, salve como .xlsx e envie de novo.\nDetalhe: ${m.slice(0, 200)}`);
        }
        if (lido.abasSemCalculo.length) {
          throw new ErroDados(400, `Esta planilha tem fórmulas que ainda não foram calculadas (abas: ${lido.abasSemCalculo.slice(0, 5).join(', ')}). Abra no Excel, salve (Ctrl+S) e envie de novo: o Excel grava os resultados das fórmulas.\nDetalhe: o arquivo foi gerado por um programa e nunca foi salvo no Excel, então as células de fórmula não têm valor gravado.`);
        }
        if (!lido.blocos.length) throw new ErroDados(400, 'Não encontrei nenhuma tabela na planilha. Confira se há um cabeçalho e pelo menos 2 linhas com valores.');
        const nomesUsados = new Set<string>();
        for (const [i, b] of lido.blocos.slice(0, MAX_TABELAS).entries()) {
          // Cells of an xlsx already hold plain numbers (dot decimals): the pt-BR number rule would corrupt them.
          const n = normalizarBloco(b.csv);
          if (!n.colunas.length || n.linhas === 0) continue;
          const sufixo = lido.blocos.length > 1 ? nomeBloco(b.titulo ?? b.aba) : '';
          let nome = sufixo ? `${tabela}_${sufixo}`.slice(0, 90) : tabela;
          if (nomesUsados.has(nome)) nome = `${nome}_${i + 1}`;
          nomesUsados.add(nome);
          const arq = caminho.replace(/\.[^.]+$/, `.${ident(nome, 60)}.csv`);
          const up2 = await pedir(`/api/2.0/fs/files${arq}?overwrite=true`, { method: 'PUT', headers: { 'Content-Type': 'text/csv' }, body: new TextEncoder().encode(n.csv) });
          if (!up2.ok) throw new ErroDados(502, `Não foi possível gravar o arquivo (${up2.status}).`);
          const rotulo = lido.blocos.length > 1 ? [b.aba, b.titulo].filter(Boolean).join(' · ') : undefined;
          criadas.push(await criar(`${cat}.${sch}.${nome}`, `read_files(${lit(arq)}, format => 'csv', header => true, inferSchema => true, sep => ',', multiLine => true)`, rotulo));
        }
        if (!criadas.length) throw new ErroDados(400, 'Não encontrei nenhuma tabela na planilha. Confira se há um cabeçalho e pelo menos 2 linhas com valores.');
      } else {
        // .xls (old format): read_files excel; every sheet with data (up to 5) becomes a table.
        const abas = (await sqlPessoa(tok, `SELECT sheetName FROM read_files(${lit(caminho)}, format => 'excel', operation => 'listSheets')`, []).catch(erroSql)).map((r) => String(r[0]));
        for (const aba of abas) {
          if (criadas.length >= MAX_ABAS) break;
          const q = `'${aba.replace(/'/g, "''")}'`;
          const amostra = await sqlPessoa(tok, `SELECT * FROM read_files(${lit(caminho)}, format => 'excel', headerRows => 0, dataAddress => ${lit(q)}) LIMIT 30`, []).catch(() => [] as (string | null)[][]);
          const semResgate = amostra.map((r) => r.slice(0, Math.max(0, r.length - 1)));
          if (!semResgate.some((r) => r.some((c) => c !== null && String(c).trim() !== ''))) continue;
          const { linha, largura } = detectarCabecalho(semResgate);
          const intervalo = `${q}!A${linha + 1}:${letraColuna(largura)}1048576`;
          const nome = abas.length > 1 ? `${tabela}_${ident(aba, 20)}`.slice(0, 80) : tabela;
          criadas.push(await criar(`${cat}.${sch}.${nome}`, `read_files(${lit(caminho)}, format => 'excel', headerRows => 1, dataAddress => ${lit(intervalo)})`, abas.length > 1 ? aba : undefined));
        }
        if (!criadas.length) throw new ErroDados(400, 'Não encontrei dados em nenhuma aba da planilha.');
      }
    } catch (e) {
      if (criadas.length) {
        await q(`DELETE FROM ${S}.planilha WHERE email = $1 AND tabela = ANY($2::text[])`, [email, criadas.map((c) => c.tabela)]).then(() => registrar(criadas)).catch((e2: unknown) => { console.error('[planilha] register', (e2 as Error).message); });
      }
      throw e;
    }
    // Sending the same file again replaces it: tables of the previous version that were not created now are dropped.
    const antigas = await linhasDoArquivo(email, arquivo);
    const novas = new Set(criadas.map((c) => c.tabela));
    // A stale table that could not be dropped keeps its row, so it is still listed and can be deleted later.
    const presas = new Set<string>();
    for (const r of antigas) if (!novas.has(r.tabela) && !(await apagarTabela(tok, r.tabela, a.schemaPlanilhas))) presas.add(r.id);
    await q(`DELETE FROM ${S}.planilha WHERE id = ANY($1::bigint[]) OR (email = $2 AND tabela = ANY($3::text[]))`, [antigas.filter((r) => !presas.has(r.id)).map((r) => r.id), email, [...novas]]);
    await registrar(criadas);
    const p0 = criadas[0];
    const avisos = ext === 'xlsm' ? ['As macros não rodam aqui: usamos os valores que estavam salvos na planilha.'] : [];
    res.json({ ok: true, tabela: p0.tabela, linhas: p0.linhas, colunas: p0.colunas, tabelas: criadas, avisos });
  }));
}
