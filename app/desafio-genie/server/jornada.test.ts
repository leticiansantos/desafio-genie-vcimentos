import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AreasSchema } from './jornada';

describe('áreas da jornada Seus dados', () => {
  it('needs the general catalog and at least one area', () => {
    expect(AreasSchema.safeParse({ catalogo_geral: 'c.geral', areas: [{ nome: 'Jurídico' }] }).success).toBe(true);
    expect(AreasSchema.safeParse({ catalogo_geral: 'c.geral', areas: [] }).success).toBe(false);
  });
  // The company file is outside the repository; when it is on this machine, check it too.
  const f = process.env.AREAS_JSON;
  it.runIf(Boolean(f && existsSync(f)))('validates the company areas in AREAS_JSON', () => {
    const r = AreasSchema.safeParse(JSON.parse(readFileSync(f!, 'utf-8')));
    expect(r.success).toBe(true);
    expect(new Set(r.data!.areas.map((a) => a.nome)).size).toBe(r.data!.areas.length);
  });
});

import { areaDe, checklist, faseDe } from './jornada';

describe('fases, checklist e área', () => {
  const D = { fase1Fim: '2026-12-24', fase2Inicio: '2027-01-05', fase2Fim: '2027-01-27' };
  it('maps dates to phases, ends inclusive', () => {
    expect(faseDe('2026-12-24', D)).toBe('fase1');
    expect(faseDe('2026-12-25', D)).toBe('intervalo');
    expect(faseDe('2027-01-05', D)).toBe('fase2');
    expect(faseDe('2027-01-27', D)).toBe('fase2');
    expect(faseDe('2027-01-28', D)).toBe('encerrado');
  });
  it('phase 1 has 4 steps: Genie One, the general agent, own data and the pitch sign-up', () => {
    const pl = ['cat.planilhas.joao_frete'];
    const g1 = { id: 'r1', tabelas: ['cat.dho.x'] }, ag = { id: 'geral-m1', tabelas: [] as string[] }, pq = { id: 'r2', tabelas: ['CAT.planilhas.joao_frete'] };
    expect(checklist([], []).concluida).toBe(false);
    expect(checklist([g1], [])).toMatchObject({ perguntaGenieOne: true, perguntaAgente: false, dados: false, feitos: 1 });
    expect(checklist([ag], []).perguntaGenieOne).toBe(false);
    // own data: "I found my data", or a spreadsheet uploaded AND asked about
    expect(checklist([g1, ag], [], true).dados).toBe(true);
    expect(checklist([g1, ag], pl).dados).toBe(false);
    expect(checklist([g1, ag, pq], pl).dados).toBe(true);
    expect(checklist([g1, ag], [], false).dados).toBe(false);
    expect(checklist([g1, ag], [], true, false).concluida).toBe(false);
    expect(checklist([g1, ag], [], true, true)).toMatchObject({ concluida: true, feitos: 4 });
    // own data through a connector (SharePoint) also counts as step 3
    expect(checklist([{ ...g1, conector: true }, ag], []).dados).toBe(true);
    expect(checklist([g1, { ...ag, conector: true }], []).dados).toBe(false);
  });
  it('sends areas without data, or written by the person, to the general catalog', () => {
    const a = { catalogo_geral: 'c.geral', schema_planilhas_padrao: null as string | null, perguntas_gerais: ['g1'], perguntas_agente: [] as string[], areas: [
      { nome: 'DHO', workshop: 'x', schemas_dados: ['c.dho'], schema_planilhas: 'c.pl_dho', perguntas: ['d1'] },
      { nome: 'Jurídico', workshop: null, schemas_dados: [], schema_planilhas: 'c.pl_jur', perguntas: [] }] };
    expect(areaDe('dho', a)).toMatchObject({ temDados: true, schemas: ['c.dho'], perguntas: ['d1'] });
    expect(areaDe('Jurídico', a)).toMatchObject({ temDados: false, schemas: ['c.geral'], perguntas: ['g1'], schemaPlanilhas: 'c.pl_jur' });
    expect(areaDe('Área nova', a)).toMatchObject({ temDados: false, schemaPlanilhas: null });
    expect(areaDe('Área nova', { ...a, schema_planilhas_padrao: 'c.pl_outras' })).toMatchObject({ schemaPlanilhas: 'c.pl_outras' });
  });
});

import { InscricaoSchema } from './jornada';
describe('inscrição no Genie Pitch', () => {
  const ok = { tema: 'Faturas de frete', casoId: 'com-frete', fonte: 'genie_one', problema: 'Conferência manual de faturas', camiseta: 'M', unidade: 'Juiz de Fora' };
  it('accepts a full sign-up, with a workshop case, a new case or a spreadsheet', () => {
    expect(InscricaoSchema.safeParse(ok).success).toBe(true);
    expect(InscricaoSchema.safeParse({ ...ok, casoId: null }).success).toBe(true);
    expect(InscricaoSchema.safeParse({ ...ok, casoId: 'proprio-12', fonte: 'planilha:cat.pl_com.joao_frete' }).success).toBe(true);
  });
  it('rejects missing T-shirt, short theme or unknown data source', () => {
    expect(InscricaoSchema.safeParse({ ...ok, camiseta: 'XL' }).success).toBe(false);
    expect(InscricaoSchema.safeParse({ ...ok, tema: 'x' }).success).toBe(false);
    expect(InscricaoSchema.safeParse({ ...ok, fonte: 'outra' }).success).toBe(false);
  });
});

import { etapaDe } from './jornada';
describe('etapaDe', () => {
  it('follows the dates, with 15 days of results after the pitch', () => {
    const d = { fase1Fim: '2026-12-24', fase2Inicio: '2027-01-05', fase2Fim: '2027-01-27' };
    expect(['2026-12-10', '2026-12-28', '2027-01-10', '2027-02-01', '2027-03-01'].map((x) => etapaDe(x, d).etapa)).toEqual(['fase1', 'intervalo', 'fase2', 'apuracao', 'encerrado']);
    expect(etapaDe('2026-12-10', d).alvo).toBe('2026-12-24');
    expect(etapaDe('2027-02-01', d).alvo).toBe('2027-02-11');
  });
});

import { abrirPitchHoje, validarDatas } from './jornada';
describe('calendário da jornada', () => {
  it('validates the order and opens the pitch today', () => {
    expect(validarDatas({ fase1Fim: '2026-12-24', fase2Inicio: '2027-01-05', fase2Fim: '2027-01-27' })).toBeNull();
    expect(validarDatas({ fase1Fim: '2027-01-05', fase2Inicio: '2027-01-05', fase2Fim: '2027-01-27' })).toMatch(/Tarefa 1/);
    expect(validarDatas({ fase1Fim: '2026-12-24', fase2Inicio: '2027-01-30', fase2Fim: '2027-01-27' })).toMatch(/abertura/);
    expect(validarDatas({ fase1Fim: 'x', fase2Inicio: '2027-01-05', fase2Fim: '2027-01-27' })).toMatch(/inválida/);
    expect(abrirPitchHoje('2026-12-06', { fase2Fim: '2027-01-27' })).toEqual({ fase1Fim: '2026-12-05', fase2Inicio: '2026-12-06', fase2Fim: '2027-01-27' });
    expect(abrirPitchHoje('2027-02-10', { fase2Fim: '2027-01-27' }).fase2Fim).toBe('2027-02-10');
  });
});
