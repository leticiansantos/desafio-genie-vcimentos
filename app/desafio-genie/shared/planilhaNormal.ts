/**
 * Spreadsheets "as people really save them": Brazilian CSV (; and decimal comma, Latin-1 from old Excel), titles above the header,
 * empty rows and columns, currency and percentage, dd/mm/yyyy dates, column names with spaces and accents. Pure functions,
 * used by the server before the file goes to the lake (CSV) and to choose the header row and range of each Excel sheet.
 */

/** Text of the file: UTF-8 when valid, otherwise Windows-1252 (Excel "CSV" on Windows); no BOM. */
export function decodificar(buf: Uint8Array): string {
  let s: string;
  try { s = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { s = new TextDecoder('windows-1252').decode(buf); }
  return s.replace(/^\uFEFF/, '');
}

/** CSV with quotes, embedded separators and line breaks. */
export function lerCsv(texto: string, sep: string): string[][] {
  const linhas: string[][] = []; let linha: string[] = []; let cel = ''; let aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"') { if (texto[i + 1] === '"') { cel += '"'; i++; } else aspas = false; } else cel += c;
    } else if (c === '"' && cel === '') aspas = true;
    else if (c === sep) { linha.push(cel); cel = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && texto[i + 1] === '\n') i++; linha.push(cel); linhas.push(linha); linha = []; cel = ''; }
    else cel += c;
  }
  if (cel !== '' || linha.length) { linha.push(cel); linhas.push(linha); }
  return linhas;
}

/** Separator that splits the first lines most consistently (; , tab or |). */
export function detectarSeparador(texto: string): string {
  const amostra = texto.split(/\r?\n/).filter((l) => l.trim()).slice(0, 20);
  let melhor = ','; let nota = -1;
  for (const sep of [';', ',', '\t', '|']) {
    const n = amostra.map((l) => lerCsv(l, sep)[0]?.length ?? 1);
    const max = Math.max(...n, 1);
    if (max < 2) continue;
    const iguais = n.filter((x) => x === max).length;
    const pontos = iguais * 10 + max;
    if (pontos > nota) { nota = pontos; melhor = sep; }
  }
  return melhor;
}

const vazio = (v: string | null | undefined) => v === null || v === undefined || v.trim() === '';

/**
 * Header row among the first rows: the first one with at least 2 filled cells and at least 60% of the widest row, so titles,
 * notes and blank lines above the table are skipped. Also the used width (last filled column).
 */
export function detectarCabecalho(linhas: (string | null)[][]): { linha: number; largura: number } {
  const amostra = linhas.slice(0, 30);
  const cheias = amostra.map((r) => r.filter((c) => !vazio(c)).length);
  const max = Math.max(0, ...cheias);
  const linha = Math.max(0, cheias.findIndex((n) => n >= 2 && n >= Math.ceil(max * 0.6)));
  let largura = 0;
  for (const r of amostra.slice(linha)) r.forEach((c, i) => { if (!vazio(c)) largura = Math.max(largura, i + 1); });
  return { linha, largura: Math.max(1, largura) };
}

const ascii = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '');
/** Column names Delta accepts and Genie reads well: snake_case ASCII, unique, never empty or starting with a digit. */
export function nomesColunas(cab: (string | null)[]): string[] {
  const usados = new Set<string>();
  return cab.map((c, i) => {
    let n = ascii(String(c ?? '')).toLowerCase().replace(/%/g, ' pct ').replace(/r\$/g, ' brl ').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);
    if (!n || /^_c\d+$/.test(String(c ?? ''))) n = `coluna_${i + 1}`;
    if (/^\d/.test(n)) n = `c_${n}`;
    // Suffix until the name is free, so ['a', 'a', 'a_2'] never repeats a_2.
    let u = n; for (let k = 2; usados.has(u); k++) u = `${n}_${k}`;
    usados.add(u);
    return u;
  });
}

const NUM_BR = /^-?\s*(R\$\s*)?\d{1,3}(\.\d{3})+(,\d+)?\s*%?$|^-?\s*(R\$\s*)?\d+,\d+\s*%?$/i;
const NUM_QUALQUER = /^-?\s*(R\$\s*)?[\d.,]+\s*%?$/i;
const NUM_US = /^-?\d{1,3}(,\d{3})+\.\d+$/;
const DATA_BR = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
/** Brazilian numbers (1.234,56 / R$ 10,5 / 12,5%) and dates (31/12/2026) of a column, only when the whole column follows the pattern. */
export function normalizarColuna(valores: string[], numerosBR = true): string[] {
  const cheios = valores.filter((v) => !vazio(v)).map((v) => v.trim());
  if (cheios.length === 0) return valores;
  if (cheios.every((v) => DATA_BR.test(v))) {
    return valores.map((v) => { const m = DATA_BR.exec(v.trim()); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : v; });
  }
  // numerosBR false: values from numeric cells (dot decimals); a column with an unambiguous US number ("1,234.56") is not pt-BR either.
  if (numerosBR && !cheios.some((v) => NUM_US.test(v)) && cheios.some((v) => NUM_BR.test(v)) && cheios.every((v) => NUM_QUALQUER.test(v))) {
    return valores.map((v) => (vazio(v) ? '' : v.replace(/R\$|%|\s/gi, '').replace(/\./g, '').replace(',', '.')));
  }
  return valores;
}

const csvCel = (v: string) => `"${v.replace(/"/g, '""')}"`;
/**
 * Any CSV/TXT/TSV as a clean CSV for read_files: UTF-8, comma separator, the real header row, clean column names, no empty
 * rows or columns, Brazilian numbers and dates converted. Returns the CSV and the column names.
 */
export function normalizarCsv(buf: Uint8Array, opcoes: { numerosBR?: boolean } = {}): { csv: string; colunas: string[]; linhas: number } {
  const texto = decodificar(buf);
  const todas = lerCsv(texto, detectarSeparador(texto));
  const { linha, largura } = detectarCabecalho(todas);
  const colunas = nomesColunas((todas[linha] ?? []).slice(0, largura));
  const corpo = todas.slice(linha + 1).map((r) => Array.from({ length: largura }, (_, i) => (r[i] ?? '').trim())).filter((r) => r.some((c) => c !== ''));
  const usadas = colunas.map((_, i) => corpo.some((r) => r[i] !== '') || !colunas[i].startsWith('coluna_'));
  const cols = colunas.filter((_, i) => usadas[i]);
  const porColuna = colunas.map((_, i) => normalizarColuna(corpo.map((r) => r[i]), opcoes.numerosBR ?? true));
  const linhas = corpo.map((_, j) => colunas.map((__, i) => porColuna[i][j]).filter((__, i) => usadas[i]));
  return { csv: [cols.map(csvCel).join(','), ...linhas.map((r) => r.map(csvCel).join(','))].join('\n') + '\n', colunas: cols, linhas: linhas.length };
}

/** Excel column letter of a 1-based index (1 = A, 27 = AA). */
export function letraColuna(n: number): string {
  let s = ''; let x = n;
  while (x > 0) { const r = (x - 1) % 26; s = String.fromCharCode(65 + r) + s; x = Math.floor((x - 1) / 26); }
  return s || 'A';
}

/** A table block found in a sheet: title (text right above, if any), the rows (header first) and where it starts. */
export interface Bloco { titulo: string | null; linhas: string[][]; linha: number; coluna: number }

/**
 * Splits a report-like sheet into table blocks: groups of rows separated by blank rows, and inside each group, column ranges
 * separated by fully blank columns (two tables side by side). A one-cell row right above a block is its title. Blocks with
 * fewer than 2 data rows or a single column are dropped.
 */
export function blocosDaAba(grade: (string | null)[][]): Bloco[] {
  const v = (r: number, c: number) => { const x = grade[r]?.[c]; return x === null || x === undefined ? '' : String(x).trim(); };
  // reduce, not spread: a sheet with hundreds of thousands of rows would overflow the call stack.
  const largura = grade.reduce((m, r) => Math.max(m, r.length), 0);
  const cheia = (r: number, c0 = 0, c1 = largura) => { for (let c = c0; c < c1; c++) if (v(r, c)) return true; return false; };
  // Row groups.
  const grupos: [number, number][] = []; let ini = -1;
  for (let r = 0; r <= grade.length; r++) {
    if (r < grade.length && cheia(r)) { if (ini < 0) ini = r; } else if (ini >= 0) { grupos.push([ini, r - 1]); ini = -1; }
  }
  const out: Bloco[] = [];
  for (const [r0, r1] of grupos) {
    // Column ranges inside the group.
    const cols: [number, number][] = []; let c0 = -1;
    for (let c = 0; c <= largura; c++) {
      let tem = false;
      if (c < largura) for (let r = r0; r <= r1; r++) if (v(r, c)) { tem = true; break; }
      if (tem) { if (c0 < 0) c0 = c; } else if (c0 >= 0) { cols.push([c0, c - 1]); c0 = -1; }
    }
    for (const [ca, cb] of cols) {
      let linhas: string[][] = [];
      for (let r = r0; r <= r1; r++) linhas.push(Array.from({ length: cb - ca + 1 }, (_, i) => v(r, ca + i)));
      let titulo: string | null = null;
      // Leading single-cell rows are titles (e.g. "1. PARAMETROS (EDITAVEIS)").
      while (linhas.length && linhas[0].filter((x) => x).length === 1 && linhas.length > 2) { titulo = linhas[0].find((x) => x) ?? titulo; linhas = linhas.slice(1); }
      linhas = linhas.filter((r) => r.some((x) => x));
      const usadas = linhas[0]?.map((_, i) => linhas.some((r) => r[i])) ?? [];
      linhas = linhas.map((r) => r.filter((_, i) => usadas[i]));
      if (linhas.length < 3 || (linhas[0]?.length ?? 0) < 2) continue;
      out.push({ titulo, linhas, linha: r0, coluna: ca });
    }
  }
  return out;
}

/** CSV text (comma, quoted) of a block, ready for normalizarCsv. */
export const csvDoBloco = (b: Bloco) => b.linhas.map((r) => r.map((x) => `"${x.replace(/"/g, '""')}"`).join(',')).join('\n') + '\n';
