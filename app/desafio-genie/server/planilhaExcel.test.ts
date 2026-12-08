import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { lerExcel, normalizarBloco } from './planilha';

/** Minimal zip writer (deflate), same as in xlsx.test.ts, so the test needs no library. */
function zip(parts: [string, string][]): Buffer {
  const locais: Buffer[] = []; const centrais: Buffer[] = []; let off = 0;
  for (const [nome, conteudo] of parts) {
    const bruto = Buffer.from(conteudo); const dados = deflateRawSync(bruto); const n = Buffer.from(nome);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(dados.length, 18); l.writeUInt32LE(bruto.length, 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(dados.length, 20); c.writeUInt32LE(bruto.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    locais.push(l, n, dados); centrais.push(c, n); off += 30 + n.length + dados.length;
  }
  const cd = Buffer.concat(centrais);
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(parts.length, 8); e.writeUInt16LE(parts.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...locais, cd, e]);
}
/** One sheet: a header row and the data rows; a string value is a text cell (inline), a number a numeric cell. */
function planilha(cab: string[], linhas: (string | number)[][]): Buffer {
  const col = (i: number) => String.fromCharCode(65 + i);
  const cel = (v: string | number, ref: string) => (typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${v}</t></is></c>`);
  const rows = [cab, ...linhas].map((r, i) => `<row r="${i + 1}">${r.map((v, j) => cel(v, `${col(j)}${i + 1}`)).join('')}</row>`).join('');
  return zip([
    ['xl/workbook.xml', '<workbook><sheets><sheet name="Dados" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'],
    ['xl/worksheets/sheet1.xml', `<worksheet><sheetData>${rows}</sheetData></worksheet>`],
  ]);
}
/** The clean CSV of the first table of the workbook, as the upload route builds it. */
const csvDe = (xlsx: Buffer) => normalizarBloco(lerExcel(xlsx).blocos[0].csv).csv.trim().split('\n').slice(1);

describe('xlsx upload numbers', () => {
  it('T10: Brazilian numbers typed as text still become numbers', () => {
    expect(csvDe(planilha(['item', 'valor'], [['a', '1.234,56'], ['b', '12,5'], ['c', '3']]))).toEqual(['"a","1234.56"', '"b","12.5"', '"c","3"']);
  });
  it('T10: numeric cells keep their decimals (0.125 is not 0125)', () => {
    expect(csvDe(planilha(['item', 'valor'], [['a', 0.125], ['b', 1.5], ['c', 1234], ['d', -0.5], ['e', 1.5e-7]])))
      .toEqual(['"a","0.125"', '"b","1.5"', '"c","1234"', '"d","-0.5"', '"e","0.00000015"']);
  });
  it('T10: a column mixing numeric cells and Brazilian text numbers converts both', () => {
    expect(csvDe(planilha(['item', 'valor'], [['a', 0.125], ['b', '1.234,56']]))).toEqual(['"a","0.125"', '"b","1234.56"']);
  });
});
