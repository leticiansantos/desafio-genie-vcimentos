import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CasoProprioSchema, CatalogoSchema, catalogoPublico, PesquisaSchema } from './casos';

const ler = (p: string): unknown => JSON.parse(readFileSync(p, 'utf-8'));
const EXEMPLO = join(__dirname, '..', '..', '..', 'dados', 'casos', 'exemplo.json');

describe('catálogo de casos', () => {
  it('validates the synthetic example and hides internal fields', () => {
    const c = CatalogoSchema.parse(ler(EXEMPLO));
    const p = catalogoPublico(c, 'pt');
    expect(p.casos).toHaveLength(4);
    expect(JSON.stringify(p)).not.toMatch(/fonte|numeros_a_validar|completado_por_nos/);
    expect(p.casos.find((x) => x.id === 'ex-seguranca')?.origem).toBe('sugerido');
    expect(p.casos[0].proximoPasso).toBe('Publicar o painel para os supervisores.');
  });
  it('rejects a case pointing to a missing workshop or a repeated id', () => {
    const base = { workshops: [{ id: 'w', data: '2026-01-01', nome: 'W' }], casos: [] as unknown[] };
    const caso = { id: 'a', workshop: 'w', area: 'X', titulo: 'T', problema: 'P', proposta: 'Q', proximo_passo: 'N' };
    expect(CatalogoSchema.safeParse({ ...base, casos: [{ ...caso, workshop: 'z' }] }).success).toBe(false);
    expect(CatalogoSchema.safeParse({ ...base, casos: [caso, caso] }).success).toBe(false);
  });
  it('picks the language of translated fields, falling back to Portuguese', () => {
    const c = CatalogoSchema.parse({ workshops: [{ id: 'w', data: '2026-01-01', nome: { pt: 'Oficina', es: 'Taller' } }],
      casos: [{ id: 'a', workshop: 'w', area: 'X', titulo: { pt: 'Título', es: 'Título ES' }, problema: 'P', proposta: 'Q', proximo_passo: 'N' }] });
    expect(catalogoPublico(c, 'es').workshops[0].nome).toBe('Taller');
    expect(catalogoPublico(c, 'en').casos[0].titulo).toBe('Título');
  });
  // The real catalog of a company is outside the repository; when it is on this machine, check it too.
  const arq = process.env.CASOS_JSON;
  it.runIf(Boolean(arq && existsSync(arq)))('validates the company catalog given in CASOS_JSON', () => {
    expect(CatalogoSchema.safeParse(ler(arq!)).success).toBe(true);
  });
});

describe('pesquisa e caso próprio', () => {
  it('accepts a complete survey and refuses out of range scores', () => {
    expect(PesquisaSchema.safeParse({ casoId: 'ex-otif', usou: 'sim', tempo: '1_5h', nota: 9, autoriza: true }).success).toBe(true);
    expect(PesquisaSchema.safeParse({ casoId: 'ex-otif', usou: 'sim', tempo: '1_5h', nota: 11 }).success).toBe(false);
    expect(PesquisaSchema.safeParse({ casoId: '../x', usou: 'sim', tempo: 'nada', nota: 5 }).success).toBe(false);
  });
  it('requires a title, an area and a real problem for a case of your own', () => {
    expect(CasoProprioSchema.safeParse({ titulo: 'Spend por mina', area: 'Suprimentos', problema: 'Consolidação manual do spend.' }).success).toBe(true);
    expect(CasoProprioSchema.safeParse({ titulo: 'X', area: 'S', problema: 'curto' }).success).toBe(false);
  });
});
