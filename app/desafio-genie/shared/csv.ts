/**
 * One CSV cell, safe to open in Excel: quoted, line breaks flattened, and a value starting with = + - @ (or a tab) prefixed with
 * an apostrophe so it is never run as a formula (CSV injection). Numbers stay numbers.
 */
export function celCsv(v: unknown): string {
  if (typeof v === 'number') return Number.isFinite(v) ? `"${v}"` : '""';
  const s = v instanceof Date ? v.toISOString() : typeof v === 'string' ? v : typeof v === 'boolean' ? String(v) : typeof v === 'bigint' ? v.toString() : '';
  const seguro = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${seguro.replace(/"/g, '""').replace(/[\r\n]+/g, ' ')}"`;
}
