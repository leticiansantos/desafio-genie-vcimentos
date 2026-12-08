import { inflateRawSync } from 'node:zlib';

/**
 * Minimal .xlsx/.xlsm reader with no extra dependency: an Office file is a zip of XML parts. Reads the sheet names, the shared
 * strings and, for each cell, the SAVED value (formulas without a saved value are counted). Merged cells keep the value only in
 * the top-left cell. Drawings, charts and macros are ignored. Dates stay as Excel serial numbers unless the cell is text.
 */
export interface AbaLida { nome: string; grade: (string | null)[][]; formulasSemValor: number }

/** Limits that keep a hostile or huge workbook from exhausting the container memory. */
const LIMITE_PARTE = 60 * 1024 * 1024;
const LIMITE_TOTAL = 150 * 1024 * 1024;
const MAX_PARTES = 200;
const MAX_CELULAS = 2_000_000;

function lerZip(buf: Buffer): Map<string, Buffer> {
  const arquivos = new Map<string, Buffer>();
  // End of central directory: signature 0x06054b50, searched from the end (comment up to 64 KB).
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip file');
  const total = buf.readUInt16LE(eocd + 10); let partes = 0; let expandido = 0; let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < total; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('corrupt zip');
    const metodo = buf.readUInt16LE(p + 10); const tam = buf.readUInt32LE(p + 20);
    const lNome = buf.readUInt16LE(p + 28); const lExtra = buf.readUInt16LE(p + 30); const lCom = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42); const nome = buf.toString('utf8', p + 46, p + 46 + lNome);
    p += 46 + lNome + lExtra + lCom;
    if (!/^(xl\/(workbook\.xml|sharedStrings\.xml|worksheets\/sheet\d+\.xml|_rels\/workbook\.xml\.rels))$/.test(nome)) continue;
    if (++partes > MAX_PARTES) throw new Error('workbook too large (too many parts)');
    const ini = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const dados = buf.subarray(ini, ini + tam);
    // A small zip can expand to gigabytes (zip bomb): each part is capped when inflated.
    // ...and the sum of all parts is capped too (many sheets of 60 MB each would still exhaust the memory).
    const saida = metodo === 0 ? Buffer.from(dados) : metodo === 8 ? inflateRawSync(dados, { maxOutputLength: LIMITE_PARTE }) : Buffer.alloc(0);
    expandido += saida.length;
    if (expandido > LIMITE_TOTAL) throw new Error('workbook too large (expanded size)');
    arquivos.set(nome, saida);
  }
  return arquivos;
}

/**
 * A numeric cell written as a Brazilian decimal ("0.125" -> "0,125", "1.5E-7" -> "0,00000015"): the block is then cleaned
 * by the same pt-BR rules as numbers typed as text ("1.234,56"), so a column never mixes two formats and 0.125 is never
 * read as 125. Exact: the digits are moved, never parsed as a float.
 */
export function numeroCelula(v: string): string {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(v.trim());
  if (!m || Math.abs(Number(m[4] ?? 0)) > 400) return v;
  const [, sinal, inteiro, fracao = '', exp = '0'] = m;
  let digitos = inteiro + fracao; let ponto = inteiro.length + Number(exp);
  if (ponto <= 0) { digitos = '0'.repeat(1 - ponto) + digitos; ponto = 1; }
  if (ponto > digitos.length) digitos += '0'.repeat(ponto - digitos.length);
  const i = digitos.slice(0, ponto).replace(/^0+(?=\d)/, ''); const f = digitos.slice(ponto).replace(/0+$/, '');
  return `${sinal}${i}${f ? `,${f}` : ''}`;
}

const ent = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_t, d: string) => String.fromCodePoint(Number(d))).replace(/&#x([0-9a-f]+);/gi, (_t, h: string) => String.fromCodePoint(parseInt(h, 16))).replace(/&amp;/g, '&');
const textoDe = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => ent(m[1])).join('');
const colunaDe = (ref: string) => { let n = 0; for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
const linhaDe = (ref: string) => Number(/\d+$/.exec(ref)?.[0] ?? 1) - 1;

export function lerXlsx(buf: Buffer): AbaLida[] {
  if (buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) throw new Error('encrypted or legacy CFB file (password protected)');
  const z = lerZip(buf);
  const wb = z.get('xl/workbook.xml')?.toString('utf8');
  if (!wb) throw new Error('workbook.xml not found');
  const rels = new Map([...(z.get('xl/_rels/workbook.xml.rels')?.toString('utf8') ?? '').matchAll(/<Relationship\b[^>]*>/g)].map((m) => {
    const id = /Id="([^"]+)"/.exec(m[0])?.[1] ?? ''; const alvo = /Target="([^"]+)"/.exec(m[0])?.[1] ?? '';
    return [id, `xl/${alvo.replace(/^\/?xl\//, '').replace(/^\//, '')}`];
  }));
  const ss = [...(z.get('xl/sharedStrings.xml')?.toString('utf8') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textoDe(m[1]));
  const abas: AbaLida[] = [];
  let celulas = 0;
  for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
    const nome = ent(/name="([^"]*)"/.exec(m[0])?.[1] ?? '');
    if (/state="(hidden|veryHidden)"/.test(m[0])) continue;
    const rid = /r:id="([^"]+)"/.exec(m[0])?.[1] ?? '';
    const xml = z.get(rels.get(rid) ?? '')?.toString('utf8');
    if (!xml) continue;
    const grade: (string | null)[][] = []; let formulasSemValor = 0;
    for (const c of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1]; const corpo = c[2] ?? '';
      const ref = /r="([A-Z]+\d+)"/.exec(attrs)?.[1]; if (!ref) continue;
      const tipo = /t="([^"]+)"/.exec(attrs)?.[1] ?? 'n';
      const temFormula = /<f[\s>/]/.test(corpo);
      const v = /<v>([\s\S]*?)<\/v>/.exec(corpo)?.[1];
      let texto: string | null = null;
      if (tipo === 'inlineStr') texto = textoDe(corpo);
      else if (v !== undefined) texto = tipo === 's' ? (ss[Number(v)] ?? null) : tipo === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : tipo === 'e' ? null : tipo === 'n' ? numeroCelula(ent(v)) : ent(v);
      // A formula with a cached empty string (<v></v>) has a value; only a missing <v> means it was never calculated.
      if (temFormula && !/<v[\s>/]/.test(corpo) && tipo !== 'e') formulasSemValor += 1;
      const r = linhaDe(ref); const col = colunaDe(ref);
      if (r > 1_048_575 || col > 16_383 || col < 0) continue;
      if (++celulas > MAX_CELULAS) throw new Error('workbook too large (more than 2 million cells)');
      (grade[r] ??= [])[col] = texto === '' ? null : texto;
    }
    for (let i = 0; i < grade.length; i++) grade[i] = Array.from(grade[i] ?? [], (x) => x ?? null);
    abas.push({ nome, grade, formulasSemValor });
  }
  return abas;
}
