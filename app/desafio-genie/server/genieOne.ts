import type { Application, Request, Response } from 'express';
import { celCsv } from '../shared/csv';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { CasoProprioSchema, CatalogoSchema, catalogoPublico, PesquisaSchema, type Catalogo, type Idioma } from '../shared/casos';
import { fontesDaResposta, grafoAcumulado, limparResposta, paraStatement, passosDoTexto, tabelasDoSql, type Aresta, type Fonte, type No } from '../shared/ontologia';

/**
 * "Pergunte aos seus dados" (experiment, only with CHAT_DADOS=1): a second chat over the Genie One MCP, with the person's own
 * token (user_api_scopes ai-gateway), so the answer uses the data and the ontology that person can see, and the usage counts
 * as that person's Genie usage (source mcp). Outside the points, quizzes and the program cost.
 * The data map reads information_schema and the lineage with the person's token too (scope sql): only what they can see.
 */

export const CHAT_DADOS = process.env.CHAT_DADOS === '1';
/** Tabs of the "Seus dados" page in this install (DADOS_ABAS=casos,chat hides the ontology and the data map). */
export const DADOS_ABAS = (process.env.DADOS_ABAS ?? 'casos,chat,ontologia,mapa').split(',').map((x) => x.trim()).filter((x) => ['casos', 'chat', 'ontologia', 'mapa'].includes(x));
export const host = () => { const h = (process.env.DATABRICKS_HOST ?? '').replace(/\/+$/, ''); return h && !/^https?:\/\//.test(h) ? `https://${h}` : h; };
const WS = (process.env.GENIE_ONE_WORKSPACE_ID ?? '').replace(/\D/g, '');
const mcpUrl = () => `${host()}/ai-gateway/mcp-services/system.ai.genie_one_mcp${WS ? `?o=${WS}` : ''}`;

/** Workshop cases of the company (config/casos.json, copied by the install from CASOS_JSON). Without the file, no "Seus casos". */
export const CASOS: Catalogo | null = (() => {
  const f = join(process.cwd(), 'config', 'casos.json');
  if (!CHAT_DADOS || !existsSync(f)) return null;
  const r = CatalogoSchema.safeParse(JSON.parse(readFileSync(f, 'utf-8')));
  if (!r.success) { console.error('[dados] casos.json inválido:', r.error.issues.slice(0, 3).map((i) => i.message).join('; ')); return null; }
  return r.data;
})();

/** The answer came from the person's own files through a connector (SharePoint/OneDrive or Google Drive links or tool steps). */
export const usouArquivosDaPessoa = (resposta: string, passos: string[]) =>
  /sharepoint\.com|onedrive|docs\.google\.com|drive\.google\.com/i.test(resposta) || passos.some((p) => /sharepoint|onedrive|microsoft 365|google drive/i.test(p));

export const DADOS_DDL = (S: string) => [
  `CREATE TABLE IF NOT EXISTS ${S}.dados_resposta (response_id TEXT PRIMARY KEY, email TEXT NOT NULL, conversation_id TEXT NOT NULL,
     pergunta TEXT NOT NULL, tabelas TEXT[] NOT NULL DEFAULT '{}', fontes JSONB NOT NULL DEFAULT '[]'::jsonb, criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  `CREATE INDEX IF NOT EXISTS dados_resposta_email_ix ON ${S}.dados_resposta (email, criado_em)`,
  // Seus casos: which case a question came from, the survey per person and case, and the cases written by participants.
  `ALTER TABLE ${S}.dados_resposta ADD COLUMN IF NOT EXISTS caso_id TEXT`,
  `CREATE TABLE IF NOT EXISTS ${S}.pesquisa_caso (email TEXT NOT NULL, caso_id TEXT NOT NULL, usou TEXT NOT NULL, mudou TEXT NOT NULL DEFAULT '',
     tempo TEXT NOT NULL, proximo TEXT NOT NULL DEFAULT '', nota INT NOT NULL, autoriza BOOLEAN NOT NULL DEFAULT FALSE,
     criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (email, caso_id))`,
  `CREATE TABLE IF NOT EXISTS ${S}.caso_participante (id BIGSERIAL PRIMARY KEY, email TEXT NOT NULL, titulo TEXT NOT NULL, area TEXT NOT NULL,
     problema TEXT NOT NULL, proposta TEXT NOT NULL DEFAULT '', base TEXT, criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  // "Que resultado você já alcançou?" and "take my case to the next round of workshops".
  `ALTER TABLE ${S}.pesquisa_caso ADD COLUMN IF NOT EXISTS resultado TEXT NOT NULL DEFAULT ''`,
  // History of the last questions: the final answer and the chat it came from (genie_one, chat or agente).
  `ALTER TABLE ${S}.dados_resposta ADD COLUMN IF NOT EXISTS resposta TEXT`,
  `ALTER TABLE ${S}.dados_resposta ADD COLUMN IF NOT EXISTS modo TEXT`,
  // The answer used a connector to the person's own files (Microsoft 365 / SharePoint, Google Drive): counts as "found my data".
  `ALTER TABLE ${S}.dados_resposta ADD COLUMN IF NOT EXISTS usou_conector BOOLEAN NOT NULL DEFAULT FALSE`,
  `CREATE TABLE IF NOT EXISTS ${S}.interesse_workshop (id BIGSERIAL PRIMARY KEY, email TEXT NOT NULL, area TEXT NOT NULL, caso TEXT NOT NULL,
     dados TEXT NOT NULL DEFAULT '', periodo TEXT NOT NULL DEFAULT '', criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
];

/** Text of a JSON value: strings, numbers and booleans; anything else is empty (never "[object Object]"). */
const txt = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '');

export class ErroDados extends Error { constructor(public status: number, msg: string) { super(msg); } }
/** The MCP session id sent is no longer known by the server (expired). */
class SessaoVencida extends ErroDados { constructor() { super(502, 'O Genie One não respondeu agora. Tente de novo em instantes.'); } }

/** The person's token, forwarded by the Apps proxy because of user_api_scopes. Never the service principal. */
export function tokenDe(req: Request): string {
  const t = req.header('x-forwarded-access-token') ?? (process.env.NODE_ENV === 'production' ? '' : process.env.DATABRICKS_TOKEN ?? '');
  if (!t) throw new ErroDados(401, 'Sem o token da pessoa: abra o app de novo e autorize o acesso.');
  return t;
}

// ---------- MCP (JSON-RPC over HTTP; the answer may come as JSON or as server-sent events) ----------
let seq = 0;
const sessoes = new Map<string, string>();
interface Rpc { result?: { structuredContent?: Record<string, unknown>; content?: { type: string; text?: string }[]; isError?: boolean }; error?: { code?: number; message?: string } }

async function rpc(token: string, chave: string, method: string, params: unknown): Promise<{ rpc: Rpc; sessao: string | null }> {
  const sessao = sessoes.get(chave);
  const r = await fetch(mcpUrl(), {
    method: 'POST', signal: AbortSignal.timeout(60_000),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(sessao ? { 'Mcp-Session-Id': sessao } : {}) },
    // A notification carries no id (JSON-RPC); only requests do.
    body: JSON.stringify({ jsonrpc: '2.0', ...(method.startsWith('notifications/') ? {} : { id: ++seq }), method, params }),
  });
  const texto = await r.text();
  // MCP (streamable HTTP): an expired or unknown session id is answered with HTTP 404 (some servers 400).
  if (sessao && (r.status === 404 || r.status === 400)) throw new SessaoVencida();
  if (!r.ok) throw new ErroDados(r.status === 401 || r.status === 403 ? 403 : 502, r.status === 403 || r.status === 401
    ? 'O Genie One recusou o acesso. Confira se você tem EXECUTE em system.ai.genie_one_mcp e se autorizou o app.'
    : (console.error('[genie-one]', r.status, texto.slice(0, 300)), r.status === 429 ? 'O Genie One está com muitas perguntas agora. Espere alguns segundos e tente de novo.' : 'O Genie One não respondeu agora. Tente de novo em instantes.'));
  const json = r.headers.get('content-type')?.includes('text/event-stream')
    ? texto.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).filter(Boolean).pop() ?? '{}'
    : texto || '{}';
  return { rpc: JSON.parse(json) as Rpc, sessao: r.headers.get('mcp-session-id') };
}

/** Calls one Genie One tool. Stateless first; if the server asks for a session, initializes once per person and retries. */
async function ferramenta(token: string, chave: string, name: string, args: Record<string, unknown>) {
  const iniciar = async () => {
    sessoes.delete(chave);
    const ini = await rpc(token, chave, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'desafio-genie', version: '1' } });
    if (ini.sessao) sessoes.set(chave, ini.sessao);
    await rpc(token, chave, 'notifications/initialized', {}).catch(() => null);
  };
  const chamar = async () => (await rpc(token, chave, 'tools/call', { name, arguments: args })).rpc;
  let j: Rpc;
  // The session kept for the person expired on the server: start a new one and try once more.
  try { j = await chamar(); } catch (e) { if (!(e instanceof SessaoVencida)) throw e; await iniciar(); j = await chamar(); }
  if (j.error && /session|initializ/i.test(j.error.message ?? '')) { await iniciar(); j = await chamar(); }
  // The raw tool error goes to the log; the person sees a plain message (permission problems keep their own hint).
  if (j.error) { console.error('[genie-one]', name, j.error.message); throw new ErroDados(502, /permission|denied|EXECUTE/i.test(j.error.message ?? '') ? 'O Genie One recusou o acesso com o seu login. Peça ao time de dados para conferir a sua permissão.' : 'O Genie One não conseguiu responder agora. Tente de novo em instantes.'); }
  const texto = (j.result?.content ?? []).map((c) => c.text ?? '').join('\n');
  if (j.result?.isError) { console.error('[genie-one]', name, texto.slice(0, 300)); throw new ErroDados(502, 'O Genie One não conseguiu responder agora. Tente de novo em instantes.'); }
  return { dados: j.result?.structuredContent ?? {}, texto };
}

// ---------- SQL with the person's token (data map) ----------
interface Stmt { statement_id?: string; status?: { state?: string; error?: { message?: string } }; result?: { data_array?: (string | null)[][] } }
export async function sqlPessoa(token: string, statement: string, parameters: { name: string; value: string }[]): Promise<(string | null)[][]> {
  const wh = process.env.DATABRICKS_WAREHOUSE_ID ?? '';
  if (!wh) throw new ErroDados(503, 'O app não tem warehouse configurado.');
  const pedir = async (path: string, init?: RequestInit) => {
    const r = await fetch(`${host()}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(60_000) });
    if (r.status === 401 || r.status === 403) throw new ErroDados(403, 'Sem permissão para consultar o warehouse com o seu login (escopo sql ou CAN_USE no warehouse).');
    return (await r.json()) as Stmt;
  };
  let s = await pedir('/api/2.0/sql/statements', { method: 'POST', body: JSON.stringify({ warehouse_id: wh, statement, parameters, wait_timeout: '30s', on_wait_timeout: 'CONTINUE', format: 'JSON_ARRAY', disposition: 'INLINE' }) });
  const limite = Date.now() + 90_000;
  while ((s.status?.state === 'PENDING' || s.status?.state === 'RUNNING') && Date.now() < limite) {
    await new Promise((ok) => setTimeout(ok, 1500));
    s = await pedir(`/api/2.0/sql/statements/${s.statement_id}`);
  }
  if (s.status?.state !== 'SUCCEEDED') throw new ErroDados(502, s.status?.error?.message?.slice(0, 300) ?? `consulta ${s.status?.state ?? 'sem resposta'}`);
  return s.result?.data_array ?? [];
}

interface Ctx {
  q: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  S: string;
  userOf: (req: Request) => string;
  idiomaDe: (req: Request) => Idioma;
  isEmbaixador: (email: string) => boolean;
}

/** Longest question sent to Genie One: long questions with context and a sample SQL are common (about 2,500 characters). */
export const LIMITE_PERGUNTA = 6000;
const Pergunta = z.object({ pergunta: z.string().trim().min(3).max(LIMITE_PERGUNTA), conversationId: z.string().regex(/^[\w-]+$/).optional() });
const ID = /^[\w-]{1,200}$/;
const NOME_UC = /^[\w-]{1,255}$/;

export function rotasDados(app: Application, { q, S, userOf, idiomaDe, isEmbaixador }: Ctx): void {
  const rota = (fn: (req: Request, res: Response) => Promise<void>) => async (req: Request, res: Response) => {
    try { await fn(req, res); } catch (e) {
      const st = e instanceof ErroDados ? e.status : 500;
      if (!(e instanceof ErroDados)) console.error('[dados]', e);
      if (!res.headersSent) res.status(st).json({ error: e instanceof ErroDados ? e.message : 'Erro interno' });
    }
  };
  const ids = (req: Request, ...k: string[]) => { const v = k.map((x) => String(req.params[x] ?? '')); if (!v.every((x) => ID.test(x))) throw new ErroDados(400, 'Identificador inválido'); return v; };

  app.get('/api/dados/status', (_req, res) => { res.json({ ativo: true, genieOne: `${host()}/one${WS ? `?o=${WS}` : ''}` }); });

  app.post('/api/dados/perguntar', rota(async (req, res) => {
    const b = Pergunta.safeParse(req.body);
    if (!b.success) throw new ErroDados(400, `Escreva uma pergunta de 3 a ${LIMITE_PERGUNTA} caracteres.`);
    const { dados } = await ferramenta(tokenDe(req), userOf(req), 'genie_ask', { question: b.data.pergunta, ...(b.data.conversationId ? { conversation_id: b.data.conversationId } : {}) });
    res.json({ conversationId: txt(dados.conversation_id), responseId: txt(dados.response_id), status: txt(dados.status) });
  }));

  // Polled by the page every few seconds; when done, the metadata (no data rows) is stored for the "ontology used" graph.
  app.get('/api/dados/resposta/:conv/:resp', rota(async (req, res) => {
    const [conv, resp] = ids(req, 'conv', 'resp');
    const { dados, texto } = await ferramenta(tokenDe(req), userOf(req), 'genie_poll_response', { conversation_id: conv, response_id: resp });
    const status = (txt(dados.status) || 'in_progress');
    const passos = [...(Array.isArray(dados.progress_steps) ? dados.progress_steps.map(String) : []), ...passosDoTexto(texto)];
    if (status === 'in_progress') { res.json({ status, passos }); return; }
    const resposta = limparResposta(txt(dados.final_answer));
    const itens = (Array.isArray(dados.query_items) ? dados.query_items : []) as { item_id?: string; embed_id?: string; sql?: string }[];
    const consultas = itens.filter((i) => i.item_id).map((i) => ({ itemId: String(i.item_id), embedId: String(i.embed_id ?? ''), sql: String(i.sql ?? '').trim() }));
    const fontes = fontesDaResposta(resposta, conv);
    const tabelas = [...new Set(consultas.flatMap((c) => tabelasDoSql(c.sql)))];
    const pergunta = typeof req.query.pergunta === 'string' ? req.query.pergunta.slice(0, 2000) : '';
    const caso = typeof req.query.caso === 'string' && /^[\w-]{1,80}$/.test(req.query.caso) ? req.query.caso : null;
    const usouConector = status === 'completed' && usouArquivosDaPessoa(resposta, passos);
    // Best effort: the answer is already in the Genie, so a database hiccup never hides it from the person (it is logged).
    if (status === 'completed' && pergunta) {
      await q(`INSERT INTO ${S}.dados_resposta (response_id, email, conversation_id, pergunta, tabelas, fontes, caso_id, resposta, modo, usou_conector) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'genie_one', $9)
        ON CONFLICT (response_id) DO NOTHING`, [resp, userOf(req), conv, pergunta, tabelas, JSON.stringify(fontes), caso, resposta.slice(0, 20000), usouConector])
        .catch((e: unknown) => console.error('[dados] gravar resposta:', (e as Error).message));
    }
    res.json({ status, passos, resposta, consultas, fontes, tabelas, conector: usouConector, link: txt(dados.deep_link) });
  }));

  app.get('/api/dados/resultado/:conv/:resp/:item', rota(async (req, res) => {
    const [conv, resp, item] = ids(req, 'conv', 'resp', 'item');
    const { dados } = await ferramenta(tokenDe(req), userOf(req), 'genie_get_query_result', { conversation_id: conv, response_id: resp, item_id: item });
    res.json({ statement: paraStatement(dados as { columns?: { name: string; type_text?: string }[]; rows?: unknown[][] }),
      total: Number(dados.total_row_count ?? 0), truncado: Boolean(dados.truncated) });
  }));

  // Graph of what the person's answers used in the month (only metadata stored by this app).
  app.get('/api/dados/ontologia', rota(async (req, res) => {
    const mes = typeof req.query.mes === 'string' && /^\d{4}-\d{2}$/.test(req.query.mes) ? req.query.mes : new Date().toISOString().slice(0, 7);
    const { rows } = await q(`SELECT pergunta, tabelas, fontes, criado_em FROM ${S}.dados_resposta WHERE email = $1 AND to_char(criado_em, 'YYYY-MM') = $2
      ORDER BY criado_em DESC LIMIT 500`, [userOf(req), mes]);
    const respostas = rows.map((r) => ({ pergunta: String(r.pergunta), tabelas: (r.tabelas as string[] | null) ?? [], fontes: (r.fontes as Fonte[] | null) ?? [] }));
    res.json({ mes, respostas: respostas.length, perguntas: [...new Set(respostas.map((r) => r.pergunta.trim()))].slice(0, 10), grafo: grafoAcumulado(respostas) });
  }));

  // ---------- Seus casos ----------
  const jaPerguntou = async (email: string) => (await q(`SELECT 1 FROM ${S}.dados_resposta WHERE email = $1 LIMIT 1`, [email])).rows.length > 0;
  app.get('/api/dados/casos', rota(async (req, res) => {
    if (!CASOS) { res.json({ ativo: false }); return; }
    const email = userOf(req);
    const [meus, resp, ja] = await Promise.all([
      q(`SELECT id, titulo, area, problema, proposta, base, criado_em FROM ${S}.caso_participante WHERE email = $1 ORDER BY criado_em DESC`, [email]),
      q(`SELECT caso_id FROM ${S}.pesquisa_caso WHERE email = $1`, [email]),
      jaPerguntou(email),
    ]);
    res.json({ ativo: true, ...catalogoPublico(CASOS, idiomaDe(req)), jaPerguntou: ja, embaixador: isEmbaixador(email),
      respondidas: resp.rows.map((r) => txt(r.caso_id)),
      meus: meus.rows.map((r) => ({ id: `proprio-${txt(r.id)}`, titulo: txt(r.titulo), area: txt(r.area), problema: txt(r.problema), proposta: txt(r.proposta), base: txt(r.base) || null })) });
  }));

  app.post('/api/dados/caso', rota(async (req, res) => {
    if (!CASOS) throw new ErroDados(404, 'Seus casos não está ativo neste app.');
    const b = CasoProprioSchema.safeParse(req.body);
    if (!b.success) throw new ErroDados(400, 'Escreva o título, a área e o problema (pelo menos 10 caracteres).');
    const email = userOf(req);
    const n = (await q(`SELECT COUNT(*) AS n FROM ${S}.caso_participante WHERE email = $1`, [email])).rows[0]?.n;
    if (Number(n ?? 0) >= 10) throw new ErroDados(400, 'Você já cadastrou 10 casos.');
    const r = await q(`INSERT INTO ${S}.caso_participante (email, titulo, area, problema, proposta, base) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [email, b.data.titulo, b.data.area, b.data.problema, b.data.proposta, b.data.base ?? null]);
    res.json({ ok: true, id: `proprio-${txt(r.rows[0]?.id)}` });
  }));

  // The survey needs one question to the data first: that interaction is the point of the survey.
  app.post('/api/dados/pesquisa', rota(async (req, res) => {
    if (!CASOS) throw new ErroDados(404, 'Seus casos não está ativo neste app.');
    const b = PesquisaSchema.safeParse(req.body);
    if (!b.success) throw new ErroDados(400, 'Responda todas as perguntas da pesquisa.');
    const email = userOf(req);
    const p = b.data;
    const proprio = /^proprio-(\d+)$/.exec(p.casoId);
    const valido = proprio
      ? (await q(`SELECT 1 FROM ${S}.caso_participante WHERE id = $1 AND email = $2`, [Number(proprio[1]), email])).rows.length > 0
      : CASOS.casos.some((c) => c.id === p.casoId);
    if (!valido) throw new ErroDados(404, 'Caso não encontrado.');
    if (!(await jaPerguntou(email))) throw new ErroDados(409, 'Antes de responder, faça uma pergunta aos seus dados no chat (pode ser uma das perguntas sugeridas do caso).');
    await q(`INSERT INTO ${S}.pesquisa_caso (email, caso_id, usou, mudou, tempo, proximo, nota, autoriza, resultado) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (email, caso_id) DO UPDATE SET usou = EXCLUDED.usou, mudou = EXCLUDED.mudou, tempo = EXCLUDED.tempo, proximo = EXCLUDED.proximo,
        nota = EXCLUDED.nota, autoriza = EXCLUDED.autoriza, resultado = EXCLUDED.resultado, criado_em = NOW()`, [email, p.casoId, p.usou, p.mudou, p.tempo, p.proximo, p.nota, p.autoriza, p.resultado]);
    res.json({ ok: true });
  }));

  // Ambassadors: every answer and every case written by participants, as CSV (Excel opens it with ; and UTF-8 BOM).
  app.get('/api/dados/pesquisa.csv', rota(async (req, res) => {
    if (!CASOS) throw new ErroDados(404, 'Seus casos não está ativo neste app.');
    if (!isEmbaixador(userOf(req))) throw new ErroDados(403, 'Só os embaixadores baixam as respostas.');
    const [pr, cp] = await Promise.all([
      q(`SELECT p.*, pa.nome, pa.area AS area_pessoa FROM ${S}.pesquisa_caso p LEFT JOIN ${S}.participante pa ON pa.email = p.email ORDER BY p.criado_em`),
      q(`SELECT c.*, pa.nome FROM ${S}.caso_participante c LEFT JOIN ${S}.participante pa ON pa.email = c.email ORDER BY c.criado_em`),
    ]);
    const titulo = new Map(CASOS.casos.map((c) => [c.id, typeof c.titulo === 'string' ? c.titulo : c.titulo.pt]));
    for (const r of cp.rows) titulo.set(`proprio-${txt(r.id)}`, `[próprio] ${txt(r.titulo)}`);
    const cel = celCsv;
    const linhas = [['tipo', 'data', 'email', 'nome', 'area_pessoa', 'caso', 'usou', 'mudou', 'tempo', 'proximo', 'nota', 'autoriza_citar', 'problema', 'proposta', 'resultado'].join(';')];
    for (const r of pr.rows) linhas.push([cel('pesquisa'), cel(r.criado_em), cel(r.email), cel(r.nome), cel(r.area_pessoa), cel(titulo.get(txt(r.caso_id)) ?? r.caso_id), cel(r.usou), cel(r.mudou), cel(r.tempo), cel(r.proximo), cel(r.nota), cel(r.autoriza ? 'sim' : 'não'), '', '', cel(r.resultado)].join(';'));
    for (const r of cp.rows) linhas.push([cel('caso_proprio'), cel(r.criado_em), cel(r.email), cel(r.nome), cel(r.area), cel(r.titulo), '', '', '', '', '', '', cel(r.problema), cel(r.proposta), ''].join(';'));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="pesquisa-casos.csv"');
    res.send('\ufeff' + linhas.join('\r\n'));
  }));

  // The person's last 3 questions in one chat (genie_one, or geral = VC em números chat and agent mode), newest first.
  app.get('/api/dados/historico', rota(async (req, res) => {
    const geral = req.query.chat === 'geral';
    const { rows } = await q(`SELECT response_id, conversation_id, pergunta, resposta, modo, criado_em FROM ${S}.dados_resposta
      WHERE email = $1 AND ${geral ? "response_id LIKE 'geral-%'" : "response_id NOT LIKE 'geral-%'"} ORDER BY criado_em DESC LIMIT 3`, [userOf(req)]);
    res.json({ itens: rows.map((r) => ({ responseId: txt(r.response_id).replace(/^geral-/, ''), conversationId: txt(r.conversation_id), pergunta: txt(r.pergunta),
      resposta: txt(r.resposta), modo: txt(r.modo) || (geral ? 'chat' : 'genie_one'), criadoEm: r.criado_em instanceof Date ? r.criado_em.toISOString() : txt(r.criado_em) })) });
  }));

  // Social proof by workshop, anonymous: answers, who uses it, hours saved per week and quotes authorized to be cited
  // (only the area, never the name). Shown only from 3 answers on, so no single person is exposed.
  app.get('/api/dados/resultados', rota(async (_req, res) => {
    if (!CASOS) { res.json({ workshops: [], total: 0 }); return; }
    const { rows } = await q(`SELECT p.caso_id, p.usou, p.tempo, p.resultado, p.autoriza, pa.area FROM ${S}.pesquisa_caso p LEFT JOIN ${S}.participante pa ON pa.email = p.email`);
    const wsDe = new Map(CASOS.casos.map((c) => [c.id, c.workshop]));
    const titulo = new Map(CASOS.casos.map((c) => [c.id, typeof c.titulo === 'string' ? c.titulo : c.titulo.pt]));
    const HORAS: Record<string, number> = { nada: 0, ate_1h: 0.5, '1_5h': 3, mais_5h: 6 };
    const por = new Map<string, { respostas: number; usam: number; horas: number; citacoes: { area: string; caso: string; texto: string }[] }>();
    for (const r of rows) {
      const w = wsDe.get(txt(r.caso_id)); if (!w) continue;
      const a = por.get(w) ?? { respostas: 0, usam: 0, horas: 0, citacoes: [] };
      a.respostas += 1; if (txt(r.usou) === 'sim') a.usam += 1; a.horas += HORAS[txt(r.tempo)] ?? 0;
      if (r.autoriza === true && txt(r.resultado).length >= 10) a.citacoes.push({ area: txt(r.area), caso: titulo.get(txt(r.caso_id)) ?? '', texto: txt(r.resultado).slice(0, 280) });
      por.set(w, a);
    }
    const MIN = 3;
    res.json({ total: rows.length, minimo: MIN, workshops: [...por].map(([id, a]) => (a.respostas >= MIN
      ? { id, respostas: a.respostas, usam: a.usam, horasSemana: Math.round(a.horas), citacoes: a.citacoes.slice(-3) }
      : { id, respostas: a.respostas, usam: null, horasSemana: null, citacoes: [] })) });
  }));

  // "Levar meu caso para a próxima rodada": interest in a new workshop, to plan the schedule. Ambassadors get the CSV.
  const Interesse = z.object({ area: z.string().trim().min(2).max(80), caso: z.string().trim().min(5).max(600), dados: z.string().trim().max(300).default(''), periodo: z.string().trim().max(60).default('') });
  app.post('/api/dados/interesse', rota(async (req, res) => {
    const b = Interesse.safeParse(req.body);
    if (!b.success) throw new ErroDados(400, 'Escreva a área e o caso (pelo menos 5 caracteres).');
    const email = userOf(req);
    const n = Number((await q(`SELECT COUNT(*) AS n FROM ${S}.interesse_workshop WHERE email = $1`, [email])).rows[0]?.n ?? 0);
    if (n >= 5) throw new ErroDados(400, 'Você já enviou 5 interesses.');
    await q(`INSERT INTO ${S}.interesse_workshop (email, area, caso, dados, periodo) VALUES ($1, $2, $3, $4, $5)`, [email, b.data.area, b.data.caso, b.data.dados, b.data.periodo]);
    res.json({ ok: true });
  }));
  app.get('/api/dados/interesse.csv', rota(async (req, res) => {
    if (!isEmbaixador(userOf(req))) throw new ErroDados(403, 'Só os embaixadores.');
    const { rows } = await q(`SELECT i.*, pa.nome FROM ${S}.interesse_workshop i LEFT JOIN ${S}.participante pa ON pa.email = i.email ORDER BY i.criado_em`);
    const cel = celCsv;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="interesse-proximos-workshops.csv"');
    res.send('\ufeff' + ['data;email;nome;area;caso;dados;periodo', ...rows.map((r) => [r.criado_em, r.email, r.nome, r.area, r.caso, r.dados, r.periodo].map(cel).join(';'))].join('\r\n'));
  }));

  // ---------- data map ----------
  app.get('/api/dados/schemas', rota(async (req, res) => {
    const linhas = await sqlPessoa(tokenDe(req), `SELECT catalog_name, schema_name FROM system.information_schema.schemata
      WHERE schema_name <> 'information_schema' AND catalog_name NOT LIKE '\\_\\_%' ORDER BY 1, 2 LIMIT 2000`, []);
    res.json({ schemas: linhas.map(([c, s]) => ({ catalogo: String(c), schema: String(s) })) });
  }));

  app.get('/api/dados/mapa', rota(async (req, res) => {
    const c = txt(req.query.catalogo); const s = txt(req.query.schema);
    if (!NOME_UC.test(c) || !NOME_UC.test(s)) throw new ErroDados(400, 'Escolha um catálogo e um schema.');
    const tok = tokenDe(req);
    const P = [{ name: 'c', value: c }, { name: 's', value: s }];
    const [tabelas, fks, pks, linhagem] = await Promise.all([
      sqlPessoa(tok, `SELECT table_name, table_type, comment, table_owner FROM system.information_schema.tables WHERE table_catalog = :c AND table_schema = :s ORDER BY 1 LIMIT 300`, P),
      sqlPessoa(tok, `SELECT k.table_name, k.column_name, p.table_catalog || '.' || p.table_schema || '.' || p.table_name
        FROM system.information_schema.referential_constraints r
        JOIN system.information_schema.key_column_usage k ON k.constraint_catalog = r.constraint_catalog AND k.constraint_schema = r.constraint_schema AND k.constraint_name = r.constraint_name
        JOIN system.information_schema.key_column_usage p ON p.constraint_catalog = r.unique_constraint_catalog AND p.constraint_schema = r.unique_constraint_schema
          AND p.constraint_name = r.unique_constraint_name AND p.ordinal_position = k.position_in_unique_constraint
        WHERE k.table_catalog = :c AND k.table_schema = :s`, P),
      sqlPessoa(tok, `SELECT t.table_name, k.column_name FROM system.information_schema.table_constraints t
        JOIN system.information_schema.key_column_usage k USING (constraint_catalog, constraint_schema, constraint_name)
        WHERE t.constraint_type = 'PRIMARY KEY' AND t.table_catalog = :c AND t.table_schema = :s`, P),
      // Lineage needs SELECT on system.access: without it the map shows only the keys (and says so).
      sqlPessoa(tok, `SELECT DISTINCT source_table_full_name, target_table_full_name FROM system.access.table_lineage
        WHERE event_date >= current_date() - INTERVAL 90 DAYS AND source_table_full_name IS NOT NULL AND target_table_full_name IS NOT NULL
          AND source_table_full_name <> target_table_full_name
          AND ((target_table_catalog = :c AND target_table_schema = :s) OR (source_table_catalog = :c AND source_table_schema = :s)) LIMIT 500`, P)
        .then((l) => ({ ok: true as const, l })).catch((e: Error) => ({ ok: false as const, erro: e.message })),
    ]);
    const base = `${c}.${s}`.toLowerCase();
    const pk = new Map<string, string[]>();
    for (const [t, col] of pks) pk.set(String(t), [...(pk.get(String(t)) ?? []), String(col)]);
    const nos = new Map<string, No>(tabelas.map(([t, tipo, com, dono]) => {
      const id = `${base}.${String(t).toLowerCase()}`;
      return [id, { id, rotulo: String(t), tipo: 'tabela', peso: 1, detalhe: JSON.stringify({ tipo, comentario: com ?? '', dono: dono ?? '', pk: pk.get(String(t)) ?? [] }) }];
    }));
    const externo = (fq: string) => { if (!nos.has(fq)) nos.set(fq, { id: fq, rotulo: fq, tipo: 'tabela', peso: 0, detalhe: JSON.stringify({ externa: true }) }); };
    const arestas: Aresta[] = [];
    for (const [t, col, alvo] of fks) { const de = `${base}.${String(t).toLowerCase()}`; const para = String(alvo).toLowerCase(); externo(para); arestas.push({ de, para, tipo: 'fk', peso: 1, coluna: String(col) }); }
    if (linhagem.ok) for (const [o, d] of linhagem.l) { const de = String(o).toLowerCase(); const para = String(d).toLowerCase(); externo(de); externo(para); arestas.push({ de, para, tipo: 'linhagem', peso: 1 }); }
    for (const a of arestas) { const x = nos.get(a.de); const y = nos.get(a.para); if (x) x.peso += 1; if (y) y.peso += 1; }
    res.json({ catalogo: c, schema: s, grafo: { nos: [...nos.values()], arestas }, linhagem: linhagem.ok ? 'ok' : 'sem_acesso', limite: tabelas.length >= 300 });
  }));

  app.get('/api/dados/tabela', rota(async (req, res) => {
    const partes = txt(req.query.fq).split('.');
    if (partes.length !== 3 || !partes.every((p) => NOME_UC.test(p))) throw new ErroDados(400, 'Tabela inválida');
    const P = [{ name: 'c', value: partes[0] }, { name: 's', value: partes[1] }, { name: 't', value: partes[2] }];
    const linhas = await sqlPessoa(tokenDe(req), `SELECT column_name, full_data_type, comment FROM system.information_schema.columns
      WHERE table_catalog = :c AND table_schema = :s AND table_name = :t ORDER BY ordinal_position LIMIT 200`, P);
    res.json({ colunas: linhas.map(([n, t, c]) => ({ nome: String(n), tipo: String(t), comentario: c ?? '' })) });
  }));
}
