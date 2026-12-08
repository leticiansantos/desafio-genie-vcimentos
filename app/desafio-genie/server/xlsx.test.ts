import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { lerXlsx } from './xlsx';

/** Minimal zip writer (deflate) so the tests need no library. */
function zip(parts: [string, string | Buffer][]): Buffer {
  const locais: Buffer[] = []; const centrais: Buffer[] = []; let off = 0;
  for (const [nome, conteudo] of parts) {
    const bruto = Buffer.isBuffer(conteudo) ? conteudo : Buffer.from(conteudo);
    const dados = deflateRawSync(bruto); const n = Buffer.from(nome);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(dados.length, 18); l.writeUInt32LE(bruto.length, 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(dados.length, 20); c.writeUInt32LE(bruto.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    locais.push(l, n, dados); centrais.push(c, n); off += 30 + n.length + dados.length;
  }
  const cd = Buffer.concat(centrais);
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(parts.length, 8); e.writeUInt16LE(parts.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...locais, cd, e]);
}
const workbook = (sheets: number) => ['xl/workbook.xml', `<workbook><sheets>${Array.from({ length: sheets }, (_, i) => `<sheet name="S${i + 1}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`] as [string, string];
const rels = (sheets: number) => ['xl/_rels/workbook.xml.rels', `<Relationships>${Array.from({ length: sheets }, (_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`] as [string, string];
const sheet = (cells: string) => `<worksheet><sheetData><row r="1">${cells}</row></sheetData></worksheet>`;

describe('lerXlsx', () => {
  it('B10: a formula with a cached empty string is not "without value"', () => {
    const xlsx = zip([workbook(1), rels(1), ['xl/worksheets/sheet1.xml', sheet('<c r="A1" t="str"><f>IF(1,"","x")</f><v></v></c><c r="B1"><v>1</v></c>')]]);
    expect(lerXlsx(xlsx)[0].formulasSemValor).toBe(0);
  });
  it('B10: a formula with no <v> at all is still counted', () => {
    const xlsx = zip([workbook(1), rels(1), ['xl/worksheets/sheet1.xml', sheet('<c r="A1"><f>1+1</f></c>')]]);
    expect(lerXlsx(xlsx)[0].formulasSemValor).toBe(1);
  });
  it('B4: rejects a workbook with too many parts', () => {
    const n = 201;
    const xlsx = zip([workbook(n), rels(n), ...Array.from({ length: n }, (_, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheet('<c r="A1"><v>1</v></c>')])]);
    expect(() => lerXlsx(xlsx)).toThrow(/too large/);
  });
  it('B4: rejects a workbook whose parts expand beyond the total cap', () => {
    const grande = Buffer.alloc(55 * 1024 * 1024, 0x20); // 3 x 55 MB: each part is under the per-part cap, the sum is not
    const xlsx = zip([workbook(3), rels(3), ...[1, 2, 3].map((i): [string, Buffer] => [`xl/worksheets/sheet${i}.xml`, grande])]);
    expect(() => lerXlsx(xlsx)).toThrow(/too large \(expanded size\)/);
  });
});
