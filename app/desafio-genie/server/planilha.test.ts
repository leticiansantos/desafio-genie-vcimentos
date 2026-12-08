import { describe, expect, it } from 'vitest';
import { ident, nomeTabela, separador, volumeDe } from './planilha';

describe('planilha', () => {
  it('builds a safe table name from the user and the file', () => {
    expect(nomeTabela('joão.silva@empresa.com', 'Custos de Frete 2026 (v2).xlsx')).toMatch(/^joao_silva_[0-9a-f]{5}_custos_de_frete_2026_v2$/);
    expect(nomeTabela('joao.silva@empresa.com', 'a.xlsx')).not.toBe(nomeTabela('joao.silva@outra.com', 'a.xlsx'));
    expect(nomeTabela('a@b.c', "x'; DROP TABLE y;--.csv")).toMatch(/^[a-z][a-z0-9_]*$/);
    expect(ident('2026 relatório', 30)).toBe('p_2026_relatorio');
  });
  it('gives each person a private volume name', () => {
    expect(volumeDe('joão.silva@empresa.com')).toMatch(/^u_joao_silva_[0-9a-f]{5}$/);
    expect(volumeDe('joao.silva@empresa.com')).not.toBe(volumeDe('joao.silva@outra.com'));
    expect(volumeDe('ext.ana-souza@empresa.com')).toMatch(/^u_[a-z0-9_]+$/);
  });
  it('detects the CSV separator from the header', () => {
    expect(separador('mes;unidade;custo')).toBe(';');
    expect(separador('mes,unidade,custo')).toBe(',');
    expect(separador('mes\tunidade')).toBe('\t');
  });
});

import { nomeBloco, partesLinha } from './planilha';
import { lerSugestoes } from './sugestoes';
describe('nomes e sugestões', () => {
  it('short block names, long files with a hash, old rows split', () => {
    expect(nomeBloco('1. PARÂMETROS DE SIMULAÇÃO (EDITÁVEIS)')).toBe('parametros_de_simulacao');
    const a = nomeTabela('a@b.c', 'Calculadora_TCO_Ingestao_SAP_v1.xlsx'); const b = nomeTabela('a@b.c', 'Calculadora_TCO_Ingestao_SAP_v2.xlsx');
    expect(a).not.toBe(b); expect(a.length).toBeLessThanOrEqual(32);
    expect(partesLinha('Calc.xlsx · Aba · Título', null)).toEqual({ arquivo: 'Calc.xlsx', parte: 'Aba · Título' });
  });
  it('reads the 3 follow-ups from JSON or lines', () => {
    expect(lerSugestoes('```json\n["Qual o custo por tabela?", "Como fica com 50 tabelas?", "E em reais?", "Mais uma?"]\n```')).toHaveLength(3);
    expect(lerSugestoes('1. Qual a maior economia?\n2) Quando o BDC compensa?')).toEqual(['Qual a maior economia?', 'Quando o BDC compensa?']);
  });
});

import { vi } from 'vitest';
import type { Application } from 'express';
import { citeCol, doMapa, rotasPlanilha } from './planilha';

const { sqlPessoa } = vi.hoisted(() => ({ sqlPessoa: vi.fn() }));
vi.mock('./genieOne', async (orig) => ({ ...(await orig<typeof import('./genieOne')>()), sqlPessoa, tokenDe: () => 'tok', host: () => 'https://h.example' }));
vi.mock('./jornada', async (orig) => ({ ...(await orig<typeof import('./jornada')>()), AREAS: {}, areaDe: () => ({ nome: 'Area', schemaPlanilhas: 'cat.sch' }) }));
vi.mock('./xlsx', () => ({ lerXlsx: () => [{ nome: 'Aba', formulasSemValor: 0, grade: [['Titulo A'], ['a', 'b'], ['1', '2'], ['3', '4'], [], ['Titulo B'], ['c', 'd'], ['5', '6'], ['7', '8']] }] }));

/** Registers the routes on a fake app and returns a caller for one of them. */
function rotas(q: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>) {
  const h: Record<string, (req: unknown, res: unknown) => Promise<void>> = {};
  const reg = (m: string) => (path: string, ...fns: ((req: unknown, res: unknown) => Promise<void>)[]) => { h[`${m} ${path}`] = fns[fns.length - 1]; };
  rotasPlanilha({ get: reg('GET'), delete: reg('DELETE'), post: reg('POST') } as unknown as Application, { q, S: 's', userOf: () => 'a@b.c' });
  return async (chave: string, req: object) => {
    const res = { code: 200, body: undefined as unknown, headersSent: false, status(c: number) { this.code = c; return this; }, json(b: unknown) { this.body = b; this.headersSent = true; } };
    await h[chave](req, res);
    return res;
  };
}
const consulta = (extra: (text: string) => Record<string, unknown>[] | undefined = () => undefined) => {
  const chamadas: { text: string; params?: unknown[] }[] = [];
  const q = (text: string, params?: unknown[]) => { chamadas.push({ text, params }); return Promise.resolve({ rows: extra(text) ?? (/SELECT area/.test(text) ? [{ area: 'Area' }] : []) }); };
  return { q, chamadas };
};

describe('planilha fixes', () => {
  it('B15a: column names are quoted as one identifier', () => {
    expect(citeCol('Qtd.')).toBe('`Qtd.`');
    expect(citeCol('a`b')).toBe('`a``b`');
  });
  it('B15b: only own keys are formats', () => {
    expect(doMapa({ csv: 'csv' }, 'csv')).toBe('csv');
    expect(doMapa({ csv: 'csv' }, 'constructor')).toBeUndefined();
    expect(doMapa({ csv: 'csv' }, 'toString')).toBeUndefined();
  });
  it('B12a: a failed DROP keeps its row and answers 502', async () => {
    sqlPessoa.mockReset();
    sqlPessoa.mockImplementation((_t: string, sql: string) => (sql.includes('t2') ? Promise.reject(new Error('boom')) : Promise.resolve([])));
    const { q, chamadas } = consulta((t) => (/SELECT id, tabela/.test(t) ? [{ id: '1', tabela: 'cat.sch.t1' }, { id: '2', tabela: 'cat.sch.t2' }] : undefined));
    const res = await rotas(q)('DELETE /api/dados/planilha', { query: { arquivo: 'x.xlsx' } });
    expect(res.code).toBe(502);
    expect(res.body).toEqual({ error: 'Não consegui apagar todas as tabelas. Tente de novo em instantes.' });
    expect(chamadas.filter((c) => c.text.startsWith('DELETE')).map((c) => c.params)).toEqual([[['1']]]);
  });
  it('B12b: tables created before a failing block are registered', async () => {
    sqlPessoa.mockReset();
    let criacoes = 0;
    sqlPessoa.mockImplementation((_t: string, sql: string) => {
      if (sql.startsWith('DESCRIBE')) return Promise.resolve([['a', 'int']]);
      if (sql.startsWith('CREATE OR REPLACE TABLE') && ++criacoes === 2) return Promise.reject(new Error('boom'));
      return Promise.resolve(sql.startsWith('SELECT COUNT') ? [['2']] : []);
    });
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, status: 200 }));
    const { q, chamadas } = consulta();
    const res = await rotas(q)('POST /api/dados/planilha', { query: { nome: 'x.xlsx' }, body: Buffer.from('zip') });
    vi.unstubAllGlobals();
    expect(res.code).toBe(400);
    const ins = chamadas.filter((c) => c.text.startsWith('INSERT'));
    expect(ins).toHaveLength(1);
    expect(String(ins[0].params?.[4])).toMatch(/^cat\.sch\./);
  });
});
