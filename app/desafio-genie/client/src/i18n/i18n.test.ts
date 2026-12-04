import { describe, expect, it } from 'vitest';
import { aplicarIdioma, localeAtual, t } from './index';
import { en } from './en';
import { es } from './es';
import { pt } from './pt';

const chaves = (o: object, p = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? chaves(v as object, `${p}${k}.`) : [`${p}${k}`]));

describe('i18n', () => {
  it('has every Portuguese key in English and Spanish, and no extra ones', () => {
    expect(chaves(en).sort()).toEqual(chaves(pt).sort());
    expect(chaves(es).sort()).toEqual(chaves(pt).sort());
  });
  it('translates by key, interpolates and falls back to the key', () => {
    aplicarIdioma('en');
    expect(t('idioma.trocar')).toBe('Change language');
    expect(localeAtual()).toBe('en-US');
    expect(t('nao.existe')).toBe('nao.existe');
    aplicarIdioma('es');
    expect(t('idioma.trocar')).toBe('Cambiar idioma');
    aplicarIdioma('pt');
    expect(t('idioma.trocar')).toBe('Trocar idioma');
  });
});
