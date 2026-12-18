import { existsSync, readFileSync, statSync } from 'node:fs';
import { celCsv } from '../shared/csv';
import { paraIso, porQuemAlcancouPrimeiro } from '../shared/desempate';
import { join } from 'node:path';
import type { Application, Request, Response } from 'express';
import { z } from 'zod';
import { CASOS } from './genieOne';
import { nomesWorkspace, perguntasGenieOne } from './usoGenie';
import { ErroMensagem, tokenOuVazio, validarMensagem } from './genieMensagem';
import { em, TextoSchema, type Idioma } from '../shared/casos';

/**
 * "Seus dados" journey (JORNADA=dados): two phases about each person's own data instead of the M1 to M7 missions.
 * Areas and their data come from config/areas.json (copied by the install from AREAS_JSON, outside the repository).
 * The company brand (logo and colour) can come with the install (config/marca-logo.svg and MARCA_COR).
 */
export const JORNADA_DADOS = process.env.JORNADA === 'dados';

const AreaSchema = z.object({
  nome: z.string().min(2), workshop: z.string().nullable().default(null),
  schemas_dados: z.array(z.string()).default([]), schema_planilhas: z.string().nullable().default(null),
  perguntas: z.array(TextoSchema).default([]),
});
/** Company words used by every text of the journey ({{empresa}}, {{agente}}...) and an optional company program section. */
const MarcaTextosSchema = z.object({
  empresa: z.string(), agente: TextoSchema, fonte: TextoSchema, fonte_curta: TextoSchema, temas_agente: TextoSchema,
  programa: z.object({
    nome: z.string(), resumo: TextoSchema, chamada: TextoSchema, link: z.string().nullable().default(null), fonte: TextoSchema.optional(),
    /** true: the program image is a logo (shown small, beside the name); false: a picture or flyer (shown beside the text). */
    logo: z.boolean().default(false),
    itens: z.array(z.object({ titulo: TextoSchema, texto: TextoSchema })).default([]),
    numeros: z.array(z.object({ valor: z.string(), rotulo: TextoSchema })).default([]),
  }).nullable().default(null),
});
export const AreasSchema = z.object({ marca: MarcaTextosSchema.optional(), catalogo_geral: z.string(), schema_planilhas_padrao: z.string().nullable().default(null), perguntas_gerais: z.array(TextoSchema).default([]), perguntas_agente: z.array(TextoSchema).default([]), areas: z.array(AreaSchema).min(1) });
export type Areas = z.infer<typeof AreasSchema>;

export const AREAS: Areas | null = (() => {
  const f = join(process.cwd(), 'config', 'areas.json');
  if (!JORNADA_DADOS || !existsSync(f)) return null;
  const r = AreasSchema.safeParse(JSON.parse(readFileSync(f, 'utf-8')));
  if (!r.success) { console.error('[jornada] areas.json inválido:', r.error.issues.slice(0, 3).map((i) => i.message).join('; ')); return null; }
  return r.data;
})();

/** Brand that comes with the install: used only while the ambassadors have not set their own in the app. */
/** Whether this install has the T-shirt photo. */
export const temFotoCamiseta = () => existsSync(join(process.cwd(), 'config', 'premio-camiseta.jpg'));
/** URL of the T-shirt photo with a version (file time), so a new photo is never hidden by the browser cache. */
export const urlFotoCamiseta = () => (temFotoCamiseta() ? `/api/jornada/camiseta.jpg?v=${Math.round(statSync(join(process.cwd(), 'config', 'premio-camiseta.jpg')).mtimeMs)}` : null);

export function marcaDaInstalacao(): { logo: string | null; logoEscuro: string | null; cor: string | null } {
  const svg = join(process.cwd(), 'config', 'marca-logo.svg'); const png = join(process.cwd(), 'config', 'marca-logo.png');
  const logo = existsSync(svg) ? `data:image/svg+xml;base64,${readFileSync(svg).toString('base64')}`
    : existsSync(png) ? `data:image/png;base64,${readFileSync(png).toString('base64')}` : null;
  // Version of the logo for the dark theme (e.g. the white word mark), from MARCA_LOGO_ESCURO at install time.
  const escuro = join(process.cwd(), 'config', 'marca-logo-escuro.png');
  const logoEscuro = existsSync(escuro) ? `data:image/png;base64,${readFileSync(escuro).toString('base64')}` : null;
  const cor = /^#[0-9a-f]{6}$/i.test(process.env.MARCA_COR ?? '') ? process.env.MARCA_COR!.toUpperCase() : null;
  return { logo, logoEscuro, cor };
}

// ---------- phases ----------
/** Phase dates (inclusive), overridable by the install. Phase 1: data + spreadsheet; phase 2: the recorded pitch. */
export const DATAS_PADRAO = Object.freeze({
  fase1Fim: process.env.FASE1_FIM ?? '2026-12-24',
  fase2Inicio: process.env.FASE2_INICIO ?? '2027-01-05',
  fase2Fim: process.env.FASE2_FIM ?? '2027-01-27',
});
/** The dates in force: the install ones, or the ones changed by the ambassadors in the Calendário tab (table jornada_datas). */
export const DATAS: { fase1Fim: string; fase2Inicio: string; fase2Fim: string } = { ...DATAS_PADRAO };
type ChaveData = keyof typeof DATAS;
/** Test mode of the Calendário tab: official pitches evaluated while it is on do not enter the ranking. */
export const MODO_TESTE = { ativo: false };
const CHAVES: ChaveData[] = ['fase1Fim', 'fase2Inicio', 'fase2Fim'];
const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** Dates in order: phase 1 ends before the pitch opens, and the pitch opens on or before it closes. Returns the problem or null. */
export function validarDatas(d: Record<string, unknown>): string | null {
  for (const k of CHAVES) if (typeof d[k] !== 'string' || !ISO.test(d[k]) || Number.isNaN(Date.parse(`${d[k]}T12:00:00Z`))) return `Data inválida: ${k}`;
  const x = d as Record<ChaveData, string>;
  if (!(x.fase1Fim < x.fase2Inicio)) return 'O fim da Tarefa 1 precisa ser antes da abertura do Genie Ideia.';
  if (!(x.fase2Inicio <= x.fase2Fim)) return 'A abertura do Genie Ideia precisa ser no mesmo dia ou antes do fim.';
  return null;
}
/** "Open the pitch today" for tests: phase 1 ended yesterday, the pitch opens today, its end stays (or today if earlier). */
export function abrirPitchHoje(hoje: string, d: { fase2Fim: string }) {
  const ontem = new Date(Date.parse(`${hoje}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  return { fase1Fim: ontem, fase2Inicio: hoje, fase2Fim: d.fase2Fim >= hoje ? d.fase2Fim : hoje };
}
export type Fase = 'fase1' | 'intervalo' | 'fase2' | 'encerrado';
export function faseDe(dia: string, d = DATAS): Fase {
  if (dia <= d.fase1Fim) return 'fase1';
  if (dia < d.fase2Inicio) return 'intervalo';
  if (dia <= d.fase2Fim) return 'fase2';
  return 'encerrado';
}

export type Etapa = 'fase1' | 'intervalo' | 'fase2' | 'apuracao' | 'encerrado';
/** Moment of the journey for the home page: after the pitch closes, 15 days of results and prizes ("apuracao"). Target date for the countdown. */
export function etapaDe(dia: string, d = DATAS): { etapa: Etapa; alvo: string | null } {
  const f = faseDe(dia, d);
  if (f === 'fase1') return { etapa: f, alvo: d.fase1Fim };
  if (f === 'intervalo') return { etapa: f, alvo: d.fase2Inicio };
  if (f === 'fase2') return { etapa: f, alvo: d.fase2Fim };
  const fimPremios = new Date(Date.parse(`${d.fase2Fim}T12:00:00Z`) + 15 * 86_400_000).toISOString().slice(0, 10);
  return dia <= fimPremios ? { etapa: 'apuracao', alvo: fimPremios } : { etapa: 'encerrado', alvo: null };
}

/** One answer seen by the app: response id ("geral-" = the general Genie Agent) and the tables it used. */
export interface RespostaVista { id: string; tabelas: string[]; conector?: boolean }
/**
 * Phase 1 checklist (4 steps): (1) a question to Genie One, (2) a question to the general Genie Agent ("VC em números"),
 * (3) own data: "I found my data" or a spreadsheet uploaded and asked about, (4) signed up for the Genie Pitch.
 */
export function checklist(respostas: RespostaVista[], planilhas: string[], tenhoDados: boolean | null = null, inscrito = false) {
  const fq = new Set(planilhas.map((p) => p.toLowerCase()));
  const agente = (r: RespostaVista) => r.id.startsWith('geral-');
  const perguntaGenieOne = respostas.some((r) => !agente(r));
  const perguntaAgente = respostas.some(agente);
  const planilha = planilhas.length > 0;
  const perguntaPlanilha = respostas.some((r) => r.tabelas.some((t) => fq.has(t.toLowerCase())));
  const conector = respostas.some((r) => r.conector === true && !agente(r));
  const dados = tenhoDados === true || (planilha && perguntaPlanilha) || conector;
  return { perguntaGenieOne, perguntaAgente, tenhoDados, planilha, perguntaPlanilha, conector, dados, inscricao: inscrito,
    feitos: [perguntaGenieOne, perguntaAgente, dados, inscrito].filter(Boolean).length,
    concluida: perguntaGenieOne && perguntaAgente && dados && inscrito };
}

/** The area of a person in the areas file; areas written by the person ("Outra") get the general catalog. */
export function areaDe(nome: string | null | undefined, a: Areas, l: Idioma = 'pt') {
  const tr = (xs: Areas['perguntas_gerais']) => xs.map((q) => em(q, l));
  const x = a.areas.find((z) => z.nome.toLowerCase() === (nome ?? '').trim().toLowerCase());
  const temDados = Boolean(x && x.schemas_dados.length);
  return {
    nome: x?.nome ?? (nome || ''), workshop: x?.workshop ?? null, temDados,
    schemas: temDados ? x!.schemas_dados : [a.catalogo_geral],
    schemaPlanilhas: x?.schema_planilhas ?? a.schema_planilhas_padrao,
    perguntas: tr(temDados && x!.perguntas.length ? x!.perguntas : a.perguntas_gerais),
    catalogoGeral: a.catalogo_geral, perguntasGerais: tr(a.perguntas_gerais),
  };
}

export const JORNADA_DDL = (S: string) => [
  // Dates changed by the ambassadors (Calendário tab); missing keys use the install dates.
  `CREATE TABLE IF NOT EXISTS ${S}.jornada_datas (chave TEXT PRIMARY KEY, valor TEXT NOT NULL, por TEXT NOT NULL, em TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  `CREATE TABLE IF NOT EXISTS ${S}.planilha (id BIGSERIAL PRIMARY KEY, email TEXT NOT NULL, area TEXT NOT NULL, arquivo TEXT NOT NULL, tabela TEXT NOT NULL,
     linhas BIGINT, colunas INT, criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  // Part of the file (sheet · table title) when one spreadsheet became several tables; arquivo keeps only the file name.
  `ALTER TABLE ${S}.planilha ADD COLUMN IF NOT EXISTS parte TEXT`,
  `CREATE INDEX IF NOT EXISTS planilha_email_ix ON ${S}.planilha (email)`,
  `CREATE TABLE IF NOT EXISTS ${S}.fase1 (email TEXT PRIMARY KEY, camiseta TEXT NOT NULL, unidade TEXT NOT NULL, concluida_em TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  // "Did you find your data?" after the first Genie One answer: null = not answered yet.
  `ALTER TABLE ${S}.participante ADD COLUMN IF NOT EXISTS tenho_dados BOOLEAN`,
  // Workshop the person took part in (a workshop id or 'nenhum'): asked once, right after step 1, for the invitation.
  `ALTER TABLE ${S}.participante ADD COLUMN IF NOT EXISTS workshop TEXT`,
  // Step 4: sign-up for the Genie Pitch (theme, starting case, data, T-shirt). Filled by the sign-up form.
  `CREATE TABLE IF NOT EXISTS ${S}.inscricao_pitch (email TEXT PRIMARY KEY, tema TEXT NOT NULL, caso_id TEXT, fonte_dados TEXT NOT NULL, problema TEXT NOT NULL DEFAULT '',
     camiseta TEXT NOT NULL, unidade TEXT NOT NULL, criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(), atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
];

interface Ctx {
  q: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  S: string; userOf: (req: Request) => string; hoje: (req: Request) => string; isEmbaixador: (email: string) => boolean;
  idiomaDe?: (req: Request) => Idioma;
  wrap: (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response) => Promise<void>;
}
const txt = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
/** Genie Pitch sign-up (step 4): open from now until the end of the pitch window. */
export const InscricaoSchema = z.object({
  tema: z.string().trim().min(3).max(120),
  casoId: z.string().regex(/^[\w:-]{1,90}$/).nullable(),
  fonte: z.string().regex(/^(genie_one|planilha:[\w.-]{3,200})$/),
  problema: z.string().trim().min(5).max(300),
  camiseta: z.enum(['PP', 'P', 'M', 'G', 'GG', 'XGG']),
  unidade: z.string().trim().min(2).max(120),
});

export function rotasJornada(app: Application, { q, S, userOf, hoje, isEmbaixador, wrap, idiomaDe }: Ctx): void {
  // Dates in force: read now and every minute, so every instance follows a change made in the Calendário tab.
  const alterado: Record<string, { por: string; em: string }> = {};
  const carregarDatas = async () => {
    const { rows } = await q(`SELECT chave, valor, por, em FROM ${S}.jornada_datas`);
    const salvo = new Map(rows.map((r) => [txt(r.chave), r]));
    MODO_TESTE.ativo = txt(salvo.get('modoTeste')?.valor) === 'sim';
    for (const c of CHAVES) {
      const r = salvo.get(c);
      DATAS[c] = r && ISO.test(txt(r.valor)) ? txt(r.valor) : DATAS_PADRAO[c];
      if (r) alterado[c] = { por: txt(r.por), em: r.em instanceof Date ? r.em.toISOString() : txt(r.em) }; else delete alterado[c];
    }
  };
  void carregarDatas().catch(() => {});
  setInterval(() => { void carregarDatas().catch(() => {}); }, 60_000).unref();
  const soEmbaixador = (req: Request, res: Response) => { if (isEmbaixador(userOf(req))) return true; res.status(403).json({ error: 'Só os embaixadores.' }); return false; };
  app.get('/api/jornada/calendario', wrap(async (req, res) => {
    if (!soEmbaixador(req, res)) return;
    await carregarDatas().catch(() => {});
    res.json({ datas: DATAS, padrao: DATAS_PADRAO, alterado, modoTeste: MODO_TESTE.ativo, hoje: hoje(req), sugestaoAbrir: abrirPitchHoje(hoje(req), DATAS) });
  }));
  app.post('/api/jornada/calendario', wrap(async (req, res) => {
    if (!soEmbaixador(req, res)) return;
    const b = (req.body ?? {}) as Record<string, unknown>;
    const erro = validarDatas(b);
    if (erro) { res.status(400).json({ error: erro }); return; }
    const email = userOf(req);
    for (const c of CHAVES) {
      const v = b[c] as string;
      if (v === DATAS_PADRAO[c]) await q(`DELETE FROM ${S}.jornada_datas WHERE chave = $1`, [c]);
      else await q(`INSERT INTO ${S}.jornada_datas (chave, valor, por) VALUES ($1, $2, $3) ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, por = EXCLUDED.por, em = NOW()`, [c, v, email]);
    }
    if (b.modoTeste === true) await q(`INSERT INTO ${S}.jornada_datas (chave, valor, por) VALUES ('modoTeste', 'sim', $1) ON CONFLICT (chave) DO UPDATE SET valor = 'sim', por = EXCLUDED.por, em = NOW()`, [email]);
    else await q(`DELETE FROM ${S}.jornada_datas WHERE chave = 'modoTeste'`);
    await q(`INSERT INTO ${S}.evento (email, tipo, texto) VALUES ($1, 'datas_jornada', $2)`, [email, JSON.stringify([...CHAVES.map((c) => b[c]), b.modoTeste === true ? 'teste' : ''])]).catch(() => {});
    await carregarDatas();
    res.json({ ok: true, datas: DATAS, alterado, modoTeste: MODO_TESTE.ativo });
  }));
  app.post('/api/jornada/calendario/padrao', wrap(async (req, res) => {
    if (!soEmbaixador(req, res)) return;
    await q(`DELETE FROM ${S}.jornada_datas`);
    await q(`INSERT INTO ${S}.evento (email, tipo, texto) VALUES ($1, 'datas_jornada', 'padrao')`, [userOf(req)]).catch(() => {});
    await carregarDatas();
    res.json({ ok: true, datas: DATAS, alterado });
  }));
  const estado = async (email: string, l: Idioma = 'pt') => {
    const [p, r, pl, f1, ins] = await Promise.all([
      q(`SELECT area, tenho_dados, workshop FROM ${S}.participante WHERE email = $1`, [email]),
      q(`SELECT response_id, tabelas, usou_conector FROM ${S}.dados_resposta WHERE email = $1`, [email]),
      q(`SELECT tabela FROM ${S}.planilha WHERE email = $1`, [email]),
      q(`SELECT camiseta, unidade FROM ${S}.fase1 WHERE email = $1`, [email]),
      q(`SELECT tema, caso_id, fonte_dados, problema, camiseta, unidade FROM ${S}.inscricao_pitch WHERE email = $1`, [email]),
    ]);
    const td = p.rows[0]?.tenho_dados;
    const participou = txt(p.rows[0]?.workshop) || null;
    const casosDoWs = new Set((CASOS?.casos ?? []).filter((c) => c.workshop === participou).map((c) => c.id));
    const respondeuWorkshop = participou && participou !== 'nenhum'
      ? (await q(`SELECT caso_id FROM ${S}.pesquisa_caso WHERE email = $1`, [email])).rows.some((x) => casosDoWs.has(txt(x.caso_id))) : false;
    const ck = checklist(r.rows.map((x) => ({ id: txt(x.response_id), tabelas: (x.tabelas as string[] | null) ?? [], conector: x.usou_conector === true })), pl.rows.map((x) => txt(x.tabela)),
      typeof td === 'boolean' ? td : null, ins.rows.length > 0);
    // Questions of the workshop cases for this person: the workshop she took part in, else the cases of her area.
    const nomeArea = txt(p.rows[0]?.area).toLowerCase().split(/[ /·]/)[0];
    const casosPessoa = (CASOS?.casos ?? []).filter((c) => (participou && participou !== 'nenhum' ? c.workshop === participou : nomeArea.length > 2 && em(c.area, 'pt').toLowerCase().includes(nomeArea)));
    const perguntasCasos = [...new Set(casosPessoa.flatMap((c) => c.perguntas.slice(0, 1).map((x) => em(x, l))))].slice(0, 3);
    return { area: AREAS ? areaDe(txt(p.rows[0]?.area), AREAS, l) : null, checklist: ck, participou, respondeuWorkshop, perguntasCasos,
      inscricao: ins.rows[0] ? { tema: txt(ins.rows[0].tema), casoId: txt(ins.rows[0].caso_id) || null, fonte: txt(ins.rows[0].fonte_dados), problema: txt(ins.rows[0].problema),
        camiseta: txt(ins.rows[0].camiseta), unidade: txt(ins.rows[0].unidade) } : null,
      camiseta: f1.rows[0] ? { tamanho: txt(f1.rows[0].camiseta), unidade: txt(f1.rows[0].unidade) } : null };
  };
  app.get('/api/jornada', wrap(async (req, res) => {
    const dia = hoje(req);
    res.json({ ativo: true, hoje: dia, fase: faseDe(dia), datas: DATAS, ...(await estado(userOf(req), idiomaDe ? idiomaDe(req) : 'pt')) });
  }));
  app.post('/api/jornada/inscricao', wrap(async (req, res) => {
    const b = InscricaoSchema.safeParse(req.body);
    if (!b.success) { res.status(400).json({ error: 'Preencha o tema, o problema, a camiseta e a unidade de entrega.' }); return; }
    if (faseDe(hoje(req)) === 'encerrado') { res.status(400).json({ error: 'As inscrições do Genie Ideia terminaram.' }); return; }
    const d = b.data;
    await q(`INSERT INTO ${S}.inscricao_pitch (email, tema, caso_id, fonte_dados, problema, camiseta, unidade) VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (email) DO UPDATE SET tema = EXCLUDED.tema, caso_id = EXCLUDED.caso_id, fonte_dados = EXCLUDED.fonte_dados, problema = EXCLUDED.problema,
        camiseta = EXCLUDED.camiseta, unidade = EXCLUDED.unidade, atualizado_em = NOW()`, [userOf(req), d.tema, d.casoId, d.fonte, d.problema, d.camiseta, d.unidade]);
    res.json({ ok: true });
  }));
  app.post('/api/jornada/workshop', wrap(async (req, res) => {
    const ids = new Set([...(CASOS?.workshops ?? []).map((w) => w.id), 'nenhum']);
    const w = typeof (req.body as { workshop?: unknown })?.workshop === 'string' ? (req.body as { workshop: string }).workshop : '';
    if (!ids.has(w)) { res.status(400).json({ error: 'Workshop inválido' }); return; }
    await q(`UPDATE ${S}.participante SET workshop = $2 WHERE email = $1`, [userOf(req), w]);
    res.json({ ok: true });
  }));
  // "Did you find your data in this answer?": yes marks step 3; no leads to the private spreadsheet upload.
  app.post('/api/jornada/tenho-dados', wrap(async (req, res) => {
    const b = z.object({ resposta: z.boolean().nullable() }).safeParse(req.body);
    if (!b.success) { res.status(400).json({ error: 'Resposta inválida' }); return; }
    await q(`UPDATE ${S}.participante SET tenho_dados = $2 WHERE email = $1`, [userOf(req), b.data.resposta]);
    res.json({ ok: true });
  }));
  // A question answered by the general Genie Agent ("VC em números") also counts as a question to the data (step 1).
  // The ids come from the browser: the message is checked in the Genie with the person's token before the step counts,
  // and the question and answer stored are the ones the Genie returns (pergunta and resposta in the body are ignored).
  const PerguntaGeral = z.object({ messageId: z.string().regex(/^[\w-]{1,80}$/), conversationId: z.string().regex(/^[\w-]{1,80}$/) });
  app.post('/api/jornada/pergunta-geral', wrap(async (req, res) => {
    const b = PerguntaGeral.safeParse(req.body);
    if (!b.success) { res.status(400).json({ error: 'Pergunta inválida' }); return; }
    let m;
    try { m = await validarMensagem(tokenOuVazio(req), process.env.GENIE_GERAL_SPACE_ID ?? '', b.data.conversationId, b.data.messageId); } catch (e) {
      if (e instanceof ErroMensagem) { res.status(e.status).json({ error: e.message }); return; }
      throw e;
    }
    await q(`INSERT INTO ${S}.dados_resposta (response_id, email, conversation_id, pergunta, tabelas, fontes, caso_id, resposta, modo) VALUES ($1, $2, $3, $4, '{}', '[]', 'empresa_geral', $5, 'chat')
      ON CONFLICT (response_id) DO NOTHING`, [`geral-${b.data.messageId}`, userOf(req), b.data.conversationId, (m.pergunta || '(pergunta)').slice(0, 2000), m.resposta.slice(0, 20000)]);
    res.json({ ok: true });
  }));
  // Public counters, no names: sign-ups, evaluated pitches and the days to the next date (pitch opening or closing).
  app.get('/api/jornada/contadores', wrap(async (req, res) => {
    const [i, p] = await Promise.all([
      q(`SELECT COUNT(*) AS n FROM ${S}.inscricao_pitch`),
      q(`SELECT COUNT(DISTINCT email) AS n FROM ${S}.pitch WHERE modo = 'avaliacao' AND status = 'avaliado' AND nota IS NOT NULL`).catch(() => ({ rows: [{ n: 0 }] })),
    ]);
    const dia = hoje(req); const fase = faseDe(dia);
    const { etapa, alvo } = etapaDe(dia);
    const dias = alvo ? Math.max(0, Math.round((Date.parse(`${alvo}T12:00:00Z`) - Date.parse(`${dia}T12:00:00Z`)) / 86_400_000)) : 0;
    res.json({ inscritos: Number(i.rows[0]?.n ?? 0), avaliados: Number(p.rows[0]?.n ?? 0), camisetas: 200, premiados: 0, fase, etapa, dias, alvo });
  }));
  // The T-shirt photo of this install (config/premio-camiseta.jpg, copied from PREMIO_CAMISETA; company brand, outside the repository).
  app.get('/api/jornada/programa.png', (req, res) => {
    const f = arquivoPrograma(req.query.l === 'en' || req.query.l === 'es' ? req.query.l : 'pt');
    if (!existsSync(f)) { res.status(404).end(); return; }
    res.setHeader('Cache-Control', 'private, max-age=3600'); res.sendFile(f);
  });
  app.get('/api/jornada/camiseta.jpg', (_req, res) => {
    const f = join(process.cwd(), 'config', 'premio-camiseta.jpg');
    if (!existsSync(f)) { res.status(404).end(); return; }
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable'); res.sendFile(f);
  });
  // Ambassadors: every question of the journey (Genie One, Chat and agent modes of the general agent), with where it was asked and
  // what it used, so they see what each area asks and plan the trainings. Last 500.
  app.get('/api/jornada/perguntas', wrap(async (req, res) => {
    if (!isEmbaixador(userOf(req))) { res.status(403).json({ error: 'Só os embaixadores.' }); return; }
    const { rows } = await q(`SELECT r.criado_em, r.email, r.pergunta, r.tabelas, r.modo, r.caso_id, r.usou_conector, r.response_id, pa.nome, pa.area
      FROM ${S}.dados_resposta r LEFT JOIN ${S}.participante pa USING (email) ORDER BY r.criado_em DESC LIMIT 500`);
    const planilhas = new Set(AREAS ? [AREAS.schema_planilhas_padrao, ...AREAS.areas.map((a) => a.schema_planilhas)].filter(Boolean).map((x) => String(x).toLowerCase()) : []);
    res.json({ perguntas: rows.map((x) => {
      const tabelas = (x.tabelas as string[] | null) ?? [];
      const geral = txt(x.response_id).startsWith('geral-') || txt(x.caso_id) === 'empresa_geral';
      const usou = x.usou_conector === true ? 'sharepoint' : tabelas.some((t) => planilhas.has(t.toLowerCase().split('.').slice(0, 2).join('.'))) ? 'planilha' : tabelas.length ? 'dados' : 'outros';
      return { quando: x.criado_em instanceof Date ? x.criado_em.toISOString() : txt(x.criado_em), email: txt(x.email), nome: txt(x.nome) || txt(x.email), area: txt(x.area),
        onde: geral ? (txt(x.modo) === 'agente' ? 'agente' : 'chat') : 'genie_one', usou, pergunta: txt(x.pergunta) };
    }) });
  }));
  // Ambassadors: the 4 steps of phase 1 by area and by person, and the T-shirt sizes of the pitch sign-ups.
  app.get('/api/jornada/andamento', wrap(async (req, res) => {
    if (!isEmbaixador(userOf(req))) { res.status(403).json({ error: 'Só os embaixadores.' }); return; }
    const [pa, r, pl, ins] = await Promise.all([
      q(`SELECT email, nome, area, tenho_dados FROM ${S}.participante WHERE registrado_em IS NOT NULL`),
      // One row per person (aggregated in Postgres): whether she asked Genie One and the general agent, whether a Genie One answer
      // used her connectors, the distinct tables her Genie One answers used and how many questions she asked.
      q(`SELECT r.email, bool_or(r.response_id NOT LIKE 'geral-%') AS g1, bool_or(r.response_id LIKE 'geral-%') AS ag,
          bool_or(r.usou_conector AND r.response_id NOT LIKE 'geral-%') AS con, COUNT(DISTINCT r.response_id) AS n, COUNT(DISTINCT r.response_id) FILTER (WHERE r.response_id NOT LIKE 'geral-%') AS n1, COUNT(DISTINCT r.response_id) FILTER (WHERE r.response_id LIKE 'geral-%') AS nag,
          COALESCE(array_agg(DISTINCT t.tabela) FILTER (WHERE t.tabela IS NOT NULL AND r.response_id NOT LIKE 'geral-%'), '{}') AS tabs
        FROM ${S}.dados_resposta r LEFT JOIN LATERAL unnest(r.tabelas) AS t(tabela) ON TRUE GROUP BY r.email`),
      q(`SELECT email, tabela FROM ${S}.planilha`),
      q(`SELECT email, tema, camiseta FROM ${S}.inscricao_pitch`),
    ]);
    // People who opened the app (one 'acesso' event per day) but never finished the sign-up: one more pending step for the ambassadors.
    const ac = await q(`SELECT e.email, min(e.criado_em) AS primeiro, max(e.criado_em) AS ultimo, COUNT(*) AS dias FROM ${S}.evento e
        LEFT JOIN ${S}.participante p ON p.email = e.email WHERE e.tipo = 'acesso' AND p.registrado_em IS NULL GROUP BY e.email ORDER BY max(e.criado_em) DESC`)
      .catch(() => ({ rows: [] as Record<string, unknown>[] }));
    const quando = (v: unknown) => (v instanceof Date ? v.toISOString() : txt(v));
    // Genie One questions per month of the journey (phase 1 month and pitch month), counting the ones asked outside the app
    // (audit view). Without the system tables, the questions asked in the app are used instead.
    const meses = [...new Set([DATAS.fase1Fim.slice(0, 7), DATAS.fase2Inicio.slice(0, 7)])];
    let g1 = await perguntasGenieOne(meses);
    const g1Fonte: 'sistema' | 'app' = g1 ? 'sistema' : 'app';
    if (!g1) {
      const app_ = await q(`SELECT email, to_char(criado_em AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM') AS mes, COUNT(*) AS n FROM ${S}.dados_resposta
          WHERE response_id NOT LIKE 'geral-%' GROUP BY 1, 2`).catch(() => ({ rows: [] as Record<string, unknown>[] }));
      g1 = new Map();
      for (const x of app_.rows) { const e = txt(x.email); const o = g1.get(e) ?? {}; o[txt(x.mes)] = Number(x.n ?? 0); g1.set(e, o); }
    }
    const porMes = (e: string) => meses.map((m) => g1?.get(e.toLowerCase())?.[m] ?? 0);
    // Questions asked in the app per month (Genie One and the general agent), so a person who only asked the agent also counts.
    const noApp = await q(`SELECT lower(email) AS email, to_char(criado_em AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM') AS mes, COUNT(*) AS n FROM ${S}.dados_resposta GROUP BY 1, 2`)
      .catch(() => ({ rows: [] as Record<string, unknown>[] }));
    const appPor = new Map<string, Record<string, number>>();
    for (const x of noApp.rows) { const e = txt(x.email); const o = appPor.get(e) ?? {}; o[txt(x.mes)] = Number(x.n ?? 0); appPor.set(e, o); }
    const appMes = (e: string) => meses.map((m) => appPor.get(e.toLowerCase())?.[m] ?? 0);
    const semCadastro = ac.rows.map((x) => ({ email: txt(x.email), primeiroAcesso: quando(x.primeiro), ultimoAcesso: quando(x.ultimo), dias: Number(x.dias ?? 0), g1Meses: porMes(txt(x.email)) }))
      .filter((x) => x.email && !isEmbaixador(x.email));
    // People who asked Genie One (outside the app) but never opened it: they count as users of the program too.
    const conhecidos = new Set([...pa.rows.map((p) => txt(p.email).toLowerCase()), ...ac.rows.map((x) => txt(x.email).toLowerCase())]);
    const nomes = await nomesWorkspace().catch(() => new Map<string, string>());
    const soGenieOne = [...(g1Fonte === 'sistema' ? g1.keys() : [])].filter((e) => !conhecidos.has(e) && !isEmbaixador(e))
      .map((e) => ({ email: e, nome: nomes.get(e) ?? '', g1Meses: porMes(e) })).filter((x) => x.g1Meses.some((n) => n > 0))
      .sort((a, b) => b.g1Meses.reduce((s, n) => s + n, 0) - a.g1Meses.reduce((s, n) => s + n, 0));
    const respPor = new Map<string, RespostaVista[]>();
    const nPerg = new Map<string, number>();
    for (const x of r.rows) {
      const e = txt(x.email);
      // The checklist only needs "some Genie One answer" (with the tables and connector use) and "some agent answer".
      respPor.set(e, [...(x.g1 ? [{ id: 'g1', tabelas: (x.tabs as string[] | null) ?? [], conector: x.con === true }] : []), ...(x.ag ? [{ id: 'geral-ag', tabelas: [] }] : [])]);
      nPerg.set(e, Number(x.n ?? 0));
    }
    const plan = new Map<string, string[]>();
    for (const x of pl.rows) { const e = txt(x.email); plan.set(e, [...(plan.get(e) ?? []), txt(x.tabela)]); }
    const insc = new Map(ins.rows.map((x) => [txt(x.email), { tema: txt(x.tema), camiseta: txt(x.camiseta) }]));
    type Linha = { cadastrados: number; genieOne: number; agente: number; dados: number; planilhas: number; inscritos: number; concluiram: number };
    const zero = (): Linha => ({ cadastrados: 0, genieOne: 0, agente: 0, dados: 0, planilhas: 0, inscritos: 0, concluiram: 0 });
    const areas = new Map<string, Linha & { area: string }>();
    const pessoas = pa.rows.map((p) => {
      const e = txt(p.email);
      const ck = checklist(respPor.get(e) ?? [], plan.get(e) ?? [], typeof p.tenho_dados === 'boolean' ? p.tenho_dados : null, insc.has(e));
      const nome = txt(p.area) || '(sem área)';
      const a = areas.get(nome) ?? { area: nome, ...zero() };
      a.cadastrados += 1; if (ck.perguntaGenieOne) a.genieOne += 1; if (ck.perguntaAgente) a.agente += 1; if (ck.dados) a.dados += 1;
      if (ck.planilha) a.planilhas += 1; if (ck.inscricao) a.inscritos += 1; if (ck.concluida) a.concluiram += 1;
      areas.set(nome, a);
      return { email: e, nome: txt(p.nome), area: nome, genieOne: ck.perguntaGenieOne, agente: ck.perguntaAgente, dados: ck.dados, planilha: ck.planilha,
        inscricao: ck.inscricao, tema: insc.get(e)?.tema ?? null, feitos: ck.feitos, perguntas: nPerg.get(e) ?? 0, g1Meses: porMes(e), appMeses: appMes(e) };
    }).sort((x, y) => y.feitos - x.feitos || x.nome.localeCompare(y.nome));
    const lista = [...areas.values()].sort((x, y) => y.cadastrados - x.cadastrados);
    const total = zero();
    for (const a of lista) for (const k of Object.keys(total) as (keyof Linha)[]) total[k] += a[k];
    const tamanhos: Record<string, number> = {};
    for (const x of insc.values()) tamanhos[x.camiseta] = (tamanhos[x.camiseta] ?? 0) + 1;
    // Program totals beyond phase 1: evaluated pitches, results told in the showcase, interest in the next round, questions asked.
    const contar = async (sql: string) => Number((await q(sql).catch(() => ({ rows: [{ n: 0 }] }))).rows[0]?.n ?? 0);
    const [avaliados, resultados, interesse] = await Promise.all([
      contar(`SELECT COUNT(DISTINCT email) AS n FROM ${S}.pitch WHERE modo = 'avaliacao' AND status = 'avaliado' AND nota IS NOT NULL`),
      contar(`SELECT COUNT(*) AS n FROM ${S}.pesquisa_caso`),
      contar(`SELECT COUNT(*) AS n FROM ${S}.interesse_workshop`),
    ]);
    const perguntas = { genieOne: r.rows.reduce((t, x) => t + Number(x.n1 ?? 0), 0), agente: r.rows.reduce((t, x) => t + Number(x.nag ?? 0), 0) };
    res.json({ fase: faseDe(hoje(req)), datas: DATAS, total, areas: lista, pessoas, semCadastro, soGenieOne, genieOneMeses: meses, genieOneFonte: g1Fonte, tamanhos, extras: { avaliados, resultados, interesse, perguntas } });
  }));
  // Ambassadors: the Genie Pitch sign-ups with theme, data and T-shirt (CSV, Excel-friendly). The prize goes to the top 200 of the ranking.
  app.get('/api/jornada/inscricoes.csv', wrap(async (req, res) => {
    if (!isEmbaixador(userOf(req))) { res.status(403).json({ error: 'Só os embaixadores.' }); return; }
    const { rows } = await q(`SELECT i.email, p.nome, p.area, i.tema, i.caso_id, i.fonte_dados, i.problema, i.camiseta, i.unidade, i.criado_em, i.atualizado_em
      FROM ${S}.inscricao_pitch i LEFT JOIN ${S}.participante p ON p.email = i.email ORDER BY i.criado_em`);
    // Position in the pitch ranking (best evaluated score, then whoever reached it first, then the e-mail): the T-shirt and the diploma go to the top 200.
    const rk = (await q(`SELECT DISTINCT ON (email) email, nota, concluido_em FROM ${S}.pitch WHERE modo = 'avaliacao' AND status = 'avaliado' AND nota IS NOT NULL
      ORDER BY email, nota DESC, concluido_em ASC`).catch(() => ({ rows: [] as Record<string, unknown>[] }))).rows
      .map((r) => ({ email: txt(r.email), nota: Number(r.nota), alcancadoEm: paraIso(r.concluido_em) }))
      .sort(porQuemAlcancouPrimeiro((x) => x.nota));
    const pos = new Map(rk.map((r, i) => [r.email, { posicao: i + 1, nota: r.nota, alcancadoEm: r.alcancadoEm }]));
    const premio = (e: string) => { const p = pos.get(e); return !p ? 'sem ideia avaliada' : p.posicao <= 200 ? 'camiseta + diploma' : 'sem prêmio'; };
    const cel = celCsv;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="inscricoes-genie-ideia.csv"');
    res.send('\ufeff' + ['email;nome;area;tema;caso;dados;problema;camiseta;unidade;inscrito_em;atualizado_em;posicao_ranking;nota;alcancado_em;premio',
      ...rows.map((r) => [r.email, r.nome, r.area, r.tema, r.caso_id, r.fonte_dados, r.problema, r.camiseta, r.unidade, r.criado_em, r.atualizado_em,
        pos.get(txt(r.email))?.posicao ?? '', pos.get(txt(r.email))?.nota ?? '', pos.get(txt(r.email))?.alcancadoEm ?? '', premio(txt(r.email))].map(cel).join(';'))].join('\r\n'));
  }));
}

/** The company words per language for the client ({{empresa}}, {{agente}}, {{fonte}}, {{fonteCurta}}, {{temasAgente}}). */
export function textosDaMarca(empresaPadrao: string): Record<Idioma, Record<string, string>> {
  const m = AREAS?.marca;
  const um = (l: Idioma) => m ? { empresa: m.empresa, agente: em(m.agente, l), fonte: em(m.fonte, l), fonteCurta: em(m.fonte_curta, l), temasAgente: em(m.temas_agente, l) }
    : { empresa: empresaPadrao, agente: empresaPadrao, fonte: '', fonteCurta: '', temasAgente: '' };
  return { pt: um('pt'), en: um('en'), es: um('es') };
}
/** The company program (e.g. a data training program the participants came from), in the person's language. */
export function programaDaMarca(l: Idioma) {
  const p = AREAS?.marca?.programa; if (!p) return null;
  return { nome: p.nome, resumo: em(p.resumo, l), chamada: em(p.chamada, l), link: p.link, fonte: p.fonte ? em(p.fonte, l) : null,
    itens: p.itens.map((x) => ({ titulo: em(x.titulo, l), texto: em(x.texto, l) })), numeros: p.numeros.map((x) => ({ valor: x.valor, rotulo: em(x.rotulo, l) })),
    // The file time goes in the URL: a new image (e.g. a logo in place of a flyer) is never hidden by the browser cache.
    imagem: existsSync(arquivoPrograma(l)) ? `/api/jornada/programa.png?l=${l}&v=${Math.round(statSync(arquivoPrograma(l)).mtimeMs)}` : null, logo: p.logo };
}

/** Program image in the person's language: config/programa-en.png serves English and Spanish when it exists (+AI), else config/programa.png (+IA). */
function arquivoPrograma(l: Idioma): string {
  const en = join(process.cwd(), 'config', 'programa-en.png');
  return l !== 'pt' && existsSync(en) ? en : join(process.cwd(), 'config', 'programa.png');
}
