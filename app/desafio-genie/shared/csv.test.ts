import { describe, expect, it } from 'vitest';
import { celCsv } from './csv';

describe('celCsv', () => {
  it('neutralizes formulas, quotes and line breaks', () => {
    expect(celCsv('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(celCsv('@SUM(A1)')).toBe(`"'@SUM(A1)"`);
    expect(celCsv('linha 1\nlinha 2')).toBe('"linha 1 linha 2"');
    expect(celCsv(-5)).toBe('"-5"');
    expect(celCsv(null)).toBe('""');
  });
});
