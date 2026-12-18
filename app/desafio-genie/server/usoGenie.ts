import { WorkspaceClient } from '@databricks/sdk-experimental';
import type { Application, Request, Response } from 'express';
import { gerarDemo } from './usoDemo';

/**
 * Genie usage of the whole company, read from the system tables with the app's service principal, for the ambassadors:
 * who already counts as an active Genie user in the month (day 1 to 28, like the official count) and who to invite.
 * Active = a person (e-mail, not a service principal) with Genie One or Genie Agents usage in system.billing.usage.
 * Questions per person come from system.access.audit.
 */

let cliente: WorkspaceClient | null = null;
type Linha = (string | null)[];
interface Stmt { statement_id?: string; status?: { state?: string; error?: { message?: string } }; manifest?: { total_chunk_count?: number }; result?: { data_array?: Linha[]; next_chunk_internal_link?: string } }

/** Runs SQL on the app's warehouse as the service principal; waits up to 2 minutes and reads every result chunk. */
export async function sqlSp(statement: string, parameters: { name: string; value: string }[] = []): Promise<Linha[]> {
  const wh = process.env.DATABRICKS_WAREHOUSE_ID ?? '';
  if (!wh) throw new Error('nao_configurado');
  cliente ??= new WorkspaceClient({});
  const pedir = (path: string, method: 'GET' | 'POST', payload?: unknown) =>
    cliente!.apiClient.request({ path, method, headers: new Headers({ 'Content-Type': 'application/json' }), raw: false, ...(payload ? { payload } : {}) }) as Promise<Stmt>;
  let r = await pedir('/api/2.0/sql/statements', 'POST', { warehouse_id: wh, wait_timeout: '30s', on_wait_timeout: 'CONTINUE', format: 'JSON_ARRAY', disposition: 'INLINE', statement, parameters });
  const limite = Date.now() + 120_000;
  while ((r.status?.state === 'PENDING' || r.status?.state === 'RUNNING') && Date.now() < limite) {
    await new Promise((ok) => setTimeout(ok, 2000));
    r = await pedir(`/api/2.0/sql/statements/${r.statement_id}`, 'GET');
  }
  if (r.status?.state !== 'SUCCEEDED') throw new Error(r.status?.error?.message ?? r.status?.state ?? 'sem resposta');
  const linhas = [...(r.result?.data_array ?? [])];
  let prox = r.result?.next_chunk_internal_link;
  while (prox) {
    const c = (await pedir(prox, 'GET')) as { data_array?: Linha[]; next_chunk_internal_link?: string };
    linhas.push(...(c.data_array ?? []));
    prox = c.next_chunk_internal_link;
  }
  return linhas;
}

export interface Participante { email: string; nome: string; area: string; registrado: boolean }
interface Ctx {
  guard: (req: Request, res: Response) => boolean;
  wrap: (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response) => Promise<void>;
  participantes: () => Promise<Participante[]>;
  limites: { dezembro: string; janeiro: string };
  minimo: number; meta: number;
  /** Date the ambassador is looking at (simulated date allowed): cuts the demo data and picks the default month. */
  hoje: (req: Request) => string;
  /** Demo mode (Databricks demo installs only): fictitious people following these monthly totals. */
  demo: { empresa: string; areas: string[]; base: Record<string, number> } | null;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const somaDias = (d: string, n: number) => iso(new Date(Date.parse(d + 'T12:00:00Z') + n * 86_400_000));
/** Window that counts for a month: day 1 to day 28 (the official monthly count closes on the 28th). */
const janela = (mes: string) => ({ ini: `${mes}-01`, fim: `${mes}-28` });
const mesAnterior = (mes: string) => { const [a, m] = mes.split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`; };
/**
 * Least privilege: the install creates two filtered views in the app schema (Genie question events only, and query metrics
 * without the SQL text) and gives the app SELECT on them instead of the whole audit log and query history.
 * Without those views (older installs) the app still reads the system tables.
 */
const limpa = (x: string | undefined) => (x ?? '').replace(/[^A-Za-z0-9_.`-]/g, '');
// The views live in a schema of their own (UC_SCHEMA_SISTEMA) that participants cannot read; older installs had them in UC_SCHEMA.
const SCHEMAS = [limpa(process.env.UC_SCHEMA_SISTEMA), limpa(process.env.UC_SCHEMA)].filter(Boolean);
const escolhida = new Map<string, { v: Promise<string>; ate: number }>();
/** Forget the probe results (next call probes again). */
export const limparTabelaSys = () => escolhida.clear();
/** The first filtered view that exists (found once per start), else the system table (fallback, probed again after 60 s). */
function tabelaSys(view: string, sistema: string): Promise<string> {
  const c = escolhida.get(view);
  if (c && Date.now() < c.ate) return c.v;
  const v = SCHEMAS.reduce<Promise<string>>((acc, sc) => acc.then((achou) => achou !== sistema ? achou
    : sqlSp(`SELECT 1 FROM ${sc}.${view} LIMIT 0`).then(() => `${sc}.${view}`, () => sistema)), Promise.resolve(sistema));
  const e = { v, ate: Date.now() + 60_000 };
  escolhida.set(view, e);
  void v.then((t) => { if (t !== sistema) e.ate = Infinity; });
  return v;
}
export const sysAudit = () => tabelaSys('sys_genie_audit', 'system.access.audit');
export const sysQuery = () => tabelaSys('sys_query_metricas', 'system.query.history');
const ACOES_PERGUNTA = ['genieStartConversationMessage', 'genieCreateConversationMessage', 'createConversationMessage', 'regenerateConversationMessage', 'createGenieChatResponse'];

function filtroWorkspaces(): string {
  const ids = (process.env.GENIE_USO_WORKSPACES ?? '').split(',').map((x) => x.trim()).filter((x) => /^\d+$/.test(x));
  return ids.length ? ` AND workspace_id IN (${ids.join(',')})` : '';
}

/** Workspace users (display names) for the people who use Genie but are not in the app; cached for a day. */
let nomesCache: { em: number; mapa: Map<string, string> } | null = null;
export async function nomesWorkspace(): Promise<Map<string, string>> {
  if (nomesCache && Date.now() - nomesCache.em < 86_400_000) return nomesCache.mapa;
  const mapa = new Map<string, string>();
  try {
    cliente ??= new WorkspaceClient({});
    for (let ini = 1; ini < 20_000; ini += 1000) {
      const r = (await cliente.apiClient.request({ path: `/api/2.0/preview/scim/v2/Users?attributes=userName,displayName&count=1000&startIndex=${ini}`, method: 'GET', headers: new Headers({ Accept: 'application/json' }), raw: false })) as
        { Resources?: { userName?: string; displayName?: string }[]; totalResults?: number };
      for (const u of r.Resources ?? []) if (u.userName && u.displayName) mapa.set(u.userName.toLowerCase(), u.displayName);
      if (!r.Resources?.length || ini + 1000 > (r.totalResults ?? 0)) break;
    }
  } catch { /* no permission to list users: the e-mail is shown instead */ }
  nomesCache = { em: Date.now(), mapa };
  return mapa;
}

export interface Pessoa {
  email: string; nome: string; area: string; noPrograma: boolean;
  ativoMes: boolean; ativoAnterior: boolean; diasAtivos: number; perguntas: number; dbu: number; semanal: boolean;
  onde: string[]; ultimoUso: string | null; primeiroUsoMes: string | null;
  /** use in the previous month (to bring people back) */
  diasAnterior: number; perguntasAnterior: number | null; ondeAnterior: string[];
}
interface Uso {
  mes: string; mesAnterior: string; janela: { ini: string; fim: string }; dadosAte: string | null; geradoEm: string;
  ativos: number; ativosAnterior: number; novos7d: number; semanais: number; minimo: number; meta: number;
  diario: { data: string; acumulado: number }[]; pessoas: Pessoa[];
  historico: { mes: string; ativos: number }[];
  demo: boolean;
}
/** First month of the history (free Genie usage rows exist in system.billing.usage since 20/07/2026). */
const HISTORICO_DESDE = '2026-09';
const mesesAte = (fim: string) => { const out: string[] = []; for (let m = HISTORICO_DESDE; m <= fim; m = mesSeguinte(m)) out.push(m); return out; };
const mesSeguinte = (mes: string) => { const [a, m] = mes.split('-').map(Number); return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`; };

async function calcularUso(mes: string, ctx: Ctx, diaHoje: string): Promise<Uso> {
  const ant = mesAnterior(mes);
  const jm = janela(mes); const ja = janela(ant);
  const ws = filtroWorkspaces();
  const hoje = diaHoje.slice(0, 7);
  const hist = mesesAte(mes > hoje ? mes : hoje); // the whole history up to today, whatever month is open
  const tolerar = <T,>(p: Promise<T[]>): Promise<T[]> => (ctx.demo ? p.catch(() => [] as T[]) : p);
  // Resolved before the queries start: an await inside the Promise.all list leaves the queries already started without a
  // handler, and a failure there (no access to the system tables yet) took the whole server down.
  const audit = await sysAudit();
  const [uso, perg, parts, nomes, histRows] = await Promise.all([
    tolerar(sqlSp(`SELECT lower(identity_metadata.run_as) AS email, CAST(usage_date AS STRING) AS dia, usage_metadata.genie.surface AS superficie,
        coalesce(usage_metadata.genie.channel, '') AS canal, CAST(SUM(usage_quantity) AS DOUBLE) AS dbu
      FROM system.billing.usage
      WHERE billing_origin_product = 'GENIE' AND usage_metadata.genie.surface IN ('GENIE_ONE', 'GENIE_AGENTS')
        AND usage_date BETWEEN CAST(:ini AS DATE) AND CAST(:fim AS DATE) AND identity_metadata.run_as LIKE '%@%' AND usage_quantity > 0${ws}
      GROUP BY ALL`, [{ name: 'ini', value: ja.ini }, { name: 'fim', value: jm.fim }])),
    tolerar(sqlSp(`SELECT lower(user_identity.email) AS email, COUNT(*) AS n
      FROM ${audit}
      WHERE event_date BETWEEN CAST(:ini AS DATE) AND CAST(:fim AS DATE) AND action_name IN (${ACOES_PERGUNTA.map((a) => `'${a}'`).join(', ')})
        AND response.status_code = 200 AND user_identity.email LIKE '%@%'${ws}
      GROUP BY ALL`, [{ name: 'ini', value: jm.ini }, { name: 'fim', value: jm.fim }])),
    ctx.participantes(),
    nomesWorkspace(),
    // Active people per month, each month counted from day 1 to day 28 (same rule as the official monthly count).
    tolerar(sqlSp(`SELECT date_format(usage_date, 'yyyy-MM') AS mes, COUNT(DISTINCT lower(identity_metadata.run_as)) AS ativos
      FROM system.billing.usage
      WHERE billing_origin_product = 'GENIE' AND usage_metadata.genie.surface IN ('GENIE_ONE', 'GENIE_AGENTS')
        AND usage_date BETWEEN CAST(:ini AS DATE) AND CAST(:fim AS DATE) AND day(usage_date) <= 28
        AND identity_metadata.run_as LIKE '%@%' AND usage_quantity > 0${ws}
      GROUP BY ALL`, [{ name: 'ini', value: `${hist[0]}-01` }, { name: 'fim', value: `${hist[hist.length - 1]}-28` }])),
  ]);
  const porMes = new Map(histRows.map((r) => [String(r[0]), Number(r[1] ?? 0)]));
  const perguntas = new Map(perg.map((r) => [String(r[0]), Number(r[1] ?? 0)]));
  const porEmail = new Map<string, { dias: Set<string>; diasAnt: Set<string>; dbu: number; semanas: Map<string, number>; onde: Set<string>; ondeAnt: Set<string>; ultimo: string }>();
  let dadosAte: string | null = null;
  for (const [email, dia, sup, canal, dbu] of uso) {
    if (!email || !dia) continue;
    const e = porEmail.get(email) ?? { dias: new Set(), diasAnt: new Set(), dbu: 0, semanas: new Map(), onde: new Set(), ondeAnt: new Set(), ultimo: '' };
    const v = Number(dbu ?? 0);
    if (dia >= jm.ini && dia <= jm.fim) {
      e.dias.add(dia); e.dbu += v;
      const sem = somaDias(dia, -((new Date(dia + 'T12:00:00Z').getUTCDay() + 6) % 7)); // Monday of the week
      e.semanas.set(sem, (e.semanas.get(sem) ?? 0) + v);
      e.onde.add(sup === 'GENIE_ONE' ? 'Genie One' : canal === 'API' ? 'Genie Agents (app ou API)' : 'Genie Agents');
    } else if (dia >= ja.ini && dia <= ja.fim) { e.diasAnt.add(dia); e.ondeAnt.add(sup === 'GENIE_ONE' ? 'Genie One' : canal === 'API' ? 'Genie Agents (app ou API)' : 'Genie Agents'); }
    if (dia > e.ultimo) e.ultimo = dia;
    if (!dadosAte || dia > dadosAte) dadosAte = dia;
    porEmail.set(email, e);
  }
  const part = new Map(parts.map((p) => [p.email.toLowerCase(), p]));
  const emails = new Set([...porEmail.keys(), ...parts.filter((p) => p.registrado).map((p) => p.email.toLowerCase())]);
  const pessoas: Pessoa[] = [...emails].map((email) => {
    const u = porEmail.get(email); const p = part.get(email);
    const diasMes = u ? [...u.dias].sort() : [];
    return {
      email, nome: p?.nome || nomes.get(email) || email.split('@')[0], area: p?.area ?? '', noPrograma: Boolean(p?.registrado),
      ativoMes: diasMes.length > 0, ativoAnterior: Boolean(u && u.diasAnt.size > 0), diasAtivos: diasMes.length, perguntas: perguntas.get(email) ?? 0,
      dbu: Math.round((u?.dbu ?? 0) * 10) / 10, semanal: Boolean(u && [...u.semanas.values()].some((x) => x >= 15)),
      onde: u ? [...u.onde].sort() : [], ultimoUso: u?.ultimo || null, primeiroUsoMes: diasMes[0] ?? null,
      diasAnterior: u?.diasAnt.size ?? 0, perguntasAnterior: null, ondeAnterior: u ? [...u.ondeAnt].sort() : [],
    };
  }).sort((a, b) => Number(b.ativoMes) - Number(a.ativoMes) || b.diasAtivos - a.diasAtivos || a.nome.localeCompare(b.nome));
  // Demo: fictitious people, cut at the date being looked at (so a simulated date shows the climb during the month).
  if (ctx.demo) {
    const g = gerarDemo(ctx.demo.empresa, ctx.demo.areas, ctx.demo.base, mesesAte(ctx.limites.janeiro.slice(0, 7)));
    const corte = (m: string) => (m < hoje ? 28 : m === hoje ? Math.min(28, Number(diaHoje.slice(8, 10))) : 0);
    const cm = corte(mes); const ca = corte(ant);
    for (const p of g.pessoas) {
      const ini = p.inicio[mes]; const ativo = ini !== undefined && ini <= cm;
      const dias = ativo ? Math.min(p.dias[mes], cm - ini + 1) : 0;
      const antAtivo = p.inicio[ant] !== undefined && p.inicio[ant] <= ca;
      const diasAnt = antAtivo ? Math.min(p.dias[ant], ca - p.inicio[ant] + 1) : 0;
      if (!ativo && !antAtivo && !p.noPrograma) continue;
      const dd = (m: string, d: number) => `${m}-${String(d).padStart(2, '0')}`;
      const ult = ativo ? dd(mes, Math.min(cm, ini + dias * 2 - 1)) : antAtivo ? dd(ant, Math.min(28, p.inicio[ant] + p.dias[ant] * 2 - 1)) : null;
      pessoas.push({ email: p.email, nome: p.nome, area: p.area, noPrograma: p.noPrograma, ativoMes: ativo, ativoAnterior: antAtivo, diasAtivos: dias,
        perguntas: dias * p.perguntasPorDia, dbu: Math.round(dias * p.perguntasPorDia * 44) / 10, semanal: dias >= 3 && p.perguntasPorDia >= 2,
        onde: ativo ? p.onde : [], ultimoUso: ult, primeiroUsoMes: ativo ? dd(mes, ini) : null,
        diasAnterior: diasAnt, perguntasAnterior: diasAnt * p.perguntasPorDia, ondeAnterior: antAtivo ? p.onde : [] });
    }
    for (const m of hist) {
      const c = corte(m);
      porMes.set(m, (porMes.get(m) ?? 0) + g.pessoas.filter((p) => p.inicio[m] !== undefined && p.inicio[m] <= c).length);
    }
    if (cm > 0) { const fimDemo = `${mes}-${String(cm).padStart(2, '0')}`; if (!dadosAte || fimDemo > dadosAte) dadosAte = fimDemo; }
    pessoas.sort((a, b) => Number(b.ativoMes) - Number(a.ativoMes) || b.diasAtivos - a.diasAtivos || a.nome.localeCompare(b.nome));
  }
  // Cumulative distinct people per day in the window.
  const primeiros = pessoas.filter((p) => p.primeiroUsoMes).map((p) => p.primeiroUsoMes!).sort();
  const diario: { data: string; acumulado: number }[] = [];
  const ate = dadosAte && dadosAte < jm.fim ? dadosAte : jm.fim;
  for (let d = jm.ini, i = 0, n = 0; d <= ate; d = somaDias(d, 1)) { while (i < primeiros.length && primeiros[i] <= d) { i++; n++; } diario.push({ data: d, acumulado: n }); }
  const corte7 = dadosAte ? somaDias(dadosAte, -6) : jm.fim;
  return {
    mes, mesAnterior: ant, janela: jm, dadosAte, geradoEm: new Date().toISOString(),
    ativos: pessoas.filter((p) => p.ativoMes).length, ativosAnterior: pessoas.filter((p) => p.ativoAnterior).length,
    novos7d: pessoas.filter((p) => p.primeiroUsoMes && p.primeiroUsoMes >= corte7).length, semanais: pessoas.filter((p) => p.semanal).length,
    minimo: ctx.minimo, meta: ctx.meta, diario, pessoas,
    historico: hist.map((m) => ({ mes: m, ativos: porMes.get(m) ?? 0 })),
    demo: Boolean(ctx.demo),
  };
}

/**
 * Measured warehouse cost of the Genie questions, per person, in the month window (day 1 to 28). Genie runs the queries with
 * the person's identity, so system.query.history knows who asked. Each warehouse's list-price cost in the window is split by
 * the share of execution time of each person's Genie queries on it (idle time included in the share). Not the price of Genie.
 */
async function custoPorPessoa(mes: string): Promise<Map<string, { usd: number; consultas: number }>> {
  const jm = janela(mes); const ws = filtroWorkspaces();
  const genie = "(query_source.genie_space_id IS NOT NULL OR client_application IN ('DatabricksGenie', 'Databricks SQL Genie Space'))";
  const rows = await sqlSp(`WITH q AS (
      SELECT lower(executed_by) AS email, compute.warehouse_id AS wh, SUM(total_duration_ms) AS ms, COUNT(*) AS n FROM ${await sysQuery()}
      WHERE start_time >= CAST(:ini AS TIMESTAMP) AND start_time < date_add(CAST(:fim AS DATE), 1) AND ${genie} AND executed_by LIKE '%@%'${ws}
      GROUP BY ALL),
    t AS (SELECT compute.warehouse_id AS wh, SUM(total_duration_ms) AS tot FROM ${await sysQuery()}
      WHERE start_time >= CAST(:ini AS TIMESTAMP) AND start_time < date_add(CAST(:fim AS DATE), 1) AND compute.warehouse_id IS NOT NULL${ws} GROUP BY ALL),
    w AS (SELECT u.usage_metadata.warehouse_id AS wh, SUM(u.usage_quantity * p.pricing.default) AS usd
      FROM system.billing.usage u JOIN system.billing.list_prices p ON u.sku_name = p.sku_name AND p.currency_code = 'USD'
        AND u.usage_start_time >= p.price_start_time AND (p.price_end_time IS NULL OR u.usage_start_time < p.price_end_time)
      WHERE u.usage_date BETWEEN CAST(:ini AS DATE) AND CAST(:fim AS DATE) AND u.usage_metadata.warehouse_id IS NOT NULL${ws.replace('workspace_id', 'u.workspace_id')} GROUP BY ALL)
    SELECT q.email, CAST(SUM(coalesce(w.usd, 0) * q.ms / NULLIF(t.tot, 0)) AS DOUBLE) AS usd, SUM(q.n) AS n
    FROM q JOIN t ON q.wh = t.wh LEFT JOIN w ON w.wh = q.wh GROUP BY q.email`, [{ name: 'ini', value: jm.ini }, { name: 'fim', value: jm.fim }]);
  return new Map(rows.map((r) => [String(r[0]), { usd: Number(r[1] ?? 0), consultas: Number(r[2] ?? 0) }]));
}

const mediaCache = new Map<string, { ate: number; v: Promise<{ usd: number; consultas: number } | null> }>();
/** Measured average warehouse cost per Genie query in the month (idle time included), cached for 1 hour (a failure for 60 s). Null when unreadable. */
export function custoMedioMes(mes: string): Promise<{ usd: number; consultas: number } | null> {
  // Months outside the program (before the start or after the current month, Brasilia time) are never queried.
  if (mes < HISTORICO_DESDE || mes > new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 7)) return Promise.resolve(null);
  const c = mediaCache.get(mes);
  if (c && Date.now() < c.ate) return c.v;
  const e = { ate: Date.now() + 3_600_000, v: null as unknown as Promise<{ usd: number; consultas: number } | null> };
  e.v = custoPorPessoa(mes).then((m) => {
    let usd = 0; let consultas = 0;
    for (const x of m.values()) { usd += x.usd; consultas += x.consultas; }
    return consultas ? { usd: usd / consultas, consultas } : null;
  }).catch((err: unknown) => { console.warn('[custo] media do mes:', String((err as Error)?.message ?? err).slice(0, 200)); e.ate = Date.now() + 60_000; return null; });
  mediaCache.delete(mes);
  mediaCache.set(mes, e);
  // Cap the cache: drop the oldest entries beyond 24.
  while (mediaCache.size > 24) mediaCache.delete(mediaCache.keys().next().value as string);
  return e.v;
}

export type Faixa = 'ocasional' | 'regular' | 'intenso';
/** Profiles by intensity: active days in the month (1 to 3, 4 to 9, 10 or more). */
const faixaDe = (dias: number): Faixa => (dias >= 10 ? 'intenso' : dias >= 4 ? 'regular' : 'ocasional');
/** Demo cost per question (US$), only for the fictitious people of the demo installs. */
const USD_DEMO_POR_PERGUNTA = 0.045;

/** Closed list of CSV filters; anything else (it goes into the file name header) falls back to 'todos'. */
export const filtroCsv = (v: unknown): string => (typeof v === 'string' && ['todos', 'ativos', 'convidar', 'lembrar', 'trazer'].includes(v) ? v : 'todos');
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
export function rotasUsoGenie(app: Application, ctx: Ctx) {
  const cache = new Map<string, { em: number; v: Promise<Uso> }>();
  const obter = (mes: string, dia: string, forcar: boolean) => {
    const chave = `${mes}|${ctx.demo ? dia : ''}`;
    const c = cache.get(chave);
    if (!forcar && c && Date.now() - c.em < 15 * 60_000) return c.v;
    const v = calcularUso(mes, ctx, dia);
    cache.set(chave, { em: Date.now(), v });
    v.catch(() => cache.delete(chave));
    return v;
  };
  const mesPadrao = (dia: string) => {
    const hoje = dia.slice(0, 7);
    return [ctx.limites.dezembro.slice(0, 7), ctx.limites.janeiro.slice(0, 7)].includes(hoje) ? hoje : ctx.limites.dezembro.slice(0, 7);
  };
  const resposta = async (req: Request, res: Response) => {
    const dia = ctx.hoje(req);
    const mes = typeof req.query.mes === 'string' && MES.test(req.query.mes) ? req.query.mes : mesPadrao(dia);
    try { return await obter(mes, dia, req.query.atualizar === '1'); } catch (e) {
      const msg = (e as Error).message;
      const semPermissao = /permission|not authorized|insufficient|does not have|USE CATALOG|USE SCHEMA|SELECT/i.test(msg);
      res.status(200).json({ erro: msg === 'nao_configurado' ? 'nao_configurado' : semPermissao ? 'permissao' : 'falha', mensagem: msg.slice(0, 400) });
      return null;
    }
  };
  app.get('/api/admin/uso-genie', ctx.wrap(async (req, res) => {
    if (!ctx.guard(req, res)) return;
    const u = await resposta(req, res); if (!u) return;
    res.json({ ...u, meses: mesesAte(ctx.limites.janeiro.slice(0, 7)) });
  }));
  app.get('/api/admin/perfis-custo', ctx.wrap(async (req, res) => {
    if (!ctx.guard(req, res)) return;
    const u = await resposta(req, res); if (!u) return;
    let custo = new Map<string, { usd: number; consultas: number }>();
    let custoErro: string | null = null;
    try { custo = await custoPorPessoa(u.mes); } catch (e) {
      const msg = (e as Error).message;
      console.warn('[perfis] custo:', msg.slice(0, 300));
      // Demo installs show the fictitious costs even when the system tables are not readable.
      if (!u.demo) custoErro = /permission|not authorized|insufficient|does not have|USE CATALOG|USE SCHEMA|SELECT/i.test(msg) ? 'permissao' : 'falha';
    }
    const ativos = u.pessoas.filter((p) => p.ativoMes);
    const linha = (p: Pessoa) => {
      const c = custo.get(p.email.toLowerCase());
      const demo = u.demo && p.email.endsWith('.exemplo');
      return { ...p, faixa: faixaDe(p.diasAtivos), usd: demo ? Math.round(p.perguntas * USD_DEMO_POR_PERGUNTA * 100) / 100 : Math.round((c?.usd ?? 0) * 100) / 100, consultas: demo ? p.perguntas : c?.consultas ?? 0 };
    };
    const pessoas = ativos.map(linha);
    const soma = (lista: typeof pessoas) => ({
      pessoas: lista.length, perguntas: lista.reduce((a, p) => a + p.perguntas, 0), dias: lista.reduce((a, p) => a + p.diasAtivos, 0),
      usd: Math.round(lista.reduce((a, p) => a + p.usd, 0) * 100) / 100,
    });
    const faixas = (['ocasional', 'regular', 'intenso'] as Faixa[]).map((f) => {
      const l = pessoas.filter((p) => p.faixa === f); const t = soma(l);
      return { faixa: f, ...t, usdPorPessoa: t.pessoas ? Math.round((t.usd / t.pessoas) * 100) / 100 : 0, perguntasPorPessoa: t.pessoas ? Math.round(t.perguntas / t.pessoas) : 0 };
    });
    const nomesArea = [...new Set(pessoas.map((p) => p.area || 'Sem área no app'))];
    const areas = nomesArea.map((a) => {
      const l = pessoas.filter((p) => (p.area || 'Sem área no app') === a);
      return { area: a, ...soma(l), ocasional: l.filter((p) => p.faixa === 'ocasional').length, regular: l.filter((p) => p.faixa === 'regular').length, intenso: l.filter((p) => p.faixa === 'intenso').length };
    }).sort((a, b) => b.pessoas - a.pessoas);
    res.json({ mes: u.mes, meses: mesesAte(ctx.limites.janeiro.slice(0, 7)), dadosAte: u.dadosAte, demo: u.demo, custoErro,
      total: soma(pessoas), faixas, areas,
      credito: { porUsuarioAte: 200, porUsuarioDepois: 100, ate: '2027-01-31', teto: 50000 } });
  }));

  app.get('/api/admin/uso-genie.csv', ctx.wrap(async (req, res) => {
    if (!ctx.guard(req, res)) return;
    const u = await resposta(req, res); if (!u) return;
    const f = filtroCsv(req.query.filtro);
    const lista = u.pessoas.filter((p) => f === 'convidar' ? p.ativoMes && !p.noPrograma : f === 'lembrar' ? p.noPrograma && !p.ativoMes
      : f === 'trazer' ? p.ativoAnterior && !p.ativoMes : f === 'ativos' ? p.ativoMes : true)
      .sort((a, b) => (f === 'trazer' ? b.diasAnterior - a.diasAnterior : 0));
    // Spreadsheet-safe cells: a leading = + - @ would run as a formula.
    const cel = (v: string | number) => { const s = String(v); return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
    const linhas = [['nome', 'email', 'area', 'no_programa', 'ativo_no_mes', 'ativo_mes_anterior', 'dias_ativos', 'perguntas', 'onde', 'dias_mes_anterior', 'ultimo_uso'],
      ...lista.map((p) => [p.nome, p.email, p.area, p.noPrograma ? 'sim' : 'não', p.ativoMes ? 'sim' : 'não', p.ativoAnterior ? 'sim' : 'não', p.diasAtivos, p.perguntas, (p.onde.length ? p.onde : p.ondeAnterior).join(' e '), p.diasAnterior, p.ultimoUso ?? ''])];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="uso-genie-${u.mes}-${f}.csv"`);
    res.send('﻿' + linhas.map((l) => l.map(cel).join(';')).join('\n'));
  }));
}

/**
 * Genie One questions per person in two months (Brasília time), from the audit view: they include the questions asked
 * outside the app (a Genie One tab). null when the system tables cannot be read yet (the caller falls back to the app).
 * Cached for 10 minutes; a failure is not cached.
 */
const g1Cache = new Map<string, { em: number; v: Promise<Map<string, Record<string, number>> | null> }>();
export function perguntasGenieOne(meses: string[]): Promise<Map<string, Record<string, number>> | null> {
  const chave = meses.join(',');
  const c = g1Cache.get(chave);
  if (c && Date.now() - c.em < 600_000) return c.v;
  const v = (async () => {
    if (!meses.every((m) => /^\d{4}-\d{2}$/.test(m))) return null;
    try {
      const audit = await sysAudit();
      const rows = await sqlSp(`SELECT lower(user_identity.email) AS email, date_format(from_utc_timestamp(event_time, 'America/Sao_Paulo'), 'yyyy-MM') AS mes, COUNT(*) AS n
        FROM ${audit}
        WHERE action_name = 'createGenieChatResponse' AND response.status_code = 200 AND user_identity.email LIKE '%@%'
          AND event_date BETWEEN date_sub(CAST(:ini AS DATE), 1) AND last_day(CAST(:fim AS DATE))${filtroWorkspaces()}
        GROUP BY ALL`, [{ name: 'ini', value: `${meses[0]}-01` }, { name: 'fim', value: `${meses[meses.length - 1]}-01` }]);
      const mapa = new Map<string, Record<string, number>>();
      for (const r of rows) {
        const e = String(r[0] ?? ''); const m = String(r[1] ?? '');
        if (!e || !meses.includes(m)) continue;
        const x = mapa.get(e) ?? {}; x[m] = (x[m] ?? 0) + Number(r[2] ?? 0); mapa.set(e, x);
      }
      return mapa;
    } catch (e) {
      console.warn('[uso] perguntas ao Genie One pelas tabelas de sistema:', (e as Error).message.slice(0, 200));
      g1Cache.delete(chave);
      return null;
    }
  })();
  g1Cache.set(chave, { em: Date.now(), v });
  return v;
}
