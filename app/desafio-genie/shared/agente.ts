import { tabelasDoSql } from './ontologia';

/**
 * Agent mode of a Genie Agent (POST /api/2.0/genie/agents/{id}/responses, SSE): the stream of events becomes a turn with the
 * reasoning steps (text, each SQL with its result, charts), the final answer and the tables used. Pure, used by server and client.
 */
export interface EtapaAgente {
  id: string; tipo: 'raciocinio' | 'consulta' | 'grafico' | 'ferramenta';
  titulo: string; texto: string; sql: string | null; resultado: string | null; consulta: string | null; feito: boolean;
}
export interface TurnoAgente {
  responseId: string | null; conversationId: string | null; status: 'in_progress' | 'completed' | 'incomplete' | 'failed';
  etapas: EtapaAgente[]; resposta: string; erro: string | null; eventos: number;
}
export const turnoVazio = (): TurnoAgente => ({ responseId: null, conversationId: null, status: 'in_progress', etapas: [], resposta: '', erro: null, eventos: 0 });

interface Item { type?: string; id?: string; call_id?: string; name?: string; arguments?: string; output?: unknown; status?: string;
  content?: { type?: string; text?: string }[]; metadata?: { viz?: { query_attachment_id?: string } } }
export interface EventoAgente { type?: string; item?: Item; response?: { id?: string; conversation_id?: string; status?: string; error?: { message?: string } } }

const args = (s: string | undefined): Record<string, unknown> => { try { return JSON.parse(s ?? '{}') as Record<string, unknown>; } catch { return {}; } };
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** Applies one SSE event to the turn (returns a new object; unknown events only count). */
export function reduzirAgente(t: TurnoAgente, ev: EventoAgente): TurnoAgente {
  const n: TurnoAgente = { ...t, etapas: [...t.etapas], eventos: t.eventos + 1 };
  const r = ev.response;
  if (r) {
    n.responseId = r.id ?? n.responseId; n.conversationId = r.conversation_id ?? n.conversationId;
    if (ev.type === 'response.completed') n.status = 'completed';
    else if (ev.type === 'response.incomplete') n.status = 'incomplete';
    else if (ev.type === 'response.failed') { n.status = 'failed'; n.erro = r.error?.message ?? null; }
  }
  const it = ev.item;
  if (!it || !/^response\.output_item\.(added|updated|done)$/.test(ev.type ?? '')) return n;
  const feito = ev.type === 'response.output_item.done' || it.status === 'completed';
  const pos = (id: string) => n.etapas.findIndex((e) => e.id === id);
  const por = (e: EtapaAgente) => { const i = pos(e.id); if (i < 0) n.etapas.push(e); else n.etapas[i] = { ...n.etapas[i], ...e }; };
  if (it.type === 'message') {
    n.resposta = (it.content ?? []).filter((c) => c.type === 'output_text').map((c) => c.text ?? '').join('\n\n');
  } else if (it.type === 'reasoning') {
    const texto = (it.content ?? []).map((c) => c.text ?? '').join(' ').trim();
    if (texto) por({ id: it.id ?? `r${n.etapas.length}`, tipo: 'raciocinio', titulo: texto, texto, sql: null, resultado: null, consulta: null, feito });
  } else if (it.type === 'function_call') {
    const a = args(it.arguments);
    const id = it.call_id ?? it.id ?? `f${n.etapas.length}`;
    const tipo = it.name === 'execute_sql' ? 'consulta' : it.name === 'generate_visualization' ? 'grafico' : 'ferramenta';
    const anterior = n.etapas[pos(id)];
    por({ id, tipo, titulo: str(a.title) || str(it.name), texto: '', sql: str(a.sql) || null, resultado: anterior?.resultado ?? null,
      consulta: str(a.query_attachment_id) || null, feito: anterior?.feito ?? false });
  } else if (it.type === 'function_call_output') {
    const id = it.call_id ?? '';
    const i = pos(id);
    const saida = typeof it.output === 'string' ? it.output : '';
    if (i >= 0) n.etapas[i] = { ...n.etapas[i], resultado: n.etapas[i].tipo === 'consulta' ? saida : n.etapas[i].resultado, feito };
  }
  return n;
}

/** SSE text (possibly a partial chunk) to events; returns the events and the unfinished rest. */
export function lerSse(buffer: string): { eventos: EventoAgente[]; resto: string } {
  const blocos = buffer.split(/\r?\n\r?\n/);
  const resto = blocos.pop() ?? '';
  const eventos: EventoAgente[] = [];
  for (const b of blocos) {
    const dados = b.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
    if (!dados) continue;
    try { eventos.push(JSON.parse(dados) as EventoAgente); } catch { /* keep-alive or broken line */ }
  }
  return { eventos, resto };
}

/** Tables used by the turn, from the SQL of each query (no metadata tables). */
export const tabelasDoTurno = (t: TurnoAgente) => [...new Set(t.etapas.flatMap((e) => (e.sql ? tabelasDoSql(e.sql) : [])))];

/** The markdown result of a query ("**title**" + a table) as columns and rows, numbers typed, for the chart. */
export function tabelaDoMarkdown(md: string): { columns: { name: string; type_text: string }[]; rows: string[][] } | null {
  const linhas = md.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('|'));
  if (linhas.length < 3) return null;
  const celulas = (l: string) => l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const cab = celulas(linhas[0]);
  const rows = linhas.slice(2).map(celulas).filter((r) => r.length === cab.length);
  const numerico = (i: number) => rows.length > 0 && rows.every((r) => r[i] === '' || /^-?\d+(\.\d+)?$/.test(r[i]));
  return { columns: cab.map((name, i) => ({ name, type_text: numerico(i) ? 'DOUBLE' : 'STRING' })), rows };
}

/** Citations of the agent answer (\[[1](url)\]) as small numbers, like the Genie One answers. */
export function citarAgente(md: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return md.replace(/\s*\\?\[\[(\d+)\]\((https?:\/\/[^)\s]+)\)\\?\]/g, (_t, n: string, url: string) => `<sup><a href="${esc(url)}" target="_blank" rel="noreferrer">${n}</a></sup>`);
}
