import { describe, expect, it } from 'vitest';
import { compararInstante, paraIso, porQuemAlcancouPrimeiro, primeiroInstante, ultimoInstante } from './desempate';

describe('porQuemAlcancouPrimeiro', () => {
  const ordem = porQuemAlcancouPrimeiro<{ email: string; nome: string; v: number; alcancadoEm: string | null }>((x) => x.v);
  it('puts whoever reached the same value first ahead', () => {
    const l = [
      { email: 'ana@x.com', nome: 'Ana', v: 50, alcancadoEm: '2026-12-02T10:00:00.000Z' },
      { email: 'bia@x.com', nome: 'Bia', v: 50, alcancadoEm: '2026-12-01T10:00:00.000Z' },
      { email: 'caio@x.com', nome: 'Caio', v: 70, alcancadoEm: '2026-12-09T10:00:00.000Z' },
    ].sort(ordem);
    expect(l.map((x) => x.email)).toEqual(['caio@x.com', 'bia@x.com', 'ana@x.com']);
  });
  it('sends a value without a time after the ones with a time, and breaks a full tie by e-mail, never by name', () => {
    const l = [
      { email: 'zeca@x.com', nome: 'Aaa', v: 50, alcancadoEm: null },
      { email: 'edu@x.com', nome: 'Aaa', v: 50, alcancadoEm: '2026-12-01T10:00:00.000Z' },
      { email: 'duda@x.com', nome: 'Zzz', v: 50, alcancadoEm: '2026-12-01T07:00:00-03:00' },
      { email: 'beto@x.com', nome: 'Aaa', v: 50, alcancadoEm: null },
    ].sort(ordem);
    expect(l.map((x) => x.email)).toEqual(['duda@x.com', 'edu@x.com', 'beto@x.com', 'zeca@x.com']);
  });
});

describe('instants', () => {
  it('compares as dates, with null last', () => {
    expect(compararInstante('2026-12-01T10:00:00Z', '2026-12-01T08:00:00-03:00')).toBeLessThan(0);
    expect(compararInstante(null, '2026-12-01T10:00:00Z')).toBeGreaterThan(0);
    expect(compararInstante(null, null)).toBe(0);
  });
  it('turns database values into ISO UTC and skips the missing ones', () => {
    expect(paraIso(new Date('2026-12-01T10:00:00Z'))).toBe('2026-12-01T10:00:00.000Z');
    expect(paraIso('2026-12-01 07:00:00-03')).toBe('2026-12-01T10:00:00.000Z');
    expect(paraIso(null)).toBeNull();
    expect(paraIso('')).toBeNull();
    expect(ultimoInstante([null, '2026-12-01T10:00:00Z', new Date('2026-12-03T10:00:00Z'), undefined])).toBe('2026-12-03T10:00:00.000Z');
    expect(primeiroInstante([null, '2026-12-01T10:00:00Z', new Date('2026-12-03T10:00:00Z')])).toBe('2026-12-01T10:00:00.000Z');
    expect(ultimoInstante([null, undefined])).toBeNull();
  });
});
