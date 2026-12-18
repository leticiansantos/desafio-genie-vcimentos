import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { Application, Request, Response } from 'express';
import { definirExemplo, PITCH_DDL, rotasPitch } from './pitch';
import { custoMedioMes, rotasUsoGenie, sqlSp } from './usoGenie';
import { medirConsultas } from './custoPergunta';
import { ErroMensagem, tokenOuVazio, validarMensagem } from './genieMensagem';
import { avaliarPergunta } from '../shared/qualidadePergunta';
import { idiomaDe, traduzirBadge, traduzirRespostas } from './textos';
import { CASOS, CHAT_DADOS, DADOS_ABAS, DADOS_DDL, host as hostDados, rotasDados } from './genieOne';
import { AREAS, DATAS, JORNADA_DADOS, JORNADA_DDL, marcaDaInstalacao, programaDaMarca, rotasJornada, textosDaMarca, temFotoCamiseta, urlFotoCamiseta } from './jornada';
import { rotasPlanilha } from './planilha';
import { AGENTE_ID, rotasAgente } from './agente';
import { rotasConectores } from './conectores';
import { rotasSugestoes } from './sugestoes';
import { em as emTexto } from '../shared/casos';
import { paraIso, porQuemAlcancouPrimeiro, primeiroInstante, ultimoInstante } from '../shared/desempate';
import { aplicarSetup, listarSetores, MODO_WIZARD, montarConfig, progressoSetup, setorExiste, verificarAcessos, type DadosEmpresa } from './setup';

// ---------- config ----------
const QuizSchema = z.object({ pergunta: z.string(), dica: z.string(), opcoes: z.array(z.string()), resposta: z.string() });
const MissaoSchema = z.object({
  codigo: z.string(), titulo: z.string(), abre: z.string(), fecha: z.string(), janela: z.string(), tema: z.string(),
  pontos_missao: z.number(), pontos_quiz: z.number(), quiz: QuizSchema.nullable().optional(),
});
const ConfigSchema = z.object({
  empresa: z.string(), empresa_curta: z.string(), embaixadores: z.array(z.string()), areas: z.array(z.string()),
  missoes: z.array(MissaoSchema), tabelas: z.string(),
  // v2 (Sobre e FAQ): gerados por dados/gerar_dados.py, os mesmos textos das tabelas do Genie.
  programa: z.array(z.object({ item: z.string(), valor: z.string() })).default([]),
  regras: z.array(z.object({ acao: z.string(), pontos: z.number(), observacao: z.string() })).default([]),
  faq: z.array(z.object({ pergunta: z.string(), resposta: z.string() })).default([]),
  regulamento: z.array(z.string()).default([]),
  meta: z.number().default(300),
  operacao: z.object({ rotulo: z.string(), linha_exemplo: z.string(), pergunta_exemplo: z.string().default('Qual linha produziu mais toneladas em novembro?'), ilustracao: z.string().default('com a maior tonelagem') })
    .default({ rotulo: 'usina fictícia', linha_exemplo: 'Laminação a Quente', pergunta_exemplo: 'Qual linha produziu mais toneladas em novembro?', ilustracao: 'com a maior tonelagem' }),
  exemplo_pitch: z.string().default(''),
  boas_perguntas: z.array(z.object({ ruim: z.string(), bom: z.string(), porque: z.string() })).default([]),
  uso_demo: z.record(z.string(), z.number()).default({}),
  sobre: z.object({ objetivo: z.string(), premios: z.array(z.object({ titulo: z.string(), texto: z.string(), imagem: z.string().optional() })), canal_teams: z.string() })
    .default({ objetivo: '', premios: [], canal_teams: '' }),
  // Área Aprenda: vídeos curtos do YouTube e cursos da Databricks Academy (lista base do pacote).
  videos: z.array(z.object({ id: z.string(), titulo: z.string(), resumo: z.string(), nivel: z.string(), minutos: z.number().optional() })).default([]),
  cursos: z.array(z.object({ titulo: z.string(), publico: z.string(), duracao: z.string(), detalhe: z.string(), url: z.string(), gratuito: z.boolean() })).default([]),
});
export type Missao = z.infer<typeof MissaoSchema>;
type Config = z.infer<typeof ConfigSchema>;

// Languages: the generator writes translated fields as {"pt", "en", "es"} (dados/traducoes); installs from before stay plain
// Portuguese strings. CFG is always the Portuguese view (rules, ambassador area, Genie); CFG_IDIOMA has the en and es views,
// used only for the texts served to participants (cfgDe).
const ehTexto = (o: unknown): o is Record<'pt' | 'en' | 'es', string> =>
  Boolean(o) && typeof o === 'object' && !Array.isArray(o) && typeof (o as { pt?: unknown }).pt === 'string'
  && Object.keys(o as object).every((k) => k === 'pt' || k === 'en' || k === 'es');
function escolher(v: unknown, l: 'pt' | 'en' | 'es'): unknown {
  if (ehTexto(v)) return v[l] || v.pt;
  if (Array.isArray(v)) return v.map((x) => escolher(x, l));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, escolher(x, l)]));
  return v;
}
const BRUTO: unknown = JSON.parse(readFileSync(join(process.cwd(), 'config', 'missoes.json'), 'utf-8'));
const CFG = ConfigSchema.parse(escolher(BRUTO, 'pt'));
const CFG_IDIOMA: Record<'en' | 'es', Config> = { en: ConfigSchema.parse(escolher(BRUTO, 'en')), es: ConfigSchema.parse(escolher(BRUTO, 'es')) };
/** Participant texts in the language of the request; dates and rules always come from CFG. */
const cfgDe = (req: Request): Config => { const l = idiomaDe(req); return l === 'pt' ? CFG : CFG_IDIOMA[l]; };
const missaoEm = (c: Config, codigo: string) => c.missoes.find((x) => x.codigo === codigo);
const S = (process.env.PG_SCHEMA ?? 'missoes').replace(/[^a-z0-9_]/g, '');
const EMBAIXADORES = (process.env.EMBAIXADORES ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
const GENIE_ONE_URL = process.env.GENIE_ONE_URL ?? '';
const APP_URL = process.env.APP_URL ?? '';
const LOCAL_USER = (process.env.LOCAL_USER ?? 'dev@local').toLowerCase();

const PONTOS = { registro: 50, genieOneMes: 15, tarefa: 15, sequencia: 30, ideia: 30, hackdayPart: 30, destaque: 20, notaMaxPontos: 50, pesquisaCaso: 30 };
const HACKDAY_POS: Record<number, number> = { 1: 150, 2: 120, 3: 100 };
const DEZ = ['M1', 'M2'];
const JAN = ['M4', 'M5', 'M6'];

interface Kit {
  lakebase: { query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> };
  server: { extend(fn: (app: Application) => void): void };
}

// ---------- helpers ----------
const PROD = process.env.NODE_ENV === 'production';
/** Signed-in person. In production the Apps proxy always sends the header; without it there is no user (never a fallback). */
function userOf(req: Request): string {
  return (req.header('x-forwarded-email') ?? req.header('x-forwarded-user') ?? (PROD ? '' : LOCAL_USER)).toLowerCase();
}
function hoje(req?: Request): string {
  const forced = process.env.MISSOES_HOJE;
  const q = req && isEmbaixador(userOf(req)) && typeof req.query.hoje === 'string' ? req.query.hoje : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(q)) return q;
  if (forced && /^\d{4}-\d{2}-\d{2}$/.test(forced)) return forced;
  return new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10); // horário de Brasília
}
/**
 * Date that counts for points and missions. The simulated date (?hoje=) only changes what ambassadors see, unless the
 * installation is a test one (SIMULACAO_PONTUA=1): otherwise an ambassador, who is also on the ranking, could earn points out of the window.
 */
function hojeVale(req?: Request): string {
  return process.env.SIMULACAO_PONTUA === '1' ? hoje(req) : hoje();
}
// Ambassadors added in the app (table embaixador), on top of the fixed ones of the installation (EMBAIXADORES).
// Kept in memory for the synchronous checks and reloaded every minute, so a second app instance also sees changes.
let EMBAIXADORES_APP = new Map<string, string>();
function isEmbaixador(email: string): boolean {
  if (!email) return false;
  return EMBAIXADORES.includes(email) || EMBAIXADORES_APP.has(email) || (!PROD && EMBAIXADORES.length === 0 && EMBAIXADORES_APP.size === 0 && email === LOCAL_USER);
}
// ---------- agenda ----------
// Dates come from the package (planos.json) and the ambassadors can change them in the app (table missao_agenda).
// The effective dates are applied in place to CFG.missoes, so every rule (points, ics, pitch window) uses them.
definirExemplo(CFG.exemplo_pitch);
const PACOTE = new Map(CFG.missoes.map((m) => [m.codigo, { abre: m.abre, fecha: m.fecha }]));
/** Template install: replaces the program configuration in place with the company chosen in the wizard. */
let SETUP_OK = !MODO_WIZARD;
function aplicarConfig(novo: unknown) {
  const c = ConfigSchema.parse(escolher(novo, 'pt'));
  Object.assign(CFG, c);
  CFG_IDIOMA.en = ConfigSchema.parse(escolher(novo, 'en')); CFG_IDIOMA.es = ConfigSchema.parse(escolher(novo, 'es'));
  PACOTE.clear(); for (const m of CFG.missoes) PACOTE.set(m.codigo, { abre: m.abre, fecha: m.fecha });
  definirExemplo(CFG.exemplo_pitch);
}
interface Agenda { modo: 'auto' | 'manual'; abertaEm: string | null; abertaPor: string | null; atualizadoPor: string | null; atualizadoEm: string | null }
let AGENDA = new Map<string, Agenda>();
let AGENDA_VERSAO = 0;
const dataPrograma = (texto: string) => {
  const v = CFG.programa.find((p) => p.item.toLowerCase().includes(texto))?.valor ?? '';
  const m = v.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
};
const LIMITE = { dezembro: dataPrograma('conta em dezembro') || '2026-12-28', janeiro: dataPrograma('conta em janeiro') || '2027-01-28' };
const modoDe = (m: Missao) => AGENDA.get(m.codigo)?.modo ?? 'auto';
/** Manual missions open only after an ambassador clicks "Abrir agora". */
const aguardando = (m: Missao, d: string) => modoDe(m) === 'manual' && !AGENDA.get(m.codigo)?.abertaEm && d >= m.abre && d <= m.fecha;
function estado(m: Missao, d: string): 'bloqueada' | 'aberta' | 'encerrada' {
  if (d < m.abre) return 'bloqueada';
  if (d > m.fecha) return 'encerrada';
  if (aguardando(m, d)) return 'bloqueada';
  return 'aberta';
}
function missaoAtual(d: string): Missao | undefined {
  return CFG.missoes.find((m) => estado(m, d) === 'aberta');
}
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0));
const str = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (v instanceof Date) return v.toISOString();
  return JSON.stringify(v);
};

// ---------- schema ----------
const DDL = [
  `CREATE SCHEMA IF NOT EXISTS ${S}`,
  `CREATE TABLE IF NOT EXISTS ${S}.participante (email TEXT PRIMARY KEY, nome TEXT NOT NULL, area TEXT NOT NULL,
     criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(), registrado_em TIMESTAMPTZ)`,
  `CREATE TABLE IF NOT EXISTS ${S}.evento (id BIGSERIAL PRIMARY KEY, email TEXT NOT NULL, tipo TEXT NOT NULL, missao TEXT,
     texto TEXT, conversation_id TEXT, message_id TEXT, detalhe JSONB, criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  `CREATE UNIQUE INDEX IF NOT EXISTS evento_msg_uq ON ${S}.evento (message_id) WHERE message_id IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS evento_email_ix ON ${S}.evento (email, criado_em)`,
  `CREATE TABLE IF NOT EXISTS ${S}.missao_status (email TEXT NOT NULL, missao TEXT NOT NULL, pergunta_ok BOOLEAN NOT NULL DEFAULT FALSE,
     quiz_resposta TEXT, quiz_ok BOOLEAN NOT NULL DEFAULT FALSE, quiz_tentativas INT NOT NULL DEFAULT 0, genie_one BOOLEAN NOT NULL DEFAULT FALSE,
     genie_one_texto TEXT, tarefa BOOLEAN NOT NULL DEFAULT FALSE, concluida_em TIMESTAMPTZ, PRIMARY KEY (email, missao))`,
  `CREATE TABLE IF NOT EXISTS ${S}.ideia (email TEXT PRIMARY KEY, titulo TEXT NOT NULL, problema TEXT NOT NULL, pergunta TEXT NOT NULL,
     resultado TEXT NOT NULL, criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  `CREATE TABLE IF NOT EXISTS ${S}.hackday (email TEXT PRIMARY KEY, participou BOOLEAN NOT NULL DEFAULT FALSE, posicao INT)`,
  `CREATE TABLE IF NOT EXISTS ${S}.config (chave TEXT PRIMARY KEY, valor TEXT)`,
  // v2: aceite de aparecer no placar e na comunidade (LGPD), gravado no cadastro.
  `ALTER TABLE ${S}.participante ADD COLUMN IF NOT EXISTS consentimento_em TIMESTAMPTZ`,
  // v2: comunidade. Publicação só aparece depois de aprovada por um embaixador; reação "útil" não dá pontos.
  `CREATE TABLE IF NOT EXISTS ${S}.publicacao (id BIGSERIAL PRIMARY KEY, email TEXT NOT NULL, tipo TEXT NOT NULL, titulo TEXT NOT NULL,
     texto TEXT NOT NULL, pergunta TEXT, status TEXT NOT NULL DEFAULT 'pendente', motivo TEXT, destaque_em DATE,
     moderado_por TEXT, moderado_em TIMESTAMPTZ, criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  `CREATE INDEX IF NOT EXISTS publicacao_status_ix ON ${S}.publicacao (status, criado_em)`,
  `CREATE INDEX IF NOT EXISTS evento_tipo_ix ON ${S}.evento (tipo, email)`,
  `CREATE TABLE IF NOT EXISTS ${S}.reacao (publicacao_id BIGINT NOT NULL, email TEXT NOT NULL, criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     PRIMARY KEY (publicacao_id, email))`,
  // v2: área Aprenda. "Assisti" é declarado e só vale badge, não pontos.
  `CREATE TABLE IF NOT EXISTS ${S}.video_extra (id_youtube TEXT PRIMARY KEY, titulo TEXT NOT NULL, resumo TEXT NOT NULL, nivel TEXT NOT NULL,
     adicionado_por TEXT NOT NULL, criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  `CREATE TABLE IF NOT EXISTS ${S}.embaixador (email TEXT PRIMARY KEY, nome TEXT NOT NULL, adicionado_por TEXT NOT NULL,
     criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  `CREATE TABLE IF NOT EXISTS ${S}.video_visto (email TEXT NOT NULL, id_youtube TEXT NOT NULL, criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     PRIMARY KEY (email, id_youtube))`,
  `CREATE INDEX IF NOT EXISTS reacao_email_ix ON ${S}.reacao (email)`,
  `CREATE INDEX IF NOT EXISTS publicacao_email_status_ix ON ${S}.publicacao (email, status)`,
  `CREATE TABLE IF NOT EXISTS ${S}.missao_agenda (missao TEXT PRIMARY KEY, abre DATE NOT NULL, fecha DATE NOT NULL, modo TEXT NOT NULL DEFAULT 'auto',
     aberta_em TIMESTAMPTZ, aberta_por TEXT, atualizado_por TEXT, atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(), versao INT NOT NULL DEFAULT 1)`,
  // v3: estimated warehouse cost of each question asked in the app (Query History API, right after the answer).
  `CREATE TABLE IF NOT EXISTS ${S}.pergunta_custo (message_id TEXT PRIMARY KEY, email TEXT NOT NULL, statement_ids TEXT[] NOT NULL DEFAULT '{}',
     estado TEXT NOT NULL DEFAULT 'calculando', tempo_ms BIGINT, bytes_lidos BIGINT, linhas BIGINT, usd DOUBLE PRECISION, usd_hora DOUBLE PRECISION,
     warehouse TEXT, criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(), calculado_em TIMESTAMPTZ)`,
  `CREATE INDEX IF NOT EXISTS pergunta_custo_email_ix ON ${S}.pergunta_custo (email, criado_em)`,
  // v3: question quality (0 to 4: period, metric, breakdown, focus), same rules as the tips in the chat.
  `ALTER TABLE ${S}.pergunta_custo ADD COLUMN IF NOT EXISTS pergunta TEXT`,
  `ALTER TABLE ${S}.pergunta_custo ADD COLUMN IF NOT EXISTS nota INT`,
  `ALTER TABLE ${S}.pergunta_custo ADD COLUMN IF NOT EXISTS criterios JSONB`,
  // v4: each person's language (pt, en, es), chosen with the globe in the header; valid before the registration too.
  `CREATE TABLE IF NOT EXISTS ${S}.preferencia (email TEXT PRIMARY KEY, idioma TEXT NOT NULL, atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
];

// ---------- pontuação ----------
/** alcancadoEm: when the person reached the current points (the latest instant among the sources that gave points), ISO 8601 UTC. */
interface Linha { email: string; nome: string; area: string; registrado: boolean; pontos: number; alcancadoEm: string | null; missoes: Record<string, Record<string, unknown>>; detalhes: Record<string, number> }
/** Points ranking: more points first, then whoever reached them first, then the e-mail. */
const porPontos = porQuemAlcancouPrimeiro<Linha>((l) => l.pontos);
/** Pitch ranking entry: alcancadoEm is when the first evaluation with the best score ended. */
type PitchRk = { email: string; nota: number; alcancadoEm: string | null };

/** Best evaluation score per person; ties go to whoever reached that score first. Annulled pitches do not count. */
const fechaPitch = () => CFG.missoes.find((m) => m.codigo === 'M7')?.fecha ?? '2027-01-28';

/**
 * Pitch ranking, cached for 15 s (it is read by /api/me, the ranking page, the home counters and the ambassadors). An evaluated
 * or annulled pitch clears it at once (limparRankingPitch), so a new score shows right away.
 */
let rankingCache: { em: number; v: Promise<PitchRk[]> } | null = null;
export const limparRankingPitch = () => { rankingCache = null; };
function rankingPitch(kit: Kit): Promise<PitchRk[]> {
  if (rankingCache && Date.now() - rankingCache.em < 15_000) return rankingCache.v;
  const v = lerRankingPitch(kit);
  rankingCache = { em: Date.now(), v };
  v.catch(() => { rankingCache = null; });
  return v;
}
async function lerRankingPitch(kit: Kit): Promise<PitchRk[]> {
  const { rows } = await kit.lakebase.query(`SELECT DISTINCT ON (email) email, nota, concluido_em FROM ${S}.pitch
    WHERE modo = 'avaliacao' AND status = 'avaliado' AND nota IS NOT NULL ORDER BY email, nota DESC, concluido_em ASC`);
  return rows.map((r) => ({ email: str(r.email), nota: num(r.nota), alcancadoEm: paraIso(r.concluido_em) }))
    .sort(porQuemAlcancouPrimeiro((x) => x.nota));
}

async function calcular(kit: Kit, dia: string = hoje()): Promise<Linha[]> {
  const [p, ms, id, rk, dq, ev] = await Promise.all([
    kit.lakebase.query(`SELECT email, nome, area, registrado_em FROM ${S}.participante`),
    kit.lakebase.query(`SELECT * FROM ${S}.missao_status`),
    kit.lakebase.query(`SELECT email, criado_em FROM ${S}.ideia`),
    rankingPitch(kit),
    kit.lakebase.query(`SELECT email, COUNT(*) AS n, MAX(moderado_em) AS em FROM ${S}.publicacao WHERE status = 'aprovada' AND destaque_em IS NOT NULL GROUP BY email`),
    // When each quiz, Genie One and scheduled task first gave points (missao_status keeps only the flags).
    kit.lakebase.query(`SELECT email, tipo, missao, MIN(criado_em) AS em FROM ${S}.evento
      WHERE tipo IN ('genie_one', 'tarefa_agendada') OR (tipo = 'quiz' AND detalhe->>'correta' = 'true') GROUP BY email, tipo, missao`),
  ]);
  // Seus casos: the survey about a workshop case gives points once (only in installs with the case catalog).
  const pesquisas = new Map(CASOS ? (await kit.lakebase.query(`SELECT email, MIN(criado_em) AS em FROM ${S}.pesquisa_caso GROUP BY email`)).rows.map((r) => [str(r.email), paraIso(r.em)]) : []);
  const destaques = new Map(dq.rows.map((r) => [str(r.email), { n: num(r.n), em: paraIso(r.em) }]));
  const eventoEm = new Map(ev.rows.map((r) => [`${str(r.email)}|${str(r.tipo)}|${str(r.missao)}`, paraIso(r.em)]));
  const byMs = new Map<string, Record<string, Record<string, unknown>>>();
  for (const r of ms.rows) {
    const e = str(r.email);
    if (!byMs.has(e)) byMs.set(e, {});
    byMs.get(e)![str(r.missao)] = r;
  }
  const ideias = new Map(id.rows.map((r) => [str(r.email), paraIso(r.criado_em)]));
  const pitch = new Map(rk.map((r, i) => [r.email, { nota: r.nota, pos: i + 1, em: r.alcancadoEm }]));
  const mcfg = new Map(CFG.missoes.map((m) => [m.codigo, m]));
  return p.rows.map((r) => {
    const email = str(r.email);
    const st = byMs.get(email) ?? {};
    const det: Record<string, number> = {};
    // Each source of points also gives the instant it came in (null when no time is known); the latest one is alcancadoEm.
    const quando: unknown[] = [];
    const add = (k: string, v: number, em: unknown) => { if (v) { det[k] = (det[k] ?? 0) + v; quando.push(em); } };
    const concEm = (c: string) => st[c]?.concluida_em;
    // A source without its own event (rows from before the events existed) falls back to when its mission was completed.
    const evEm = (tipo: string, c: string) => eventoEm.get(`${email}|${tipo}|${c}`) ?? paraIso(concEm(c));
    const registrado = r.registrado_em !== null && r.registrado_em !== undefined;
    if (registrado) add('Registro', PONTOS.registro, r.registrado_em);
    const conc = (c: string) => Boolean(concEm(c));
    for (const [c, s] of Object.entries(st)) {
      const m = mcfg.get(c);
      if (!m) continue;
      if (s.concluida_em && c !== 'M7') add(`Missão ${c}`, m.pontos_missao, s.concluida_em);
      if (s.quiz_ok && m.pontos_quiz) add(`Quiz ${c}`, m.pontos_quiz, evEm('quiz', c));
      if (s.tarefa) add('Tarefa agendada', PONTOS.tarefa, evEm('tarefa_agendada', c));
    }
    // The month bonus came with the first Genie One of that month.
    const genieOneEm = (cods: string[]) => primeiroInstante(cods.filter((c) => st[c]?.genie_one).map((c) => evEm('genie_one', c)));
    if (DEZ.some((c) => st[c]?.genie_one) || st.M3?.genie_one) add('Genie One em dezembro', PONTOS.genieOneMes, genieOneEm([...DEZ, 'M3']));
    if (JAN.some((c) => st[c]?.genie_one) || st.M7?.genie_one) add('Genie One em janeiro', PONTOS.genieOneMes, genieOneEm([...JAN, 'M7']));
    if (DEZ.every(conc)) add('Todas as missões de dezembro', PONTOS.sequencia, ultimoInstante(DEZ.map(concEm)));
    if (JAN.every(conc)) add('Todas as missões de janeiro', PONTOS.sequencia, ultimoInstante(JAN.map(concEm)));
    if (ideias.has(email)) add('Ideia para o Genie Pitch', PONTOS.ideia, ideias.get(email));
    // Highlight: the publication keeps no time of the highlight itself, so its last moderation is the closest instant.
    const dqe = destaques.get(email);
    add('Destaque da semana na comunidade', (dqe?.n ?? 0) * PONTOS.destaque, dqe?.em);
    if (pesquisas.has(email)) add('Pesquisa do caso', PONTOS.pesquisaCaso, pesquisas.get(email));
    // Genie Pitch in the app: first valid evaluation, half of the best score (up to 50) and the top 10 bonus by best score.
    // All three count from the first evaluation with the best score (the bonus is paid at the close, but it is earned by that score).
    const pt = pitch.get(email);
    if (pt) {
      add('Genie Pitch avaliado', PONTOS.hackdayPart, pt.em);
      add('Nota do pitch (metade da maior)', Math.min(PONTOS.notaMaxPontos, Math.round(pt.nota / 2)), pt.em);
      // The top 10 bonus is paid when the Genie Pitch closes; until then the position is provisional.
      if (pt.pos <= 10 && dia > fechaPitch()) add(`Pitch: ${pt.pos}º lugar`, HACKDAY_POS[pt.pos] ?? 60, pt.em);
    }
    const pontos = Object.values(det).reduce((a, b) => a + b, 0);
    return { email, nome: str(r.nome), area: str(r.area), registrado, pontos, alcancadoEm: ultimoInstante(quando), missoes: st, detalhes: det };
  });
}

function concluiSeCompleta(s: Record<string, unknown> | undefined, m: Missao, extra: { ideia?: boolean; treino?: boolean; pitch?: boolean }): boolean {
  if (!s) return false;
  if (m.codigo === 'M7') return Boolean(extra.pitch);
  if (!s.pergunta_ok) return false;
  if (m.quiz && !s.quiz_ok) return false;
  if (m.codigo === 'M5' && !extra.ideia) return false;
  if (m.codigo === 'M6' && !extra.treino) return false;
  return true;
}

// ---------- ics ----------
/** The app URL: from the install, or (first install, before the URL is known) from the request host. */
function appUrl(req: Request): string {
  if (APP_URL) return APP_URL;
  const h = req.header('x-forwarded-host') ?? '';
  return /^[a-z0-9.-]+\.databricksapps\.com$/i.test(h) ? `https://${h}` : '';
}
const ICS_TEXTO: Record<'pt' | 'en' | 'es', { aberta: (a: string, f: string) => string; app: string; alarme: string }> = {
  pt: { aberta: (a, f) => `Missão aberta de ${a} a ${f}.`, app: 'App', alarme: 'Nova missão no app Desafio +IA' },
  en: { aberta: (a, f) => `Mission open from ${a} to ${f}.`, app: 'App', alarme: 'New mission in the +AI Challenge app' },
  es: { aberta: (a, f) => `Misión abierta del ${a} al ${f}.`, app: 'App', alarme: 'Nueva misión en la app Desafío +AI' },
};
/** Missions in the person's calendar, in their language (dates in ISO order are shown as in each language). */
function ics(url: string, l: 'pt' | 'en' | 'es' = 'pt'): string {
  const tx = ICS_TEXTO[l]; const ct = l === 'pt' ? CFG : CFG_IDIOMA[l];
  const dataEm = (iso: string) => { const [y, mo, d] = iso.split('-'); return l === 'en' ? `${mo}/${d}/${y}` : `${d}/${mo}/${y}`; };
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Programa Embaixador Genie//Missoes//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const m of CFG.missoes) {
    const d = m.abre.replace(/-/g, '');
    const tm = missaoEm(ct, m.codigo) ?? m;
    const desc = `${tm.tema}. ${tx.aberta(dataEm(m.abre), dataEm(m.fecha))}${url ? ` ${tx.app}: ${url}` : ''}`;
    lines.push('BEGIN:VEVENT', `UID:${m.codigo}-${CFG.empresa_curta.replace(/\W/g, '')}@missoes-genie`, `SEQUENCE:${AGENDA_VERSAO}`, `DTSTAMP:${stamp}`,
      `DTSTART;TZID=America/Sao_Paulo:${d}T090000`, `DTEND;TZID=America/Sao_Paulo:${d}T091500`,
      `SUMMARY:Desafio +IA · ${m.codigo} ${tm.titulo}`, `DESCRIPTION:${desc.replace(/,/g, '\\,')}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${tx.alarme}`, 'TRIGGER:-PT0M', 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

/** "Seus dados" journey: the three dates of the challenge (end of phase 1, pitch opening and pitch closing). */
function icsJornada(url: string, l: 'pt' | 'en' | 'es' = 'pt'): string {
  const T = {
    pt: [['fase1', 'Desafio +IA · fim da Tarefa 1', 'Último dia para os 4 passos da Tarefa 1.'], ['abre', 'Desafio +IA · Genie Ideia abre', 'Grave a sua apresentação com os seus dados.'], ['fecha', 'Desafio +IA · último dia do Genie Ideia', 'Último dia para gravar a apresentação avaliada.']],
    en: [['fase1', '+AI Challenge · end of Task 1', 'Last day for the 4 steps of Task 1.'], ['abre', '+AI Challenge · Genie Idea opens', 'Record your presentation with your data.'], ['fecha', '+AI Challenge · last day of the Genie Idea', 'Last day to record the evaluated presentation.']],
    es: [['fase1', 'Desafío +AI · fin de la Tarea 1', 'Último día para los 4 pasos de la Tarea 1.'], ['abre', 'Desafío +AI · abre el Genie Idea', 'Graba tu presentación con tus datos.'], ['fecha', 'Desafío +AI · último día del Genie Idea', 'Último día para grabar la presentación evaluada.']],
  }[l];
  const dia: Record<string, string> = { fase1: DATAS.fase1Fim, abre: DATAS.fase2Inicio, fecha: DATAS.fase2Fim };
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Desafio +IA//Seus dados//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const [k, titulo, texto] of T) {
    const d = dia[k].replace(/-/g, '');
    lines.push('BEGIN:VEVENT', `UID:${k}-jornada@desafio-genie`, `DTSTAMP:${stamp}`, `DTSTART;TZID=America/Sao_Paulo:${d}T090000`, `DTEND;TZID=America/Sao_Paulo:${d}T091500`,
      `SUMMARY:${titulo}`, `DESCRIPTION:${(texto + (url ? ` ${url}` : '')).replace(/,/g, '\\,')}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

function csv(rows: (string | number)[][]): string {
  // A cell that starts with = + - @ would run as a formula in Excel: prefix it with an apostrophe.
  const cel = (c: string | number) => { const s = String(c); return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; };
  return rows.map((r) => r.map((c) => `"${cel(c).replace(/"/g, '""')}"`).join(';')).join('\n');
}

// ---------- rotas ----------
// DATE columns arrive as a Date at local midnight of the server; keep the calendar day, never shift it to UTC.
const dia = (v: unknown): string => {
  if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  return str(v).slice(0, 10);
};
const SEM_HTML = (t: string) => !/<[^>]*>/.test(t);
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
/** YouTube id from an id or a URL (watch?v=, youtu.be/, shorts/, embed/). */
function idYoutube(v: string): string | null {
  const t = v.trim();
  if (YT_ID.test(t)) return t;
  const m = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(t);
  return m ? m[1] : null;
}
const VideoNovo = z.object({
  url: z.string().max(300),
  titulo: z.string().trim().min(3).max(120).refine(SEM_HTML),
  resumo: z.string().trim().min(3).max(200).refine(SEM_HTML),
  nivel: z.enum(['Começar', 'Ir além']),
});
const META_APRENDIZ = 3;
/** "Pergunta de valor" badge: complete questions (score 4 of 4) about the data. Badge only, no points (the rules were already published). */
const META_VALOR = 5;
const Publicacao = z.object({
  tipo: z.enum(['descoberta', 'ideia']),
  titulo: z.string().trim().min(3).max(120).refine(SEM_HTML),
  texto: z.string().trim().min(10).max(600).refine(SEM_HTML),
  pergunta: z.string().trim().min(5).max(300).refine(SEM_HTML),
});
const Moderacao = z.object({ acao: z.enum(['aprovar', 'recusar', 'destaque', 'tirar_destaque']), motivo: z.string().trim().max(300).optional() });
const Registro = z.object({ nome: z.string().trim().min(2).max(120), area: z.string().trim().min(2).max(80), consentimento: z.literal(true) });
const Pergunta = z.object({ pergunta: z.string().trim().min(1).max(2000), conversationId: z.string().max(100).optional(), messageId: z.string().max(100),
  statementIds: z.array(z.string().regex(/^[0-9a-f-]{8,64}$/i)).max(5).default([]) });
const Quiz = z.object({ resposta: z.string().max(200) });
const GenieOne = z.object({ texto: z.string().trim().min(5).max(500) });
const Ideia = z.object({ titulo: z.string().trim().min(3).max(150), problema: z.string().trim().min(3).max(1500), pergunta: z.string().trim().min(3).max(1500), resultado: z.string().trim().min(3).max(1500) });

// ---------- personalização pelos embaixadores ----------
const LOGO_MAX = 300 * 1024;
/** Logo: data URL of PNG, JPEG, WebP or SVG up to 300 KB; SVG without scripts, event handlers or external links. */
function logoValido(v: string): string | null {
  const m = /^data:image\/(png|jpeg|webp|svg\+xml);base64,([A-Za-z0-9+/=]+)$/.exec(v);
  if (!m) return 'Use PNG, JPG, WebP ou SVG';
  const bytes = Buffer.from(m[2], 'base64');
  if (bytes.length > LOGO_MAX) return 'O logo tem de ter até 300 KB';
  if (m[1] === 'svg+xml' && /<script|\son[a-z]+\s*=|javascript:|<foreignObject|href\s*=\s*["']?(https?:|\/\/)/i.test(bytes.toString('utf-8'))) return 'SVG com script ou link externo não é aceito';
  return null;
}
/** Relative luminance (WCAG) of a #RRGGBB colour. */
function luminancia(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
/** The accent carries white text and coloured text on white: it needs at least 3:1 against white. */
const contrasteBranco = (hex: string) => 1.05 / (luminancia(hex) + 0.05);
const Marca = z.object({
  logo: z.string().max(450_000).nullable().optional(),
  cor: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  boasVindas: z.string().trim().max(400).refine((t) => !/<[^>]*>/.test(t)).optional(),
  canalTeams: z.string().trim().max(120).refine((t) => !/<[^>]*>/.test(t)).optional(),
  // Question cost and quality, chosen by the company: show the cost to participants, currency, tips while typing.
  custoVisivel: z.boolean().optional(),
  moeda: z.enum(['USD', 'BRL']).optional(),
  cambio: z.number().min(1).max(20).optional(),
  dicasPergunta: z.boolean().optional(),
});
async function marcaDe(kit: Kit) {
  const { rows } = await kit.lakebase.query(`SELECT chave, valor FROM ${S}.config WHERE chave IN ('logo', 'cor_destaque', 'boas_vindas', 'canal_teams',
    'custo_visivel', 'moeda', 'cambio', 'dicas_pergunta')`);
  const c = Object.fromEntries(rows.map((r) => [str(r.chave), str(r.valor)]));
  const inst = marcaDaInstalacao();
  return { logo: c.logo || inst.logo, logoEscuro: c.logo ? null : inst.logoEscuro, cor: c.cor_destaque || inst.cor, boasVindas: c.boas_vindas ?? '', canalTeams: c.canal_teams ?? CFG.sobre.canal_teams,
    custoVisivel: c.custo_visivel !== 'nao', moeda: c.moeda === 'BRL' ? 'BRL' : 'USD', cambio: Number(c.cambio) > 0 ? Number(c.cambio) : 5.5, dicasPergunta: c.dicas_pergunta !== 'nao' };
}

async function carregarEmbaixadores(kit: Kit) {
  const { rows } = await kit.lakebase.query(`SELECT email, nome FROM ${S}.embaixador`);
  EMBAIXADORES_APP = new Map(rows.map((r) => [str(r.email), str(r.nome)]));
}
async function carregarAgenda(kit: Kit) {
  const { rows } = await kit.lakebase.query(`SELECT missao, to_char(abre, 'YYYY-MM-DD') AS abre, to_char(fecha, 'YYYY-MM-DD') AS fecha, modo,
    aberta_em, aberta_por, atualizado_por, atualizado_em, versao FROM ${S}.missao_agenda`);
  const por = new Map(rows.map((r) => [str(r.missao), r]));
  const nova = new Map<string, Agenda>();
  let versao = 0;
  for (const m of CFG.missoes) {
    const r = por.get(m.codigo);
    const p = PACOTE.get(m.codigo)!;
    m.abre = r ? str(r.abre) : p.abre;
    m.fecha = r ? str(r.fecha) : p.fecha;
    if (r) {
      nova.set(m.codigo, { modo: str(r.modo) === 'manual' ? 'manual' : 'auto', abertaEm: r.aberta_em ? str(r.aberta_em) : null, abertaPor: r.aberta_por ? str(r.aberta_por) : null,
        atualizadoPor: r.atualizado_por ? str(r.atualizado_por) : null, atualizadoEm: r.atualizado_em ? str(r.atualizado_em) : null });
      versao += num(r.versao);
    }
  }
  AGENDA = nova; AGENDA_VERSAO = versao;
}

/** Keeps the Unity Catalog calendar (read by the program Genie and the daily reminder) in line with the app. */
async function sincronizarUC(codigos: string[]): Promise<string> {
  const fq = (process.env.UC_SCHEMA ?? '').replace(/[^A-Za-z0-9_.`-]/g, '');
  const wh = process.env.DATABRICKS_WAREHOUSE_ID ?? '';
  if (!fq || !wh || codigos.length === 0) return fq && wh ? 'ok' : 'nao_configurado';
  for (const c of codigos) {
    const m = CFG.missoes.find((x) => x.codigo === c)!;
    try {
      await sqlSp(`UPDATE ${fq}.calendario_missoes SET abre = CAST(:abre AS DATE), fecha = CAST(:fecha AS DATE) WHERE codigo = :codigo`,
        [{ name: 'abre', value: m.abre }, { name: 'fecha', value: m.fecha }, { name: 'codigo', value: c }]);
    } catch (e) { return `falhou: ${(e as Error).message}`.slice(0, 300); }
  }
  return 'ok';
}
/** Names shown to participants (About, FAQ): the ones of the package plus the ambassadors added in the app. */
/** A readable name from an e-mail (fixed ambassadors of the install have no name): "ana.souza@x" -> "Ana Souza". */
const nomeDoEmail = (e: string) => e.split('@')[0].split(/[._-]+/).filter(Boolean).map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
const nomesEmbaixadores = () => {
  const base = CFG.embaixadores.filter((n) => n.trim());
  const app = [...EMBAIXADORES_APP.values()].filter((n) => n.trim() && !base.includes(n));
  const lista = [...base, ...app];
  // Template install with only the installer as ambassador: show the installer instead of an empty list.
  return lista.length ? lista : EMBAIXADORES.map(nomeDoEmail);
};

let BANCO_OK = false;
/**
 * Moving an installation to a new app (a new service principal): the new app owns a new schema and, once, copies the
 * rows of the old schema (PG_COPIAR_DE), which it can read thanks to a GRANT made by the installer. The old schema is
 * not touched. Runs only while the marker "copia_origem" is absent, so a restart never copies twice.
 */
async function copiarDadosAntigos(kit: Kit) {
  const origem = (process.env.PG_COPIAR_DE ?? '').trim();
  if (!origem || origem === S) return;
  if (!/^[a-z_][a-z0-9_]*$/.test(origem)) { console.warn('[missoes] PG_COPIAR_DE inválido:', origem); return; }
  const feito = await kit.lakebase.query(`SELECT valor FROM ${S}.config WHERE chave = 'copia_origem'`);
  if (feito.rows.length) return;
  const tabs = await kit.lakebase.query(
    `SELECT t.table_name FROM information_schema.tables t JOIN information_schema.tables o ON o.table_name = t.table_name AND o.table_schema = $2
     WHERE t.table_schema = $1 AND t.table_type = 'BASE TABLE'`, [S, origem]);
  // No table visible yet means the GRANT on the old schema is missing: try again on the next start, do not mark as done.
  if (!tabs.rows.length) { console.warn(`[missoes] schema ${origem} sem tabelas visíveis: falta o GRANT de leitura para o app; a cópia fica para a próxima subida`); return; }
  let linhas = 0;
  for (const { table_name: t } of tabs.rows as { table_name: string }[]) {
    const cols = await kit.lakebase.query(
      `SELECT c.column_name FROM information_schema.columns c JOIN information_schema.columns o
         ON o.table_schema = $3 AND o.table_name = c.table_name AND o.column_name = c.column_name
       WHERE c.table_schema = $1 AND c.table_name = $2 ORDER BY c.ordinal_position`, [S, t, origem]);
    const lista = (cols.rows as { column_name: string }[]).map((c) => `"${c.column_name}"`).join(', ');
    if (!lista) continue;
    const r = await kit.lakebase.query(`INSERT INTO ${S}."${t}" (${lista}) SELECT ${lista} FROM ${origem}."${t}" ON CONFLICT DO NOTHING RETURNING 1`);
    linhas += r.rows.length;
    // Serial ids continue after the copied rows.
    const seq = await kit.lakebase.query(`SELECT pg_get_serial_sequence($1, 'id') AS s`, [`${S}.${t}`]).catch(() => ({ rows: [] as { s: string | null }[] }));
    const nomeSeq = (seq.rows[0] as { s?: string | null } | undefined)?.s;
    if (nomeSeq) await kit.lakebase.query(`SELECT setval($1, GREATEST((SELECT COALESCE(MAX(id), 0) FROM ${S}."${t}"), 1))`, [nomeSeq]);
  }
  await kit.lakebase.query(`INSERT INTO ${S}.config (chave, valor) VALUES ('copia_origem', $1) ON CONFLICT (chave) DO NOTHING`, [origem]);
  console.log(`[missoes] dados copiados de ${origem} para ${S}: ${tabs.rows.length} tabelas, ${linhas} linhas`);
}

const UC = () => (process.env.UC_SCHEMA ?? '').replace(/[^A-Za-z0-9_.`-]/g, '');
async function dadosSetup(kit: Kit): Promise<(DadosEmpresa & { concluido: boolean }) | null> {
  const { rows } = await kit.lakebase.query(`SELECT chave, valor FROM ${S}.config WHERE chave IN ('setup_empresa', 'setup_concluido', 'canal_teams')`);
  const c = Object.fromEntries(rows.map((r) => [str(r.chave), str(r.valor)]));
  if (!c.setup_empresa) return null;
  const d = JSON.parse(c.setup_empresa) as DadosEmpresa;
  return { ...d, canal: c.canal_teams || d.canal, concluido: c.setup_concluido === '1' };
}
/** Template install: on start, the company saved by the wizard becomes the program configuration. */
async function carregarSetup(kit: Kit) {
  const d = await dadosSetup(kit);
  if (!d || !d.concluido || !setorExiste(d.setor)) {
    // Not configured yet: a neutral program (no markers on screen) until the wizard ends.
    const padrao = listarSetores()[0]?.id;
    if (padrao) aplicarConfig(montarConfig({ empresa: 'Sua empresa', empresaCurta: 'Sua empresa', setor: padrao, canal: '', areas: [], embaixadores: [] }, UC()));
    return;
  }
  aplicarConfig(montarConfig(d, UC()));
  SETUP_OK = true;
  console.log(`[setup] ${d.empresaCurta} · setor ${d.setor}`);
}

/** True once the schema is ready (the /api routes answer 503 before that). */
export const bancoPronto = () => BANCO_OK;
async function prepararBanco(kit: Kit) {
  for (const q of [...DDL, ...PITCH_DDL(S), ...(CHAT_DADOS ? DADOS_DDL(S) : []), ...(JORNADA_DADOS ? JORNADA_DDL(S) : [])]) await kit.lakebase.query(q);
  await copiarDadosAntigos(kit);
  await carregarEmbaixadores(kit);
  if (MODO_WIZARD) await carregarSetup(kit);
  await carregarAgenda(kit);
  // A full reinstall rewrites the UC calendar with the package dates: put back the ones changed in the app.
  if (AGENDA.size) void sincronizarUC([...AGENDA.keys()]).then((r) => { if (r !== 'ok') console.warn('[missoes] calendário no UC:', r); }).catch(() => {});
  setInterval(() => { void carregarEmbaixadores(kit).catch(() => {}); void carregarAgenda(kit).catch(() => {}); }, 60_000).unref();
  BANCO_OK = true;
  console.log(`[missoes] esquema ${S} pronto`);
}

export async function setupMissoes(kit: Kit) {
  // A database not ready at start (Lakebase waking up, the app's Postgres role not there yet, or another instance creating
  // the same tables at the same moment) is tried again in the background, with backoff up to 1 minute, instead of leaving
  // every /api route at 503 until a restart. The statements are idempotent, so running them again is safe.
  let tentativa = 0;
  const preparar = async (): Promise<void> => {
    try { await prepararBanco(kit); } catch (err) {
      const espera = Math.min(60_000, 5_000 * 2 ** tentativa++);
      console.error(`[missoes] falha ao preparar o banco (nova tentativa em ${espera / 1000} s):`, (err as Error).message);
      setTimeout(() => { void preparar(); }, espera).unref();
    }
  };
  await preparar();
  // The ranking of everyone is computed at most every 20 s per day; writes that can change points clear it.
  const SEM_PONTOS = /^\/api\/(dados\/(perguntar|resposta|resultado|historico)|sugestoes|agente\/|conectores|sharepoint\/|pitch\/[^/]+\/(trecho|tela)|jornada\/(pergunta-geral|tenho-dados))/;
  const cache = new Map<string, { em: number; linhas: Promise<Linha[]> }>();
  const calcularC = (dia: string) => {
    const c = cache.get(dia);
    if (c && Date.now() - c.em < 20_000) return c.linhas;
    const linhas = calcular(kit, dia);
    cache.set(dia, { em: Date.now(), linhas });
    linhas.catch(() => cache.delete(dia));
    return linhas;
  };
  let ultimaCargaEmb = 0;
  const ensureStatus = async (email: string, c: string) => {
    await kit.lakebase.query(`INSERT INTO ${S}.missao_status (email, missao) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [email, c]);
    const { rows } = await kit.lakebase.query(`SELECT * FROM ${S}.missao_status WHERE email = $1 AND missao = $2`, [email, c]);
    return rows[0];
  };
  /** Practice of at least 60 s (M6) and a valid evaluation (M7). */
  const pitchesDe = async (email: string) => {
    const { rows } = await kit.lakebase.query(`SELECT
        bool_or(modo = 'treino' AND status = 'avaliado' AND duracao_s >= 60) AS treino,
        bool_or(modo = 'avaliacao' AND status = 'avaliado') AS avaliado
      FROM ${S}.pitch WHERE email = $1`, [email]);
    return { treino: Boolean(rows[0]?.treino), avaliado: Boolean(rows[0]?.avaliado) };
  };
  const tentaConcluir = async (email: string, m: Missao) => {
    const s = await ensureStatus(email, m.codigo);
    const ideia = (await kit.lakebase.query(`SELECT 1 FROM ${S}.ideia WHERE email = $1`, [email])).rows.length > 0;
    const pe = await pitchesDe(email);
    if (!s.concluida_em && concluiSeCompleta(s, m, { ideia, treino: pe.treino, pitch: pe.avaliado })) {
      await kit.lakebase.query(`UPDATE ${S}.missao_status SET concluida_em = NOW() WHERE email = $1 AND missao = $2`, [email, m.codigo]);
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, missao) VALUES ($1, 'missao_concluida', $2)`, [email, m.codigo]);
    }
  };
  const abertaOu400 = (req: Request, res: Response): Missao | null => {
    const m = CFG.missoes.find((x) => x.codigo === req.params.codigo);
    if (!m) { res.status(404).json({ error: 'Missão não encontrada' }); return null; }
    if (estado(m, hojeVale(req)) !== 'aberta') { res.status(400).json({ error: 'Esta missão não está aberta hoje' }); return null; }
    return m;
  };
  const wrap = (fn: (req: Request, res: Response) => Promise<void>) => async (req: Request, res: Response) => {
    try { await fn(req, res); } catch (err) { console.error('[missoes]', err); if (!res.headersSent) res.status(500).json({ error: 'Erro interno' }); }
    // A write clears the ranking cache, except the frequent ones that never change points (chat answers, agent turns,
    // suggestions, connectors, audio and screen pieces of a pitch): with many people asking at once, clearing on each of them
    // made every /api/me recompute the whole ranking.
    finally { if (req.method !== 'GET' && !SEM_PONTOS.test(req.path)) cache.clear(); if (req.method !== 'GET' && /^\/api\/(pitch|admin\/pitch)\/[^/]+\/(fim|anular)$/.test(req.path)) limparRankingPitch(); }
  };

  /** Measures the cost of one answered question in the background and stores it (never blocks the answer). */
  const medirPergunta = async (email: string, messageId: string, ids: string[], pergunta: string) => {
    try {
      const a = avaliarPergunta(pergunta);
      await kit.lakebase.query(`INSERT INTO ${S}.pergunta_custo (message_id, email, statement_ids, estado, pergunta, nota, criterios)
        VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
        [messageId, email, ids, ids.length ? 'calculando' : 'sem_sql', pergunta, a.aplicavel ? a.nota : null, a.aplicavel ? JSON.stringify(a.criterios) : null]);
      if (!ids.length) return;
      const m = await medirConsultas(ids).catch((e: Error) => { console.warn('[custo] historico:', e.message.slice(0, 200)); return null; });
      await kit.lakebase.query(`UPDATE ${S}.pergunta_custo SET estado = $2, tempo_ms = $3, bytes_lidos = $4, linhas = $5, usd = $6, usd_hora = $7, warehouse = $8,
        calculado_em = NOW() WHERE message_id = $1`,
        m ? [messageId, 'ok', m.tempoMs, m.bytesLidos, m.linhas, m.usd, m.taxa.usdHora, m.warehouse] : [messageId, 'indisponivel', null, null, null, null, null, null]);
    } catch (e) { console.warn('[custo] gravar:', (e as Error).message.slice(0, 200)); }
  };

  kit.server.extend((app) => {
    // Participant messages in English or Spanish when the browser asks (X-Idioma); the routes keep writing Portuguese.
    app.use('/api', traduzirRespostas);
    // No signed-in person (production without the proxy header) or no database: refuse instead of guessing.
    app.use('/api', (req, res, next) => {
      if (!userOf(req)) { res.status(401).json({ error: 'Sessão sem usuário identificado' }); return; }
      if (!BANCO_OK) { res.status(503).json({ error: 'O banco do app não está pronto. Avise os embaixadores.' }); return; }
      next();
    });

    // ---------- wizard de configuração (instalação pelo template) ----------
    const SetupBody = z.object({
      empresa: z.string().trim().min(2).max(120), empresaCurta: z.string().trim().min(2).max(60), setor: z.string().refine(setorExiste),
      canal: z.string().trim().max(120).default(''),
      areas: z.array(z.object({ area: z.string().trim().min(2).max(60), meta: z.number().int().min(0).max(100000) })).min(1).max(30),
    });
    app.get('/api/admin/setup', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const d = await dadosSetup(kit);
      const modelo = (k: string) => (process.env[k] ?? '').trim();
      res.json({
        modo: MODO_WIZARD ? 'wizard' : 'pronto', concluido: SETUP_OK, dados: d, setores: listarSetores(), progresso: progressoSetup(),
        uc: UC(), appUrl: APP_URL, grupo: process.env.PARTICIPANTES_GROUP ?? '',
        embaixadores: [...EMBAIXADORES.map((e) => ({ email: e, nome: '', fixo: true })), ...[...EMBAIXADORES_APP.entries()].map(([e, n]) => ({ email: e, nome: n, fixo: false }))],
        modelos: { avaliacao: Boolean(modelo('DATABRICKS_SERVING_ENDPOINT_NAME')), telas: Boolean(modelo('DATABRICKS_SERVING_ENDPOINT_FAST')), transcricao: Boolean(modelo('DATABRICKS_SERVING_ENDPOINT_STT')),
          transcricaoTipo: modelo('DATABRICKS_SERVING_ENDPOINT_STT_TIPO') === 'whisper' ? 'whisper' : modelo('DATABRICKS_SERVING_ENDPOINT_STT') ? 'gemini' : '', voz: Boolean(modelo('DATABRICKS_SERVING_ENDPOINT_TTS')) },
      });
    }));
    app.post('/api/admin/setup', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      if (!MODO_WIZARD) { res.status(400).json({ error: 'Esta instalação já vem configurada pelo arquivo de instalação' }); return; }
      const b = SetupBody.safeParse(req.body);
      if (!b.success) { res.status(400).json({ error: 'Confira o nome da empresa, o setor e as áreas' }); return; }
      const fq = UC();
      if (!fq || !process.env.DATABRICKS_WAREHOUSE_ID) { res.status(400).json({ error: 'Instalação sem schema ou warehouse: rode o instalar.sh de novo' }); return; }
      // The Teams channel is edited in Personalização (step 1 of the wizard); an empty one becomes "Genie <empresa>".
      const canalSalvo = (await marcaDe(kit)).canalTeams;
      const canal = b.data.canal || (canalSalvo && canalSalvo !== 'Genie Sua empresa' ? canalSalvo : '');
      const nomesApp = [...EMBAIXADORES_APP.values()].filter((n) => n.trim());
      const d: DadosEmpresa = { ...b.data, canal, embaixadores: nomesApp.length ? nomesApp : EMBAIXADORES.map(nomeDoEmail) };
      await kit.lakebase.query(`INSERT INTO ${S}.config (chave, valor) VALUES ('setup_empresa', $1) ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`, [JSON.stringify(d)]);
      aplicarSetup(d, fq, async () => {
        aplicarConfig(montarConfig(d, fq));
        await kit.lakebase.query(`INSERT INTO ${S}.config (chave, valor) VALUES ('setup_concluido', '1') ON CONFLICT (chave) DO UPDATE SET valor = '1'`);
        SETUP_OK = true;
        await carregarAgenda(kit);
        if (AGENDA.size) await sincronizarUC([...AGENDA.keys()]);
      });
      res.json({ ok: true, progresso: progressoSetup() });
    }));
    app.get('/api/admin/setup/progresso', wrap((req, res) => { if (guard(req, res)) res.json({ progresso: progressoSetup(), concluido: SETUP_OK }); return Promise.resolve(); }));
    app.post('/api/admin/setup/verificar', wrap(async (req, res) => { if (!guard(req, res)) return; res.json({ itens: await verificarAcessos(UC()) }); }));

    app.get('/api/me', wrap(async (req, res) => {
      const email = userOf(req);
      const d = hoje(req);
      if (Date.now() - ultimaCargaEmb > 10_000) { ultimaCargaEmb = Date.now(); await Promise.all([carregarEmbaixadores(kit), carregarAgenda(kit)]); } // changes made on another instance
      // Independent reads in parallel: the page load waits for the slowest query, not for the sum of all of them.
      const [, linhas, ideiaR, pe, marca, tourR, pendR] = await Promise.all([
        kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo) SELECT $1, 'acesso' WHERE NOT EXISTS
          (SELECT 1 FROM ${S}.evento WHERE email = $1 AND tipo = 'acesso' AND criado_em >= date_trunc('day', NOW()))`, [email]), // one access event per person per day
        calcularC(hojeVale(req)),
        kit.lakebase.query(`SELECT titulo, problema, pergunta, resultado FROM ${S}.ideia WHERE email = $1`, [email]),
        pitchesDe(email),
        marcaDe(kit),
        kit.lakebase.query(`SELECT 1 FROM ${S}.evento WHERE email = $1 AND tipo = 'onboarding' LIMIT 1`, [email]),
        isEmbaixador(email) ? kit.lakebase.query(`SELECT COUNT(*) AS n FROM ${S}.publicacao WHERE status = 'pendente'`) : Promise.resolve(null),
      ]);
      const ordenado = [...linhas].filter((l) => l.registrado).sort(porPontos);
      const eu = linhas.find((l) => l.email === email);
      const ideia = ideiaR.rows[0] ?? null;
      const tour = tourR.rows.length > 0;
      const idioma = str((await kit.lakebase.query(`SELECT idioma FROM ${S}.preferencia WHERE email = $1`, [email])).rows[0]?.idioma) || null;
      const pendentes = pendR ? num(pendR.rows[0]?.n) : 0;
      const ct = cfgDe(req);
      res.json({ pendentesModeracao: pendentes, meta: CFG.meta, operacao: { rotulo: ct.operacao.rotulo, linhaExemplo: CFG.operacao.linha_exemplo, perguntaExemplo: ct.operacao.pergunta_exemplo, ilustracao: ct.operacao.ilustracao, boasPerguntas: ct.boas_perguntas },
        programaInicio: CFG.missoes.reduce((a, m) => (m.abre < a ? m.abre : a), '9999-12-31'), programaFim: CFG.missoes.reduce((a, m) => (m.fecha > a ? m.fecha : a), ''),
        email, hoje: d, empresa: CFG.empresa, empresaCurta: CFG.empresa_curta, embaixadores: nomesEmbaixadores(), areas: AREAS ? AREAS.areas.map((a) => a.nome) : CFG.areas,
        embaixador: isEmbaixador(email), jornada: JORNADA_DADOS ? 'dados' : 'missoes', datasJornada: DATAS, textosMarca: JORNADA_DADOS ? textosDaMarca(CFG.empresa_curta) : null, programa: JORNADA_DADOS ? programaDaMarca(idiomaDe(req)) : null, genieGeral: JORNADA_DADOS && Boolean(AGENTE_ID), genieGeralUrl: JORNADA_DADOS && AGENTE_ID ? `${hostDados()}/genie/rooms/${AGENTE_ID}` : null, perguntasAgente: (AREAS?.perguntas_agente ?? []).map((x) => emTexto(x, idiomaDe(req))), fotoCamiseta: JORNADA_DADOS && temFotoCamiseta(), fotoCamisetaUrl: JORNADA_DADOS ? urlFotoCamiseta() : null, chatDados: CHAT_DADOS, casos: Boolean(CASOS), dadosAbas: DADOS_ABAS, setupPendente: !SETUP_OK, genieOneUrl: GENIE_ONE_URL, logo: marca.logo, logoEscuro: marca.logoEscuro, corDestaque: marca.cor, boasVindas: marca.boasVindas, tourVisto: tour, idioma,
        perguntas: { custoVisivel: marca.custoVisivel || isEmbaixador(email), moeda: marca.moeda, cambio: marca.cambio, dicas: marca.dicasPergunta },
        regras: { ...PONTOS, hackdayPos: HACKDAY_POS, hackdayPosDemais: 60 },
        participante: eu ? { nome: eu.nome, area: eu.area, registrado: eu.registrado, pontos: eu.pontos, alcancadoEm: eu.alcancadoEm, detalhes: eu.detalhes,
          posicao: eu.registrado ? ordenado.findIndex((l) => l.email === email) + 1 : null } : null,
        totalParticipantes: ordenado.length,
        missaoAtual: missaoAtual(d)?.codigo ?? null,
        ideia, pitchTreino: pe.treino, pitchAvaliado: pe.avaliado,
        missoes: CFG.missoes.map((m) => {
          const s = eu?.missoes[m.codigo];
          const tm = missaoEm(ct, m.codigo) ?? m;
          return { codigo: m.codigo, titulo: tm.titulo, abre: m.abre, fecha: m.fecha, janela: tm.janela, tema: tm.tema,
            pontosMissao: m.pontos_missao, pontosQuiz: m.pontos_quiz, estado: estado(m, d), modo: modoDe(m), aguardando: aguardando(m, d),
            quiz: m.quiz ? { pergunta: tm.quiz?.pergunta ?? m.quiz.pergunta, dica: tm.quiz?.dica ?? m.quiz.dica, opcoes: tm.quiz?.opcoes ?? m.quiz.opcoes } : null,
            status: { perguntaOk: Boolean(s?.pergunta_ok), quizOk: Boolean(s?.quiz_ok), quizTentativas: num(s?.quiz_tentativas),
              genieOne: Boolean(s?.genie_one), tarefa: Boolean(s?.tarefa), concluida: Boolean(s?.concluida_em) } };
        }),
      });
    }));

    // O tour de boas-vindas foi visto (abre sozinho só na primeira visita).
    app.post('/api/me/idioma', wrap(async (req, res) => {
      const b = z.object({ idioma: z.enum(['pt', 'en', 'es']) }).safeParse(req.body);
      if (!b.success) { res.status(400).json({ error: 'Idioma inválido' }); return; }
      await kit.lakebase.query(`INSERT INTO ${S}.preferencia (email, idioma) VALUES ($1, $2)
        ON CONFLICT (email) DO UPDATE SET idioma = EXCLUDED.idioma, atualizado_em = NOW()`, [userOf(req), b.data.idioma]);
      res.json({ ok: true });
    }));

    app.post('/api/onboarding', wrap(async (req, res) => {
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo) VALUES ($1, 'onboarding')`, [userOf(req)]);
      res.json({ ok: true });
    }));

    // LGPD: the person leaves the program and everything that identifies them in the app is deleted.
    app.post('/api/sair', wrap(async (req, res) => {
      const email = userOf(req);
      const b = z.object({ confirmo: z.literal(true) }).safeParse(req.body);
      if (!b.success) { res.status(400).json({ error: 'Confirme a saída do programa' }); return; }
      const ids = `(SELECT id FROM ${S}.pitch WHERE email = $1)`;
      for (const sql of [
        `DELETE FROM ${S}.pitch_trecho WHERE pitch_id IN ${ids}`, `DELETE FROM ${S}.pitch WHERE email = $1`,
        `DELETE FROM ${S}.reacao WHERE email = $1`, `DELETE FROM ${S}.reacao WHERE publicacao_id IN (SELECT id FROM ${S}.publicacao WHERE email = $1)`,
        `DELETE FROM ${S}.publicacao WHERE email = $1`, `DELETE FROM ${S}.ideia WHERE email = $1`, `DELETE FROM ${S}.missao_status WHERE email = $1`,
        `DELETE FROM ${S}.video_visto WHERE email = $1`, `DELETE FROM ${S}.hackday WHERE email = $1`, `DELETE FROM ${S}.evento WHERE email = $1`, `DELETE FROM ${S}.pergunta_custo WHERE email = $1`, `DELETE FROM ${S}.preferencia WHERE email = $1`,
        // "Seus dados" journey tables (the spreadsheets in the lake belong to the person and stay there).
        ...(CHAT_DADOS ? ['dados_resposta', 'pesquisa_caso', 'caso_participante', 'interesse_workshop'].map((t) => `DELETE FROM ${S}.${t} WHERE email = $1`) : []),
        ...(JORNADA_DADOS ? ['planilha', 'inscricao_pitch', 'fase1'].map((t) => `DELETE FROM ${S}.${t} WHERE email = $1`) : []),
        `DELETE FROM ${S}.participante WHERE email = $1`,
      ]) await kit.lakebase.query(sql, [email]);
      res.json({ ok: true });
    }));

    app.post('/api/registro', wrap(async (req, res) => {
      if (!SETUP_OK) { res.status(409).json({ error: 'O programa ainda está sendo configurado pelos embaixadores' }); return; }
      const b = Registro.safeParse(req.body);
      if (!b.success) { res.status(400).json({ error: 'Informe nome e área e aceite aparecer no placar e na comunidade' }); return; }
      const email = userOf(req);
      await kit.lakebase.query(`INSERT INTO ${S}.participante (email, nome, area, consentimento_em) VALUES ($1, $2, $3, NOW())
        ON CONFLICT (email) DO UPDATE SET nome = EXCLUDED.nome, area = EXCLUDED.area, consentimento_em = COALESCE(${S}.participante.consentimento_em, NOW())`, [email, b.data.nome, b.data.area]);
      // "Seus dados" journey: signing up is the registration (there is no program-Genie first question).
      if (JORNADA_DADOS) await kit.lakebase.query(`UPDATE ${S}.participante SET registrado_em = COALESCE(registrado_em, NOW()) WHERE email = $1`, [email]);
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, texto) VALUES ($1, 'cadastro', $2)`, [email, `${b.data.nome} · ${b.data.area}`]);
      res.json({ ok: true });
    }));

    // Chamado pelo navegador quando o Genie termina de responder uma pergunta feita no app.
    app.post('/api/pergunta', wrap(async (req, res) => {
      const b = Pergunta.safeParse(req.body);
      if (!b.success) { res.status(400).json({ error: 'Pergunta inválida' }); return; }
      const email = userOf(req);
      const p = (await kit.lakebase.query(`SELECT registrado_em FROM ${S}.participante WHERE email = $1`, [email])).rows[0];
      if (!p) { res.status(400).json({ error: 'Faça o cadastro primeiro' }); return; }
      // The ids come from the browser: the message is read in the program Genie with the person's token before anything counts.
      // The question and the statement ids measured are the Genie's, never the ones of the request body.
      if (!b.data.conversationId) { res.status(400).json({ error: 'Pergunta inválida' }); return; }
      let msg;
      try { msg = await validarMensagem(tokenOuVazio(req), process.env.DATABRICKS_GENIE_SPACE_ID ?? '', b.data.conversationId, b.data.messageId); } catch (e) {
        if (e instanceof ErroMensagem) { res.status(e.status).json({ error: e.message }); return; }
        throw e;
      }
      const pergunta = (msg.pergunta || '(pergunta)').slice(0, 2000);
      // When mission windows overlap (ambassadors may open the next one early), the question goes to the first open
      // mission still without its question: the same rule the home screen uses ("esta pergunta conta para a Mx").
      const dia = hojeVale(req);
      const abertas = CFG.missoes.filter((x) => estado(x, dia) === 'aberta');
      const feitas = abertas.length > 1 ? new Set((await kit.lakebase.query(`SELECT missao FROM ${S}.missao_status WHERE email = $1 AND pergunta_ok`, [email])).rows.map((r) => str(r.missao))) : new Set<string>();
      const m = abertas.find((x) => !feitas.has(x.codigo)) ?? missaoAtual(dia);
      const ins = await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, missao, texto, conversation_id, message_id)
        VALUES ($1, 'pergunta', $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING id`,
        [email, m?.codigo ?? null, pergunta, b.data.conversationId, b.data.messageId]);
      const novo = ins.rows.length > 0;
      if (novo) void medirPergunta(email, b.data.messageId, msg.statementIds, pergunta);
      let registrouAgora = false;
      if (!p.registrado_em) {
        await kit.lakebase.query(`UPDATE ${S}.participante SET registrado_em = NOW() WHERE email = $1`, [email]);
        await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo) VALUES ($1, 'registro_concluido')`, [email]);
        registrouAgora = true;
      }
      if (m && novo) {
        await ensureStatus(email, m.codigo);
        await kit.lakebase.query(`UPDATE ${S}.missao_status SET pergunta_ok = TRUE WHERE email = $1 AND missao = $2`, [email, m.codigo]);
        await tentaConcluir(email, m);
      }
      res.json({ ok: true, registrouAgora, missao: m?.codigo ?? null });
    }));

    // Cost card under the answer: the browser polls until the measurement is done (a few seconds).
    app.get('/api/pergunta/:messageId/custo', wrap(async (req, res) => {
      const id = String(req.params.messageId).slice(0, 100);
      const r = (await kit.lakebase.query(`SELECT estado, tempo_ms, bytes_lidos, linhas, usd, usd_hora FROM ${S}.pergunta_custo WHERE message_id = $1 AND email = $2`,
        [id, userOf(req)])).rows[0];
      const media = await Promise.race([custoMedioMes(hoje().slice(0, 7)), new Promise<null>((ok) => setTimeout(() => ok(null), 1500))]);
      res.json({
        estado: r ? str(r.estado) : 'calculando',
        tempoMs: r?.tempo_ms == null ? null : num(r.tempo_ms), bytesLidos: r?.bytes_lidos == null ? null : num(r.bytes_lidos),
        linhas: r?.linhas == null ? null : num(r.linhas), usd: r?.usd == null ? null : num(r.usd), usdHora: r?.usd_hora == null ? null : num(r.usd_hora),
        mediaMes: media ? media.usd : null, genieSemCustoAte: '2027-01-31',
      });
    }));

    // Questions asked in the app in a month (Brasília time), with estimated cost and score.
    const MES_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
    const mesDe = (req: Request) => (typeof req.query.mes === 'string' && MES_RE.test(req.query.mes) ? req.query.mes : hoje(req).slice(0, 7));
    const NO_MES = `to_char(pc.criado_em AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM') = $1`;
    // Text from the event for rows measured before the text was stored; score always recomputed from the text with the current rules.
    const comNota = (rows: Record<string, unknown>[]): Record<string, unknown>[] => rows.map((r) => {
      const t = str(r.pergunta);
      const a = t ? avaliarPergunta(t) : null;
      return { ...r, pergunta: t, nota: a && a.aplicavel ? a.nota : null, criterios: a && a.aplicavel ? a.criterios : null };
    });
    const resumoPerguntas = (rows: Record<string, unknown>[]) => {
      const dados = rows.filter((r) => r.nota != null);
      const usd = rows.reduce((t, r) => t + (r.usd == null ? 0 : num(r.usd)), 0);
      return {
        perguntas: rows.length, sobreDados: dados.length, usd,
        medidas: rows.filter((r) => r.usd != null).length,
        notaMedia: dados.length ? dados.reduce((t, r) => t + num(r.nota), 0) / dados.length : null,
        completas: dados.filter((r) => num(r.nota) === 4).length,
      };
    };

    // "Minhas perguntas": private, each person sees only their own.
    app.get('/api/minhas-perguntas', wrap(async (req, res) => {
      const mes = mesDe(req);
      const rows = comNota((await kit.lakebase.query(`SELECT pc.message_id, COALESCE(pc.pergunta, e.texto) AS pergunta, pc.criado_em, pc.estado, pc.tempo_ms, pc.usd
        FROM ${S}.pergunta_custo pc LEFT JOIN ${S}.evento e ON e.message_id = pc.message_id
        WHERE pc.email = $2 AND ${NO_MES} ORDER BY pc.criado_em DESC LIMIT 5000`, [mes, userOf(req)])).rows);
      // The month totals use every question of the month (one person); the list shows the latest 200.
      res.json({
        mes, ...resumoPerguntas(rows), mediaMes: (await Promise.race([custoMedioMes(mes), new Promise<null>((ok) => setTimeout(() => ok(null), 1500))]))?.usd ?? null,
        lista: rows.slice(0, 200).map((r) => ({ id: str(r.message_id), pergunta: str(r.pergunta), em: r.criado_em instanceof Date ? r.criado_em.toISOString() : str(r.criado_em),
          estado: str(r.estado), tempoMs: r.tempo_ms == null ? null : num(r.tempo_ms), usd: r.usd == null ? null : num(r.usd), nota: r.nota == null ? null : num(r.nota),
          criterios: (r.criterios ?? null) as Record<string, boolean> | null })),
      });
    }));

    // Ambassadors: cost distribution, the most expensive questions (by area, no names) and the score by area.
    app.get('/api/admin/perguntas-custo', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const mes = mesDe(req);
      const rows = comNota((await kit.lakebase.query(`SELECT COALESCE(pc.pergunta, e.texto) AS pergunta, pc.criado_em, pc.tempo_ms, pc.usd, COALESCE(p.area, 'Sem área') AS area
        FROM ${S}.pergunta_custo pc LEFT JOIN ${S}.participante p ON p.email = pc.email LEFT JOIN ${S}.evento e ON e.message_id = pc.message_id
        WHERE ${NO_MES}`, [mes])).rows);
      const faixas = [
        { faixa: 'até US$ 0,001', ate: 0.001 }, { faixa: 'US$ 0,001 a 0,005', ate: 0.005 }, { faixa: 'US$ 0,005 a 0,01', ate: 0.01 },
        { faixa: 'US$ 0,01 a 0,05', ate: 0.05 }, { faixa: 'acima de US$ 0,05', ate: Infinity },
      ];
      const medidas = rows.filter((r) => r.usd != null);
      const distribuicao = faixas.map((f, i) => ({ faixa: f.faixa, perguntas: medidas.filter((r) => num(r.usd) <= f.ate && (i === 0 || num(r.usd) > faixas[i - 1].ate)).length }));
      const caras = [...medidas].sort((x, y) => num(y.usd) - num(x.usd)).slice(0, 10)
        .map((r) => ({ pergunta: str(r.pergunta), area: str(r.area), usd: num(r.usd), tempoMs: num(r.tempo_ms), nota: r.nota == null ? null : num(r.nota) }));
      const areas = [...new Set(rows.map((r) => str(r.area)))].map((a) => ({ area: a, ...resumoPerguntas(rows.filter((r) => str(r.area) === a)) }))
        .sort((x, y) => y.perguntas - x.perguntas);
      res.json({ mes, ...resumoPerguntas(rows), distribuicao, caras, areas });
    }));

    app.post('/api/missao/:codigo/quiz', wrap(async (req, res) => {
      const m = abertaOu400(req, res); if (!m) return;
      const b = Quiz.safeParse(req.body);
      if (!b.success || !m.quiz) { res.status(400).json({ error: 'Resposta inválida' }); return; }
      const email = userOf(req);
      const s = await ensureStatus(email, m.codigo);
      if (!s.pergunta_ok) { res.status(400).json({ error: 'Primeiro faça uma pergunta ao Genie nesta missão' }); return; }
      if (s.quiz_ok) { res.json({ ok: true, correta: true }); return; }
      // No attempt limit: the mission is only complete with the right answer, so a cap would lock the person out.
      const correta = [m.quiz.resposta, missaoEm(CFG_IDIOMA.en, m.codigo)?.quiz?.resposta, missaoEm(CFG_IDIOMA.es, m.codigo)?.quiz?.resposta].includes(b.data.resposta);
      await kit.lakebase.query(`UPDATE ${S}.missao_status SET quiz_resposta = $3, quiz_ok = $4, quiz_tentativas = quiz_tentativas + 1 WHERE email = $1 AND missao = $2`,
        [email, m.codigo, b.data.resposta, correta]);
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, missao, texto, detalhe) VALUES ($1, 'quiz', $2, $3, $4)`,
        [email, m.codigo, b.data.resposta, JSON.stringify({ correta })]);
      await tentaConcluir(email, m);
      res.json({ ok: true, correta });
    }));

    app.post('/api/missao/:codigo/genie-one', wrap(async (req, res) => {
      const m = abertaOu400(req, res); if (!m) return;
      const b = GenieOne.safeParse(req.body ?? {});
      if (!b.success) { res.status(400).json({ error: 'Escreva a pergunta que você fez no Genie One (pelo menos 5 caracteres)' }); return; }
      const email = userOf(req);
      await ensureStatus(email, m.codigo);
      await kit.lakebase.query(`UPDATE ${S}.missao_status SET genie_one = TRUE, genie_one_texto = $3 WHERE email = $1 AND missao = $2`,
        [email, m.codigo, b.data.texto]);
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, missao, texto) VALUES ($1, 'genie_one', $2, $3)`, [email, m.codigo, b.data.texto]);
      res.json({ ok: true });
    }));

    app.post('/api/missao/:codigo/tarefa', wrap(async (req, res) => {
      const m = abertaOu400(req, res); if (!m) return;
      if (m.codigo !== 'M2') { res.status(400).json({ error: 'A tarefa agendada vale na M2' }); return; }
      const email = userOf(req);
      await ensureStatus(email, m.codigo);
      await kit.lakebase.query(`UPDATE ${S}.missao_status SET tarefa = TRUE WHERE email = $1 AND missao = $2`, [email, m.codigo]);
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, missao) VALUES ($1, 'tarefa_agendada', $2)`, [email, m.codigo]);
      res.json({ ok: true });
    }));

    app.post('/api/missao/:codigo/ideia', wrap(async (req, res) => {
      const m = abertaOu400(req, res); if (!m) return;
      if (m.codigo !== 'M5') { res.status(400).json({ error: 'A ideia é enviada na M5' }); return; }
      const b = Ideia.safeParse(req.body);
      if (!b.success) { res.status(400).json({ error: 'Preencha título, problema, pergunta e resultado' }); return; }
      const email = userOf(req);
      await kit.lakebase.query(`INSERT INTO ${S}.ideia (email, titulo, problema, pergunta, resultado) VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (email) DO UPDATE SET titulo = EXCLUDED.titulo, problema = EXCLUDED.problema, pergunta = EXCLUDED.pergunta, resultado = EXCLUDED.resultado`,
        [email, b.data.titulo, b.data.problema, b.data.pergunta, b.data.resultado]);
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, missao, texto) VALUES ($1, 'ideia', 'M5', $2)`, [email, b.data.titulo]);
      await tentaConcluir(email, m);
      res.json({ ok: true });
    }));


    // Conteúdo do programa para as páginas Sobre e FAQ (mesmo texto que o Genie do programa conhece).
    app.get('/api/sobre', wrap(async (req, res) => {
      const marca = await marcaDe(kit);
      const ct = cfgDe(req);
      res.json({ meta: CFG.meta, empresa: CFG.empresa, empresaCurta: CFG.empresa_curta, embaixadores: nomesEmbaixadores(), objetivo: ct.sobre.objetivo,
        premios: ct.sobre.premios, canalTeams: marca.canalTeams, programa: ct.programa, regras: ct.regras,
        regulamento: ct.regulamento, faq: ct.faq, regulamentoReferencia: idiomaDe(req) !== 'pt' });
    }));

    // Badges da pessoa, derivados dos dados que já existem (sem tabela própria).
    app.get('/api/conquistas', wrap(async (req, res) => {
      const email = userOf(req);
      const [p, ms, id, hd, dqp, vv] = await Promise.all([
        kit.lakebase.query(`SELECT registrado_em FROM ${S}.participante WHERE email = $1`, [email]),
        kit.lakebase.query(`SELECT missao, quiz_ok, concluida_em FROM ${S}.missao_status WHERE email = $1`, [email]),
        kit.lakebase.query(`SELECT criado_em FROM ${S}.ideia WHERE email = $1`, [email]),
        rankingPitch(kit),
        kit.lakebase.query(`SELECT MIN(destaque_em) AS primeiro FROM ${S}.publicacao WHERE email = $1 AND status = 'aprovada' AND destaque_em IS NOT NULL`, [email]),
        kit.lakebase.query(`SELECT criado_em FROM ${S}.video_visto WHERE email = $1 ORDER BY criado_em`, [email]),
      ]);
      // Same rule as the chat, recomputed from the text: program questions do not count.
      const completas = (await kit.lakebase.query(`SELECT COALESCE(pc.pergunta, e.texto) AS pergunta, pc.criado_em FROM ${S}.pergunta_custo pc
        LEFT JOIN ${S}.evento e ON e.message_id = pc.message_id WHERE pc.email = $1 ORDER BY pc.criado_em`, [email])).rows
        .filter((r) => { const a = avaliarPergunta(str(r.pergunta)); return a.aplicavel && a.nota === 4; });
      const vistos = vv.rows.length;
      const destaque = dqp.rows[0]?.primeiro;
      const quando = (v: unknown) => (v instanceof Date ? v.toISOString() : typeof v === 'string' ? v : null);
      const conc = new Map(ms.rows.filter((r) => r.concluida_em).map((r) => [str(r.missao), quando(r.concluida_em)]));
      const ultima = (cods: string[]) => (cods.every((c) => conc.has(c)) ? cods.map((c) => conc.get(c) ?? '').sort().reverse()[0] ?? null : null);
      const quizzes = ms.rows.filter((r) => r.quiz_ok).length;
      const posI = hd.findIndex((x) => x.email === email);
      const meuPitch = posI >= 0 ? hd[posI] : null;
      const pos = posI + 1;
      const todas = CFG.missoes.map((m) => m.codigo);
      const lista = [
        { id: 'primeira', missoes: todas, titulo: 'Primeira pergunta', criterio: 'Concluir o registro com uma pergunta respondida pelo Genie', icone: 'message', cor: 'brand',
          ganho: Boolean(p.rows[0]?.registrado_em), quando: quando(p.rows[0]?.registrado_em) },
        { id: 'quiz', missoes: CFG.missoes.filter((m) => m.quiz).map((m) => m.codigo), titulo: 'Quiz certeiro', criterio: 'Acertar 3 quizzes de missão', icone: 'target', cor: 'ok',
          ganho: quizzes >= 3, quando: null, progresso: { atual: Math.min(quizzes, 3), meta: 3 } },
        { id: 'bolso', missoes: ['M2'], titulo: 'Genie no bolso', criterio: 'Concluir a M2 com a tarefa agendada no celular', icone: 'phone', cor: 'brand',
          ganho: conc.has('M2'), quando: conc.get('M2') ?? null },
        { id: 'dezembro', missoes: DEZ, titulo: 'Sequência de dezembro', criterio: 'Concluir a M1 e a M2', icone: 'flame', cor: 'lava',
          ganho: ultima(DEZ) !== null, quando: ultima(DEZ), progresso: { atual: DEZ.filter((c) => conc.has(c)).length, meta: DEZ.length } },
        { id: 'recesso', missoes: ['M3'], titulo: 'Firme no recesso', criterio: 'Concluir a M3, entre 22/12 e 02/01', icone: 'snow', cor: 'brand',
          ganho: conc.has('M3'), quando: conc.get('M3') ?? null },
        { id: 'janeiro', missoes: JAN, titulo: 'Sequência de janeiro', criterio: 'Concluir a M4, a M5 e a M6', icone: 'flame', cor: 'lava',
          ganho: ultima(JAN) !== null, quando: ultima(JAN), progresso: { atual: JAN.filter((c) => conc.has(c)).length, meta: JAN.length } },
        { id: 'ideia', missoes: ['M5'], titulo: 'Ideia no ar', criterio: 'Enviar uma ideia para o Genie Ideia (M5)', icone: 'bulb', cor: 'warn',
          ganho: id.rows.length > 0, quando: quando(id.rows[0]?.criado_em) },
        { id: 'destaque', missoes: [], titulo: 'Destaque da semana', criterio: 'Ter uma publicação escolhida pelos embaixadores na Comunidade', icone: 'star', cor: 'warn',
          ganho: Boolean(destaque), quando: destaque ? dia(destaque) : null },
        { id: 'aprendiz', missoes: [], titulo: 'Aprendiz Genie', criterio: `Marcar ${META_APRENDIZ} vídeos da área Aprenda como assistidos`, icone: 'play', cor: 'brand',
          ganho: vistos >= META_APRENDIZ, quando: vistos >= META_APRENDIZ ? quando(vv.rows[META_APRENDIZ - 1]?.criado_em) : null,
          progresso: { atual: Math.min(vistos, META_APRENDIZ), meta: META_APRENDIZ } },
        { id: 'hackday', missoes: ['M7'], titulo: 'Apresentação entregue', criterio: 'Fazer uma apresentação avaliada do Genie Ideia, no app', icone: 'mic', cor: 'lava',
          ganho: Boolean(meuPitch), quando: meuPitch ? meuPitch.alcancadoEm : null },
        { id: 'nota80', missoes: ['M7'], titulo: 'Ideia com nota 80+', criterio: 'Tirar 80 ou mais em uma ideia avaliada', icone: 'star', cor: 'ok',
          ganho: (meuPitch?.nota ?? 0) >= 80, quando: null, detalhe: meuPitch ? `maior nota ${meuPitch.nota}` : null },
        { id: 'top10', missoes: ['M7'], titulo: 'Top 10 do Genie Ideia', criterio: 'Ficar entre as 10 maiores notas das ideias quando o Genie Ideia fechar', icone: 'trophy', cor: 'warn',
          ganho: pos >= 1 && pos <= 10 && hojeVale(req) > fechaPitch(), quando: null,
          detalhe: pos >= 1 && pos <= 10 ? `${pos}º lugar${hojeVale(req) > fechaPitch() ? '' : ' (provisório)'}` : null },
        { id: 'valor', missoes: [], titulo: 'Pergunta de valor', criterio: `Fazer ${META_VALOR} perguntas completas aos dados (período, métrica, recorte e foco)`, icone: 'target', cor: 'ok',
          ganho: completas.length >= META_VALOR, quando: completas.length >= META_VALOR ? quando(completas[META_VALOR - 1]?.criado_em) : null,
          progresso: { atual: Math.min(completas.length, META_VALOR), meta: META_VALOR } },
        { id: 'completa', missoes: todas, titulo: 'Jornada completa', criterio: 'Concluir as 7 missões do programa', icone: 'medal', cor: 'ok',
          ganho: ultima(todas) !== null, quando: ultima(todas), progresso: { atual: todas.filter((c) => conc.has(c)).length, meta: todas.length } },
      ];
      res.json({ empresaCurta: CFG.empresa_curta, conquistas: lista.map((b) => traduzirBadge(b, idiomaDe(req))) });
    }));

    app.get('/api/placar', wrap(async (req, res) => {
      const email = userOf(req);
      const linhas = (await calcularC(hojeVale(req))).filter((l) => l.registrado).sort(porPontos);
      const areas = new Map<string, { pessoas: number; pontos: number }>();
      for (const l of linhas) {
        const a = areas.get(l.area) ?? { pessoas: 0, pontos: 0 };
        a.pessoas += 1; a.pontos += l.pontos; areas.set(l.area, a);
      }
      res.json({
        pessoas: linhas.slice(0, 30).map((l, i) => ({ posicao: i + 1, nome: l.nome, area: l.area, pontos: l.pontos, alcancadoEm: l.alcancadoEm, eu: l.email === email })),
        eu: (() => { const i = linhas.findIndex((l) => l.email === email); return i < 0 ? null : { posicao: i + 1, pontos: linhas[i].pontos, alcancadoEm: linhas[i].alcancadoEm, acima: i > 0 ? linhas[i - 1].pontos : null }; })(),
        areas: [...areas.entries()].map(([area, v]) => ({ area, pessoas: v.pessoas, pontos: v.pontos, media: Math.round(v.pontos / v.pessoas) }))
          .sort((a, b) => b.pontos - a.pontos),
        total: linhas.length,
      });
    }));

    app.get('/api/calendario.ics', (req, res) => {
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${JORNADA_DADOS ? 'desafio-genie-datas' : 'missoes-genie'}.ics"`);
      const q = typeof req.query.lang === 'string' ? req.query.lang : '';
      const l = q === 'en' || q === 'es' ? q : idiomaDe(req);
      res.send(JORNADA_DADOS ? icsJornada(appUrl(req), l) : ics(appUrl(req), l));
    });

    // ---------- embaixadores ----------
    const guard = (req: Request, res: Response) => {
      if (!isEmbaixador(userOf(req))) { res.status(403).json({ error: 'Área dos embaixadores' }); return false; }
      return true;
    };

    // Pitch window: from the opening of the practice mission (M6) to the close of the pitch mission (M7).
    const janelaPitch = () => {
      // "Seus dados" journey: the pitch is phase 2.
      if (JORNADA_DADOS) return { abre: DATAS.fase2Inicio, fecha: DATAS.fase2Fim };
      const m6 = CFG.missoes.find((m) => m.codigo === 'M6'); const m7 = CFG.missoes.find((m) => m.codigo === 'M7');
      return { abre: m6?.abre ?? '2027-01-19', fecha: m7?.fecha ?? '2027-01-28' };
    };
    // Genie usage of the company (system tables), for the ambassadors to see who counts and who to invite.
    rotasUsoGenie(app, {
      guard, wrap, limites: LIMITE, minimo: 200, meta: CFG.meta, hoje: (req) => hoje(req),
      demo: process.env.GENIE_USO_DEMO === '1' && Object.keys(CFG.uso_demo).length ? { empresa: CFG.empresa, areas: CFG.areas, base: CFG.uso_demo } : null,
      participantes: async () => (await kit.lakebase.query(`SELECT email, nome, area, registrado_em IS NOT NULL AS registrado FROM ${S}.participante`)).rows
        .map((r) => ({ email: str(r.email), nome: str(r.nome), area: str(r.area), registrado: Boolean(r.registrado) })),
    });
    // Experiment "Pergunte aos seus dados" (Genie One MCP): only in installs with CHAT_DADOS=1.
    if (JORNADA_DADOS && CHAT_DADOS) rotasPlanilha(app, { q: kit.lakebase.query.bind(kit.lakebase), S, userOf });
    // "Seus dados" journey: the only ranking is the pitch one (best evaluated score per person).
    if (JORNADA_DADOS) app.get('/api/jornada/ranking', wrap(async (req, res) => {
      const email = userOf(req);
      const [rk, pa] = await Promise.all([rankingPitch(kit), kit.lakebase.query(`SELECT email, nome, area FROM ${S}.participante`)]);
      const pessoa = new Map(pa.rows.map((r) => [str(r.email), { nome: str(r.nome), area: str(r.area) }]));
      const lista = rk.map((r, i) => ({ posicao: i + 1, nome: pessoa.get(r.email)?.nome ?? '', area: pessoa.get(r.email)?.area ?? '', nota: r.nota, alcancadoEm: r.alcancadoEm, eu: r.email === email }));
      res.json({ pessoas: lista.slice(0, 250), eu: lista.find((x) => x.eu) ?? null, total: lista.length, premiados: 0, camisetas: 200, abre: DATAS.fase2Inicio, fecha: DATAS.fase2Fim, encerrado: hoje(req) > DATAS.fase2Fim });
    }));
    if (JORNADA_DADOS && CHAT_DADOS) rotasConectores(app, { userOf });
    if (CHAT_DADOS) rotasSugestoes(app);
    if (JORNADA_DADOS && CHAT_DADOS) rotasAgente(app, { q: kit.lakebase.query.bind(kit.lakebase), S, userOf });
    if (JORNADA_DADOS && CHAT_DADOS) rotasJornada(app, { q: kit.lakebase.query.bind(kit.lakebase), S, userOf, hoje: (req) => hoje(req), isEmbaixador, wrap, idiomaDe });
    if (CHAT_DADOS) rotasDados(app, { q: kit.lakebase.query.bind(kit.lakebase), S, userOf, idiomaDe, isEmbaixador });
    rotasPitch(app, {
      kit, S, userOf, hoje: (req) => hojeVale(req), hojeVer: (req) => hoje(req), janela: janelaPitch, isEmbaixador, guard, wrap, ranking: () => rankingPitch(kit),
      exemplo: (req) => cfgDe(req).exemplo_pitch,
      aoConcluir: async (email, _modo, _duracao, req) => {
        for (const c of ['M6', 'M7']) {
          const m = CFG.missoes.find((x) => x.codigo === c);
          if (m && estado(m, hojeVale(req)) === 'aberta') await tentaConcluir(email, m);
        }
      },
    });
    app.get('/api/admin/participantes', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const linhas = await calcularC(hojeVale(req));
      const ultimo = await kit.lakebase.query(`SELECT email, MAX(criado_em) AS ultimo, COUNT(*) FILTER (WHERE tipo = 'pergunta') AS perguntas FROM ${S}.evento GROUP BY email`);
      const u = new Map(ultimo.rows.map((r) => [str(r.email), r]));
      res.json([...linhas].sort(porPontos).map((l) => ({
        email: l.email, nome: l.nome, area: l.area, registrado: l.registrado, pontos: l.pontos, alcancadoEm: l.alcancadoEm,
        perguntas: num(u.get(l.email)?.perguntas), ultimoAcesso: u.get(l.email)?.ultimo ?? null,
        missoes: Object.fromEntries(CFG.missoes.map((m) => [m.codigo, Boolean(l.missoes[m.codigo]?.concluida_em)])),
        genieOne: Object.fromEntries(CFG.missoes.map((m) => [m.codigo, Boolean(l.missoes[m.codigo]?.genie_one)])),
      })));
    }));
    // ---------- calendar of the missions (ambassadors) ----------
    const visaoAgenda = (req: Request) => {
      const d = hoje(req);
      return {
        hoje: d, limites: LIMITE, appUrl: appUrl(req),
        missoes: CFG.missoes.map((m) => {
          const a = AGENDA.get(m.codigo);
          return { codigo: m.codigo, titulo: m.titulo, janela: m.janela, abre: m.abre, fecha: m.fecha, pacote: PACOTE.get(m.codigo)!,
            modo: modoDe(m), estado: estado(m, d), aguardando: aguardando(m, d), abertaEm: a?.abertaEm ?? null, abertaPor: a?.abertaPor ?? null,
            atualizadoPor: a?.atualizadoPor ?? null, atualizadoEm: a?.atualizadoEm ?? null };
        }),
      };
    };
    const gravarAgenda = async (codigo: string, abre: string, fecha: string, modo: string, quem: string, abrir: 'sim' | 'nao' | 'manter') => {
      await kit.lakebase.query(`INSERT INTO ${S}.missao_agenda (missao, abre, fecha, modo, aberta_em, aberta_por, atualizado_por)
        VALUES ($1, $2::date, $3::date, $4, CASE WHEN $5 = 'sim' THEN NOW() END, CASE WHEN $5 = 'sim' THEN $6 END, $6)
        ON CONFLICT (missao) DO UPDATE SET abre = EXCLUDED.abre, fecha = EXCLUDED.fecha, modo = EXCLUDED.modo,
          aberta_em = CASE WHEN $5 = 'sim' THEN NOW() WHEN $5 = 'nao' THEN NULL ELSE ${S}.missao_agenda.aberta_em END,
          aberta_por = CASE WHEN $5 = 'sim' THEN $6 WHEN $5 = 'nao' THEN NULL ELSE ${S}.missao_agenda.aberta_por END,
          atualizado_por = $6, atualizado_em = NOW(), versao = ${S}.missao_agenda.versao + 1`, [codigo, abre, fecha, modo, abrir, quem]);
    };
    const DIA = /^\d{4}-\d{2}-\d{2}$/;
    const AgendaBody = z.object({ missoes: z.array(z.object({ codigo: z.string(), abre: z.string().regex(DIA), fecha: z.string().regex(DIA), modo: z.enum(['auto', 'manual']) })).min(1) });
    app.get('/api/admin/agenda', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      await carregarAgenda(kit);
      res.json(visaoAgenda(req));
    }));
    app.post('/api/admin/agenda', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const b = AgendaBody.safeParse(req.body);
      if (!b.success) { res.status(400).json({ error: 'Datas inválidas: use AAAA-MM-DD' }); return; }
      await carregarAgenda(kit);
      const d = hoje(); // writes use the real date, never the simulated ?hoje=
      const novo = new Map(CFG.missoes.map((m) => [m.codigo, { abre: m.abre, fecha: m.fecha, modo: modoDe(m) as string }]));
      const mudou: string[] = [];
      for (const x of b.data.missoes) {
        const m = CFG.missoes.find((y) => y.codigo === x.codigo);
        if (!m) { res.status(400).json({ error: `Missão ${x.codigo} não existe` }); return; }
        if (x.abre === m.abre && x.fecha === m.fecha && x.modo === modoDe(m)) continue;
        if (estado(m, d) === 'encerrada') { res.status(400).json({ error: `${m.codigo} já encerrou e não pode mudar` }); return; }
        if (x.abre > x.fecha) { res.status(400).json({ error: `${m.codigo}: a abertura precisa ser antes do fechamento` }); return; }
        if (x.fecha < d) { res.status(400).json({ error: `${m.codigo}: o fechamento não pode ficar no passado` }); return; }
        if (estado(m, d) === 'aberta' && x.abre !== m.abre && x.abre > d) { res.status(400).json({ error: `${m.codigo} já está aberta: não dá para adiar a abertura` }); return; }
        novo.set(m.codigo, { abre: x.abre, fecha: x.fecha, modo: x.modo }); mudou.push(m.codigo);
      }
      // The missions keep their order (M6 and M7 may share the same window).
      const ordem = CFG.missoes.map((m) => ({ c: m.codigo, ...novo.get(m.codigo)! }));
      for (let i = 1; i < ordem.length; i++) {
        if (ordem[i].abre < ordem[i - 1].abre) { res.status(400).json({ error: `${ordem[i].c} não pode abrir antes de ${ordem[i - 1].c}` }); return; }
      }
      const quem = userOf(req);
      for (const c of mudou) { const n = novo.get(c)!; await gravarAgenda(c, n.abre, n.fecha, n.modo, quem, 'manter'); }
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, texto, detalhe) VALUES ($1, 'agenda', $2, $3)`, [quem, mudou.join(', '), JSON.stringify(Object.fromEntries(mudou.map((c) => [c, novo.get(c)])))]);
      await carregarAgenda(kit);
      const uc = await sincronizarUC(mudou).catch((e: Error) => `falhou: ${e.message}`.slice(0, 300));
      res.json({ ok: true, mudou, uc, ...visaoAgenda(req) });
    }));
    app.post('/api/admin/agenda/:codigo/abrir', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      await carregarAgenda(kit);
      const m = CFG.missoes.find((x) => x.codigo === req.params.codigo);
      if (!m) { res.status(404).json({ error: 'Missão não encontrada' }); return; }
      const d = hoje(); // writes use the real date, never the simulated ?hoje=
      if (estado(m, d) !== 'bloqueada') { res.status(400).json({ error: `${m.codigo} já está ${estado(m, d)}` }); return; }
      // Opening early moves the opening to today; the closing stays (or moves to today if it was earlier).
      const abre = m.abre > d ? d : m.abre;
      const fecha = m.fecha < abre ? abre : m.fecha;
      const i = CFG.missoes.indexOf(m);
      const anterior = i > 0 ? CFG.missoes[i - 1] : null;
      if (anterior && abre < anterior.abre && anterior.codigo !== 'M6') { res.status(400).json({ error: `${m.codigo} não pode abrir antes de ${anterior.codigo} (${anterior.abre.split('-').reverse().slice(0, 2).join('/')})` }); return; }
      await gravarAgenda(m.codigo, abre, fecha, modoDe(m), userOf(req), 'sim');
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, missao, texto) VALUES ($1, 'agenda', $2, 'aberta agora')`, [userOf(req), m.codigo]);
      await carregarAgenda(kit);
      const uc = abre !== PACOTE.get(m.codigo)!.abre || fecha !== PACOTE.get(m.codigo)!.fecha ? await sincronizarUC([m.codigo]).catch((e: Error) => `falhou: ${e.message}`) : 'ok';
      const ate = m.fecha.split('-').reverse().slice(0, 2).join('/');
      const url = appUrl(req);
      res.json({ ok: true, uc, mensagem: `Nova missão no app Desafio +IA: ${m.codigo} · ${m.titulo}. ${m.tema}. Vale até ${ate}.${url ? ` Entre em ${url}` : ''}`, ...visaoAgenda(req) });
    }));
    app.post('/api/admin/agenda/:codigo/encerrar', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      await carregarAgenda(kit);
      const m = CFG.missoes.find((x) => x.codigo === req.params.codigo);
      if (!m) { res.status(404).json({ error: 'Missão não encontrada' }); return; }
      const d = hoje(); // writes use the real date, never the simulated ?hoje=
      if (estado(m, d) !== 'aberta') { res.status(400).json({ error: `${m.codigo} não está aberta` }); return; }
      const ontem = new Date(Date.parse(d + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10);
      if (ontem < m.abre) { res.status(400).json({ error: `${m.codigo} abriu hoje: para cancelar, mude as datas` }); return; }
      await gravarAgenda(m.codigo, m.abre, ontem, modoDe(m), userOf(req), 'manter');
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, missao, texto) VALUES ($1, 'agenda', $2, 'encerrada agora')`, [userOf(req), m.codigo]);
      await carregarAgenda(kit);
      const uc = await sincronizarUC([m.codigo]).catch((e: Error) => `falhou: ${e.message}`);
      res.json({ ok: true, uc, ...visaoAgenda(req) });
    }));
    app.post('/api/admin/agenda/restaurar', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      await carregarAgenda(kit);
      const d = hoje(); // writes use the real date, never the simulated ?hoje=
      // Only missions that have not closed go back to the package dates.
      const voltar = CFG.missoes.filter((m) => AGENDA.has(m.codigo) && estado(m, d) !== 'encerrada' && PACOTE.get(m.codigo)!.fecha >= d).map((m) => m.codigo);
      if (voltar.length) await kit.lakebase.query(`DELETE FROM ${S}.missao_agenda WHERE missao = ANY($1)`, [voltar]);
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, texto) VALUES ($1, 'agenda', $2)`, [userOf(req), `restaurado: ${voltar.join(', ')}`]);
      await carregarAgenda(kit);
      const uc = await sincronizarUC(voltar).catch((e: Error) => `falhou: ${e.message}`);
      res.json({ ok: true, mudou: voltar, uc, ...visaoAgenda(req) });
    }));
    app.get('/api/admin/pendentes.csv', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const c = typeof req.query.missao === 'string' ? req.query.missao : '';
      const linhas = await calcularC(hojeVale(req));
      const rows: (string | number)[][] = [['nome', 'email', 'area', 'pontos']];
      for (const l of linhas) if (!l.missoes[c]?.concluida_em) rows.push([l.nome, l.email, l.area, l.pontos]);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="pendentes-${c || 'todas'}.csv"`);
      res.send('﻿' + csv(rows));
    }));
    app.get('/api/admin/ideias', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const { rows } = await kit.lakebase.query(`SELECT i.*, p.nome, p.area FROM ${S}.ideia i JOIN ${S}.participante p USING (email) ORDER BY i.criado_em`);
      res.json(rows);
    }));
    app.get('/api/admin/perguntas', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const { rows } = await kit.lakebase.query(`SELECT e.criado_em, e.email, p.nome, p.area, e.missao, e.texto FROM ${S}.evento e
        LEFT JOIN ${S}.participante p USING (email) WHERE e.tipo = 'pergunta' ORDER BY e.criado_em DESC LIMIT 500`);
      res.json(rows);
    }));
    // ---------- comunidade ----------
    const PUB_COLS = `p.id, p.email, p.tipo, p.titulo, p.texto, p.pergunta, p.status, p.motivo, p.destaque_em, p.criado_em,
      pa.nome, pa.area, (SELECT COUNT(*) FROM ${S}.reacao r WHERE r.publicacao_id = p.id) AS uteis`;
    const pubView = (r: Record<string, unknown>, eu: string, reagi: Set<string>) => ({
      id: str(r.id), tipo: str(r.tipo), titulo: str(r.titulo), texto: str(r.texto), pergunta: r.pergunta ? str(r.pergunta) : null,
      status: str(r.status), motivo: r.motivo ? str(r.motivo) : null, destaque: r.destaque_em ? dia(r.destaque_em) : null,
      criadoEm: str(r.criado_em), nome: r.nome ? str(r.nome) : 'Participante', area: r.area ? str(r.area) : '',
      uteis: num(r.uteis), meu: str(r.email) === eu, reagi: reagi.has(str(r.id)),
    });

    app.get('/api/comunidade', wrap(async (req, res) => {
      const email = userOf(req);
      const [pub, minhas, reac, hd, linhas] = await Promise.all([
        kit.lakebase.query(`SELECT ${PUB_COLS} FROM ${S}.publicacao p LEFT JOIN ${S}.participante pa USING (email)
          WHERE p.status = 'aprovada' ORDER BY p.destaque_em DESC NULLS LAST, p.criado_em DESC LIMIT 200`),
        kit.lakebase.query(`SELECT ${PUB_COLS} FROM ${S}.publicacao p LEFT JOIN ${S}.participante pa USING (email)
          WHERE p.email = $1 ORDER BY p.criado_em DESC LIMIT 50`, [email]),
        kit.lakebase.query(`SELECT publicacao_id FROM ${S}.reacao WHERE email = $1`, [email]),
        rankingPitch(kit),
        calcularC(hojeVale(req)), // also carries every participant's name and area
      ]);
      const nomes = new Map(linhas.map((l) => [l.email, l]));
      const reagi = new Set(reac.rows.map((r) => str(r.publicacao_id)));
      const lideres = linhas.filter((l) => l.registrado).sort(porPontos).slice(0, 3)
        .map((l, i) => ({ posicao: i + 1, nome: l.nome, area: l.area, pontos: l.pontos, alcancadoEm: l.alcancadoEm }));
      res.json({
        publicacoes: pub.rows.map((r) => pubView(r, email, reagi)),
        minhas: minhas.rows.map((r) => pubView(r, email, reagi)),
        hall: { lideres, hackdayProvisorio: hojeVale(req) <= fechaPitch(),
          hackday: hd.slice(0, 10).map((r, i) => ({ posicao: i + 1, nome: str(nomes.get(r.email)?.nome ?? r.email), area: str(nomes.get(r.email)?.area ?? ''), nota: r.nota, alcancadoEm: r.alcancadoEm })) },
        pontosDestaque: PONTOS.destaque,
      });
    }));

    app.post('/api/comunidade', wrap(async (req, res) => {
      const email = userOf(req);
      const reg = await kit.lakebase.query(`SELECT 1 FROM ${S}.participante WHERE email = $1 AND registrado_em IS NOT NULL`, [email]);
      if (!reg.rows.length) { res.status(403).json({ error: 'Conclua o registro com uma pergunta ao Genie antes de publicar' }); return; }
      const b = Publicacao.safeParse(req.body);
      if (!b.success) { res.status(400).json({ error: 'Título de 3 a 120 caracteres, texto de 10 a 600 e a pergunta ao Genie (5 a 300), sem HTML' }); return; }
      const pend = await kit.lakebase.query(`SELECT COUNT(*) AS n FROM ${S}.publicacao WHERE email = $1 AND status = 'pendente'`, [email]);
      if (num(pend.rows[0]?.n) >= 3) { res.status(429).json({ error: 'Você já tem 3 publicações aguardando aprovação. Espere os embaixadores avaliarem.' }); return; }
      await kit.lakebase.query(`INSERT INTO ${S}.publicacao (email, tipo, titulo, texto, pergunta) VALUES ($1, $2, $3, $4, $5)`,
        [email, b.data.tipo, b.data.titulo, b.data.texto, b.data.pergunta]);
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, texto) VALUES ($1, 'publicacao', $2)`, [email, b.data.titulo]);
      res.json({ ok: true });
    }));

    // "Útil": POST marca, DELETE desmarca; repetir não duplica. Não vale na própria publicação nem em pendente.
    const reagir = (marcar: boolean) => wrap(async (req, res) => {
      const email = userOf(req);
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) { res.status(400).json({ error: 'Publicação inválida' }); return; }
      const pub = await kit.lakebase.query(`SELECT email FROM ${S}.publicacao WHERE id = $1 AND status = 'aprovada'`, [id]);
      if (!pub.rows.length) { res.status(404).json({ error: 'Publicação não encontrada' }); return; }
      if (str(pub.rows[0]?.email) === email) { res.status(400).json({ error: 'Não vale marcar a própria publicação' }); return; }
      if (marcar) await kit.lakebase.query(`INSERT INTO ${S}.reacao (publicacao_id, email) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, email]);
      else await kit.lakebase.query(`DELETE FROM ${S}.reacao WHERE publicacao_id = $1 AND email = $2`, [id, email]);
      res.json({ ok: true });
    });
    app.post('/api/comunidade/:id/reacao', reagir(true));
    app.delete('/api/comunidade/:id/reacao', reagir(false));

    app.get('/api/admin/moderacao', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const { rows } = await kit.lakebase.query(`SELECT ${PUB_COLS}, p.moderado_por FROM ${S}.publicacao p LEFT JOIN ${S}.participante pa USING (email)
        ORDER BY (p.status = 'pendente') DESC, p.criado_em DESC LIMIT 300`);
      res.json(rows.map((r) => ({ ...pubView(r, '', new Set()), email: str(r.email), moderadoPor: r.moderado_por ? str(r.moderado_por) : null })));
    }));

    app.post('/api/admin/moderacao/:id', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const id = Number(req.params.id);
      const b = Moderacao.safeParse(req.body);
      if (!Number.isInteger(id) || !b.success) { res.status(400).json({ error: 'Pedido inválido' }); return; }
      const quem = userOf(req);
      if (b.data.acao === 'destaque') {
        // Highlight is worth points: an ambassador cannot give it to their own post.
        const dono = await kit.lakebase.query(`SELECT email FROM ${S}.publicacao WHERE id = $1`, [id]);
        if (str(dono.rows[0]?.email) === quem) { res.status(400).json({ error: 'O destaque da sua própria publicação tem de ser dado por outro embaixador' }); return; }
      }
      const sql = {
        aprovar: `UPDATE ${S}.publicacao SET status = 'aprovada', motivo = NULL, moderado_por = $2, moderado_em = NOW() WHERE id = $1`,
        recusar: `UPDATE ${S}.publicacao SET status = 'recusada', destaque_em = NULL, motivo = $3, moderado_por = $2, moderado_em = NOW() WHERE id = $1`,
        destaque: `UPDATE ${S}.publicacao SET destaque_em = $3::date, moderado_por = $2, moderado_em = NOW() WHERE id = $1 AND status = 'aprovada'`,
        tirar_destaque: `UPDATE ${S}.publicacao SET destaque_em = NULL, moderado_por = $2, moderado_em = NOW() WHERE id = $1`,
      }[b.data.acao];
      const params = b.data.acao === 'recusar' ? [id, quem, b.data.motivo || null] : b.data.acao === 'destaque' ? [id, quem, hojeVale(req)] : [id, quem];
      const r = await kit.lakebase.query(sql + ' RETURNING id', params);
      if (!r.rows.length) { res.status(400).json({ error: b.data.acao === 'destaque' ? 'Só publicações aprovadas podem ser destaque' : 'Publicação não encontrada' }); return; }
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, detalhe) VALUES ($1, 'moderacao', $2)`, [quem, JSON.stringify({ id, acao: b.data.acao })]);
      res.json({ ok: true });
    }));

    app.get('/api/admin/marca', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      res.json({ ...(await marcaDe(kit)), canalPadrao: CFG.sobre.canal_teams });
    }));

    // Only the fields sent are changed; null removes the logo or the colour (back to the default).
    app.post('/api/admin/marca', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const b = Marca.safeParse(req.body);
      if (!b.success) { res.status(400).json({ error: 'Dados inválidos: cor em #RRGGBB, recado até 400 caracteres, sem HTML' }); return; }
      const d = b.data;
      if (d.logo) { const e = logoValido(d.logo); if (e) { res.status(400).json({ error: e }); return; } }
      if (d.cor && contrasteBranco(d.cor) < 4.5) {
        res.status(400).json({ error: `Cor clara demais: contraste ${contrasteBranco(d.cor).toFixed(1)}:1 com o branco; o mínimo é 4,5:1 para os textos pequenos ficarem legíveis` }); return;
      }
      const set = async (chave: string, valor: string | null | undefined) => {
        if (valor === undefined) return;
        if (valor === null || valor === '') await kit.lakebase.query(`DELETE FROM ${S}.config WHERE chave = $1`, [chave]);
        else await kit.lakebase.query(`INSERT INTO ${S}.config (chave, valor) VALUES ($1, $2) ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`, [chave, valor]);
      };
      await set('logo', d.logo); await set('cor_destaque', d.cor?.toUpperCase() ?? d.cor); await set('boas_vindas', d.boasVindas); await set('canal_teams', d.canalTeams);
      const simNao = (v: boolean | undefined) => (v === undefined ? undefined : v ? 'sim' : 'nao');
      await set('custo_visivel', simNao(d.custoVisivel)); await set('moeda', d.moeda); await set('cambio', d.cambio === undefined ? undefined : String(d.cambio));
      await set('dicas_pergunta', simNao(d.dicasPergunta));
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, detalhe) VALUES ($1, 'personalizacao', $2)`,
        [userOf(req), JSON.stringify({ logo: d.logo === undefined ? undefined : Boolean(d.logo), cor: d.cor, boasVindas: d.boasVindas !== undefined, canalTeams: d.canalTeams })]);
      res.json({ ok: true });
    }));

    // ---------- equipe de embaixadores ----------
    app.get('/api/admin/embaixadores', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const { rows } = await kit.lakebase.query(`SELECT e.email, e.nome, e.adicionado_por, e.criado_em, (p.email IS NOT NULL) AS participa
        FROM ${S}.embaixador e LEFT JOIN ${S}.participante p USING (email) ORDER BY e.criado_em`);
      res.json({
        fixos: EMBAIXADORES,
        doApp: rows.map((r) => ({ email: str(r.email), nome: str(r.nome), adicionadoPor: str(r.adicionado_por), criadoEm: str(r.criado_em), participa: Boolean(r.participa) })),
        eu: userOf(req),
      });
    }));

    app.post('/api/admin/embaixadores', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const b = z.object({ email: z.string().trim().toLowerCase().email().max(200), nome: z.string().trim().min(2).max(120).refine(SEM_HTML) }).safeParse(req.body);
      if (!b.success) { res.status(400).json({ error: 'Informe um e-mail válido e o nome (2 a 120 caracteres)' }); return; }
      if (EMBAIXADORES.includes(b.data.email)) { res.status(400).json({ error: 'Esse e-mail já é embaixador fixo da instalação' }); return; }
      await kit.lakebase.query(`INSERT INTO ${S}.embaixador (email, nome, adicionado_por) VALUES ($1, $2, $3)
        ON CONFLICT (email) DO UPDATE SET nome = EXCLUDED.nome`, [b.data.email, b.data.nome, userOf(req)]);
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, texto) VALUES ($1, 'embaixador_adicionado', $2)`, [userOf(req), b.data.email]);
      await carregarEmbaixadores(kit);
      res.json({ ok: true });
    }));

    app.delete('/api/admin/embaixadores/:email', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const alvo = String(req.params.email).toLowerCase();
      if (alvo === userOf(req)) { res.status(400).json({ error: 'Você não pode remover a si mesmo: peça a outro embaixador' }); return; }
      if (EMBAIXADORES.includes(alvo)) { res.status(400).json({ error: 'Embaixador fixo da instalação: só sai mudando o arquivo de instalação' }); return; }
      const r = await kit.lakebase.query(`DELETE FROM ${S}.embaixador WHERE email = $1 RETURNING email`, [alvo]);
      if (!r.rows.length) { res.status(404).json({ error: 'Embaixador não encontrado' }); return; }
      await kit.lakebase.query(`INSERT INTO ${S}.evento (email, tipo, texto) VALUES ($1, 'embaixador_removido', $2)`, [userOf(req), alvo]);
      await carregarEmbaixadores(kit);
      res.json({ ok: true });
    }));

    // ---------- área Aprenda ----------
    const videosVisiveis = async () => {
      const [ocultos, extras, ordemCfg] = await Promise.all([
        kit.lakebase.query(`SELECT valor FROM ${S}.config WHERE chave = 'videos_ocultos'`),
        kit.lakebase.query(`SELECT id_youtube, titulo, resumo, nivel FROM ${S}.video_extra ORDER BY criado_em`),
        kit.lakebase.query(`SELECT valor FROM ${S}.config WHERE chave = 'videos_ordem'`),
      ]);
      let bruto: unknown = [];
      try { bruto = JSON.parse(str(ocultos.rows[0]?.valor ?? '[]')); } catch { bruto = []; }
      const oc = new Set<string>(z.array(z.string()).catch([]).parse(bruto));
      const base = CFG.videos.map((v) => ({ ...v, extra: false, oculto: oc.has(v.id) }));
      const ext = extras.rows.map((r) => ({ id: str(r.id_youtube), titulo: str(r.titulo), resumo: str(r.resumo), nivel: str(r.nivel), minutos: undefined, extra: true, oculto: false }));
      // Order chosen by the ambassadors (config videos_ordem); videos not in it keep their place at the end.
      let ordemBruta: unknown = [];
      try { ordemBruta = JSON.parse(str(ordemCfg.rows[0]?.valor ?? '[]')); } catch { ordemBruta = []; }
      const pos = new Map(z.array(z.string()).catch([]).parse(ordemBruta).map((id, i) => [id, i]));
      const todos = [...base, ...ext].map((v, i) => ({ v, k: pos.get(v.id) ?? 10_000 + i })).sort((a, b) => a.k - b.k).map((x) => x.v);
      return { todos, ocultos: oc };
    };

    app.get('/api/aprenda', wrap(async (req, res) => {
      const email = userOf(req);
      const { todos } = await videosVisiveis();
      const vistos = new Set((await kit.lakebase.query(`SELECT id_youtube FROM ${S}.video_visto WHERE email = $1`, [email])).rows.map((r) => str(r.id_youtube)));
      const visiveis = todos.filter((v) => !v.oculto);
      const ct = cfgDe(req);
      res.json({
        videos: visiveis.map((v) => {
          const tv = v.extra ? null : ct.videos.find((x) => x.id === v.id);
          return { id: v.id, titulo: tv?.titulo ?? v.titulo, resumo: tv?.resumo ?? v.resumo, nivel: tv?.nivel ?? v.nivel, comecar: v.nivel === 'Começar', minutos: v.minutos ?? null, visto: vistos.has(v.id) };
        }),
        cursos: ct.cursos, vistos: visiveis.filter((v) => vistos.has(v.id)).length, metaBadge: META_APRENDIZ,
      });
    }));

    const marcarVisto = (marcar: boolean) => wrap(async (req, res) => {
      const email = userOf(req);
      const id = String(req.params.id);
      const { todos } = await videosVisiveis();
      if (!YT_ID.test(id) || !todos.some((v) => v.id === id && !v.oculto)) { res.status(404).json({ error: 'Vídeo não encontrado' }); return; }
      if (marcar) await kit.lakebase.query(`INSERT INTO ${S}.video_visto (email, id_youtube) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [email, id]);
      else await kit.lakebase.query(`DELETE FROM ${S}.video_visto WHERE email = $1 AND id_youtube = $2`, [email, id]);
      res.json({ ok: true });
    });
    app.post('/api/aprenda/:id/visto', marcarVisto(true));
    app.delete('/api/aprenda/:id/visto', marcarVisto(false));

    app.get('/api/admin/aprenda', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const { todos } = await videosVisiveis();
      const cont = new Map((await kit.lakebase.query(`SELECT id_youtube, COUNT(*) AS n FROM ${S}.video_visto GROUP BY id_youtube`)).rows.map((r) => [str(r.id_youtube), num(r.n)]));
      res.json(todos.map((v) => ({ id: v.id, titulo: v.titulo, resumo: v.resumo, nivel: v.nivel, extra: v.extra, oculto: v.oculto, vistos: cont.get(v.id) ?? 0 })));
    }));

    app.post('/api/admin/aprenda/video', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const b = VideoNovo.safeParse(req.body);
      if (!b.success) { res.status(400).json({ error: 'Informe a URL do YouTube, título (3 a 120) e resumo (3 a 200), sem HTML' }); return; }
      const id = idYoutube(b.data.url);
      if (!id) { res.status(400).json({ error: 'URL do YouTube inválida. Use o link do vídeo (youtube.com/watch?v=... ou youtu.be/...)' }); return; }
      if (CFG.videos.some((v) => v.id === id)) { res.status(400).json({ error: 'Esse vídeo já está na lista do programa' }); return; }
      await kit.lakebase.query(`INSERT INTO ${S}.video_extra (id_youtube, titulo, resumo, nivel, adicionado_por) VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (id_youtube) DO UPDATE SET titulo = EXCLUDED.titulo, resumo = EXCLUDED.resumo, nivel = EXCLUDED.nivel`, [id, b.data.titulo, b.data.resumo, b.data.nivel, userOf(req)]);
      res.json({ ok: true, id });
    }));

    app.delete('/api/admin/aprenda/video/:id', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const r = await kit.lakebase.query(`DELETE FROM ${S}.video_extra WHERE id_youtube = $1 RETURNING id_youtube`, [String(req.params.id)]);
      if (!r.rows.length) { res.status(404).json({ error: 'Só vídeos acrescentados pelos embaixadores podem ser removidos; os do programa podem ser ocultados' }); return; }
      res.json({ ok: true });
    }));

    app.post('/api/admin/aprenda/ordem', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const b = z.object({ ids: z.array(z.string().regex(YT_ID)).max(200) }).safeParse(req.body);
      if (!b.success) { res.status(400).json({ error: 'Ordem inválida' }); return; }
      await kit.lakebase.query(`INSERT INTO ${S}.config (chave, valor) VALUES ('videos_ordem', $1) ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`, [JSON.stringify(b.data.ids)]);
      res.json({ ok: true });
    }));

    app.post('/api/admin/aprenda/ocultar', wrap(async (req, res) => {
      if (!guard(req, res)) return;
      const b = z.object({ id: z.string().regex(YT_ID), oculto: z.boolean() }).safeParse(req.body);
      if (!b.success || !CFG.videos.some((v) => v.id === b.data.id)) { res.status(400).json({ error: 'Vídeo do programa não encontrado' }); return; }
      const { ocultos } = await videosVisiveis();
      if (b.data.oculto) ocultos.add(b.data.id); else ocultos.delete(b.data.id);
      await kit.lakebase.query(`INSERT INTO ${S}.config (chave, valor) VALUES ('videos_ocultos', $1) ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`, [JSON.stringify([...ocultos])]);
      res.json({ ok: true });
    }));

  });
}
