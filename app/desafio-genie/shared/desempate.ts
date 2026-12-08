/**
 * Ranking order shared by every list that ranks people by points or by pitch score:
 * higher value first; on a tie, whoever reached it first (alcancadoEm, ISO 8601, earlier wins; no time goes last);
 * on a full tie, the e-mail, so the order is stable. Never the name.
 */
export interface Desempatavel { email: string; alcancadoEm: string | null }

export function porQuemAlcancouPrimeiro<T extends Desempatavel>(valor: (x: T) => number): (a: T, b: T) => number {
  return (a, b) => valor(b) - valor(a) || compararInstante(a.alcancadoEm, b.alcancadoEm) || a.email.localeCompare(b.email);
}

/** Earlier instant first; null (no known time) after any instant. Compares as dates, so offsets other than Z are fine. */
export function compararInstante(a: string | null, b: string | null): number {
  const ta = a ? Date.parse(a) : NaN; const tb = b ? Date.parse(b) : NaN;
  if (Number.isNaN(ta) || Number.isNaN(tb)) return Number(Number.isNaN(ta)) - Number(Number.isNaN(tb));
  return ta - tb;
}

/** A database timestamp (Date or text) as ISO 8601 UTC; null when it is missing or not a date. */
export function paraIso(v: unknown): string | null {
  const t = v instanceof Date ? v.getTime() : typeof v === 'string' && v ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

/** The latest of the instants that exist (the moment the last points came in), as ISO 8601 UTC; null when there is none. */
export function ultimoInstante(instantes: unknown[]): string | null {
  let max = NaN;
  for (const i of instantes) { const iso = paraIso(i); const t = iso ? Date.parse(iso) : NaN; if (!Number.isNaN(t) && !(t <= max)) max = t; }
  return Number.isNaN(max) ? null : new Date(max).toISOString();
}

/** The earliest of the instants that exist, as ISO 8601 UTC; null when there is none. */
export function primeiroInstante(instantes: unknown[]): string | null {
  let min = NaN;
  for (const i of instantes) { const iso = paraIso(i); const t = iso ? Date.parse(iso) : NaN; if (!Number.isNaN(t) && !(t >= min)) min = t; }
  return Number.isNaN(min) ? null : new Date(min).toISOString();
}
