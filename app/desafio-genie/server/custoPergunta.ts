import { WorkspaceClient } from '@databricks/sdk-experimental';
import { sqlSp } from './usoGenie';

/**
 * Estimated warehouse cost of one Genie question, right after the answer.
 * The Genie answer carries the statement id of each SQL it ran; the Query History API returns its metrics within seconds
 * (the system tables lag minutes to hours). Cost = time the query occupied the warehouse x the warehouse's hourly rate
 * (DBU per hour of its size x list price per DBU). Marginal estimate: idle time and the Genie AI itself are not included.
 */

let cliente: WorkspaceClient | null = null;
/** GET with the app's service principal. Plain fetch: the SDK request mangles paths with a query string (repeated keys). */
const api = async <T>(path: string): Promise<T> => {
  cliente ??= new WorkspaceClient({});
  const headers = new Headers({ Accept: 'application/json' });
  await cliente.config.authenticate(headers);
  const host = (await cliente.config.getHost()).toString().replace(/\/$/, '');
  const r = await fetch(`${host}${path}`, { headers });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 300)}`);
  return (await r.json()) as T;
};

/** DBU per hour by SQL warehouse size (same for serverless, pro and classic). */
const DBU_HORA: Record<string, number> = {
  '2X-Small': 4, 'X-Small': 6, Small: 12, Medium: 24, Large: 40, 'X-Large': 80, '2X-Large': 144, '3X-Large': 272, '4X-Large': 528,
};
/** Reference list price per DBU (US$) when system.billing is not readable. */
const PRECO_REF: Record<string, number> = { serverless: 0.7, pro: 0.55, classic: 0.22 };

export interface Taxa { usdHora: number; dbuHora: number; usdDbu: number; tamanho: string; tipo: string; fontePreco: 'lista' | 'referencia' }
let taxaCache: { em: number; wh: string; taxa: Taxa } | null = null;

/** Hourly rate of a warehouse, cached for 24 hours. */
export async function taxaWarehouse(wh: string): Promise<Taxa> {
  if (taxaCache && taxaCache.wh === wh && Date.now() - taxaCache.em < 86_400_000) return taxaCache.taxa;
  const w = await api<{ cluster_size?: string; enable_serverless_compute?: boolean; warehouse_type?: string; min_num_clusters?: number }>(`/api/2.0/sql/warehouses/${encodeURIComponent(wh)}`);
  const tamanho = w.cluster_size ?? 'Small';
  const tipo = w.enable_serverless_compute ? 'serverless' : w.warehouse_type === 'PRO' ? 'pro' : 'classic';
  const dbuHora = DBU_HORA[tamanho] ?? 12;
  let usdDbu = PRECO_REF[tipo]; let fontePreco: Taxa['fontePreco'] = 'referencia';
  try {
    const r = await sqlSp(`SELECT CAST(p.pricing.default AS DOUBLE) FROM system.billing.list_prices p
      WHERE p.currency_code = 'USD' AND p.price_end_time IS NULL AND p.sku_name = (
        SELECT sku_name FROM system.billing.usage WHERE usage_metadata.warehouse_id = :wh AND usage_date >= date_sub(current_date(), 30)
        ORDER BY usage_date DESC LIMIT 1) LIMIT 1`, [{ name: 'wh', value: wh }]);
    const v = Number(r[0]?.[0]);
    if (v > 0) { usdDbu = v; fontePreco = 'lista'; }
  } catch { /* no grant on system.billing: keep the reference price */ }
  const taxa = { usdHora: dbuHora * usdDbu, dbuHora, usdDbu, tamanho, tipo, fontePreco };
  taxaCache = { em: Date.now(), wh, taxa };
  return taxa;
}

interface Consulta { status?: string; warehouse_id?: string; duration?: number; metrics?: { total_time_ms?: number; execution_time_ms?: number; read_bytes?: number; rows_produced_count?: number } }
export interface Medida { tempoMs: number; bytesLidos: number; linhas: number; usd: number; warehouse: string; taxa: Taxa }

const FINAIS = new Set(['FINISHED', 'FAILED', 'CANCELED']);

/**
 * Metrics of the Genie statements of one answer. Tries for about 12 seconds (the history fills in within seconds).
 * Returns null when the app cannot see the queries (no CAN MONITOR on the warehouse) or they never show up.
 */
export async function medirConsultas(statementIds: string[]): Promise<Medida | null> {
  const ids = [...new Set(statementIds)];
  const qs = ids.map((s) => `filter_by.statement_ids=${encodeURIComponent(s)}`).join('&');
  for (const espera of [0, 2000, 4000, 6000]) {
    if (espera) await new Promise((ok) => setTimeout(ok, espera));
    let r: { res?: Consulta[] };
    try { r = await api<{ res?: Consulta[] }>(`/api/2.0/sql/history/queries?${qs}&include_metrics=true&max_results=${ids.length}`); } catch (e) {
      // Auth errors will not fix themselves; 429/5xx/network errors get the next attempt.
      if (/^40[13] /.test((e as Error)?.message ?? '')) throw e;
      continue;
    }
    const qs2 = r.res ?? [];
    if (qs2.length < ids.length || !qs2.every((q) => FINAIS.has(q.status ?? ''))) continue;
    const wh = qs2.find((q) => q.warehouse_id)?.warehouse_id ?? process.env.DATABRICKS_WAREHOUSE_ID ?? '';
    const taxa = await taxaWarehouse(wh);
    const tempoMs = qs2.reduce((s, q) => s + (q.metrics?.total_time_ms ?? q.duration ?? 0), 0);
    return {
      tempoMs, warehouse: wh, taxa,
      bytesLidos: qs2.reduce((s, q) => s + (q.metrics?.read_bytes ?? 0), 0),
      linhas: qs2.reduce((s, q) => s + (q.metrics?.rows_produced_count ?? 0), 0),
      usd: (tempoMs / 3_600_000) * taxa.usdHora,
    };
  }
  return null;
}
