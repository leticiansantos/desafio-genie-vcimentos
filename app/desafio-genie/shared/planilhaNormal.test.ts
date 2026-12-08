import { describe, expect, it } from 'vitest';
import { decodificar, detectarCabecalho, detectarSeparador, letraColuna, nomesColunas, normalizarColuna, normalizarCsv } from './planilhaNormal';

const enc = (s: string) => new TextEncoder().encode(s);

describe('planilhas de qualquer jeito', () => {
  it('reads Latin-1 (old Excel CSV) and strips the BOM', () => {
    expect(decodificar(new Uint8Array([0x4d, 0xea, 0x73]))).toBe('Mês');
    expect(decodificar(enc('﻿a;b'))).toBe('a;b');
  });
  it('detects ; , tab and |', () => {
    expect(detectarSeparador('a;b;c\n1;2;3')).toBe(';');
    expect(detectarSeparador('a,b\n1,2')).toBe(',');
    expect(detectarSeparador('a\tb\n1\t2')).toBe('\t');
    expect(detectarSeparador('a|b|c\n1|2|3')).toBe('|');
    expect(detectarSeparador('"x;y",b\n"1;2",3')).toBe(',');
  });
  it('skips titles and blank rows above the header', () => {
    expect(detectarCabecalho([['Relatório de frete 2026'], [], ['Mês', 'Unidade', 'Custo'], ['jan', 'JF', '10']])).toEqual({ linha: 2, largura: 3 });
  });
  it('makes clean, unique column names', () => {
    expect(nomesColunas(['Mês', 'Custo (R$)', '% Var', '', 'Mês', '2026', '_c5'])).toEqual(['mes', 'custo_brl', 'pct_var', 'coluna_4', 'mes_2', 'c_2026', 'coluna_7']);
  });
  it('converts Brazilian numbers and dates only when the whole column matches', () => {
    expect(normalizarColuna(['1.234,56', 'R$ 10,5', '', '12'])).toEqual(['1234.56', '10.5', '', '12']);
    expect(normalizarColuna(['31/12/2026', '1/2/2027'])).toEqual(['2026-12-31', '2027-02-01']);
    expect(normalizarColuna(['1.234,56', 'abc'])).toEqual(['1.234,56', 'abc']);
    expect(normalizarColuna(['1.5', '2.25'])).toEqual(['1.5', '2.25']);
  });
  it('turns a messy Brazilian CSV into a clean one', () => {
    const r = normalizarCsv(enc('Relatório\n\nMês;Unidade;Custo (R$);;\njan;Juiz de Fora;"1.234,50";;\n;;;;\nfev;Três Marias;980,00;;\n'));
    expect(r.colunas).toEqual(['mes', 'unidade', 'custo_brl']);
    expect(r.linhas).toBe(2);
    expect(r.csv).toBe('"mes","unidade","custo_brl"\n"jan","Juiz de Fora","1234.50"\n"fev","Três Marias","980.00"\n');
  });
  it('gives Excel column letters', () => {
    expect([1, 26, 27, 52, 703].map(letraColuna)).toEqual(['A', 'Z', 'AA', 'AZ', 'AAA']);
  });
});

import { blocosDaAba } from './planilhaNormal';
describe('relatórios em Excel', () => {
  it('splits side-by-side tables with titles above and drops notes', () => {
    const g = [
      ['CALCULADORA DE TCO', null, null, null, null, null],
      ['Simulação editável', null, null, null, null, null],
      [null, null, null, null, null, null],
      ['1. PARAMETROS', null, null, null, '2. RESULTADO', null],
      ['Parametro', 'Valor', null, null, 'Componente', 'USD'],
      ['Tabelas', '10', null, null, 'Licenca', '100'],
      ['Volume', '20', null, null, 'Compute', '50'],
    ];
    const b = blocosDaAba(g);
    expect(b.map((x) => x.titulo)).toEqual(['1. PARAMETROS', '2. RESULTADO']);
    expect(b[0].linhas).toEqual([['Parametro', 'Valor'], ['Tabelas', '10'], ['Volume', '20']]);
    expect(b[1].linhas[0]).toEqual(['Componente', 'USD']);
  });
  it('ignores blocks too small to be a table', () => {
    expect(blocosDaAba([['so um titulo'], [null], ['a', 'b'], ['1', '2']])).toEqual([]);
  });
});

describe('numbers in columns', () => {
  it('B3: keeps dot decimals from xlsx numeric cells when numerosBR is off', () => {
    expect(normalizarColuna(['0.125', '0.5', '1.5', '2'], false)).toEqual(['0.125', '0.5', '1.5', '2']);
    const n = normalizarCsv(enc('a,b\n0.125,31/12/2026\n1.5,01/01/2027\n'), { numerosBR: false });
    expect(n.csv).toBe('"a","b"\n"0.125","2026-12-31"\n"1.5","2027-01-01"\n');
  });
  it('B3: leaves a column with an unambiguous US number unchanged', () => {
    expect(normalizarColuna(['1,234.56', '2,5'])).toEqual(['1,234.56', '2,5']);
    expect(normalizarColuna(['1.234,56', '2,5'])).toEqual(['1234.56', '2.5']);
  });
});

describe('unique column names', () => {
  it('B11: never repeats a name when a suffixed one already exists', () => {
    expect(nomesColunas(['a', 'a', 'a_2'])).toEqual(['a', 'a_2', 'a_2_2']);
    expect(nomesColunas(['a', 'a', 'a'])).toEqual(['a', 'a_2', 'a_3']);
  });
});
