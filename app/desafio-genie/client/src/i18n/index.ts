import { useSyncExternalStore } from 'react';
import { en } from './en';
import { es } from './es';
import { pt, type Textos } from './pt';

/**
 * Translation without dependencies: customer workspaces install packages through a restricted npm proxy, so the app
 * keeps its own small store. Texts live in pt.ts (source), en.ts and es.ts (same keys, checked by TypeScript).
 */
export const IDIOMAS = ['pt', 'en', 'es'] as const;
export type Idioma = (typeof IDIOMAS)[number];
export const ehIdioma = (v: unknown): v is Idioma => typeof v === 'string' && (IDIOMAS as readonly string[]).includes(v);

const DICIONARIOS: Record<Idioma, Textos> = { pt, en, es };
const CHAVE = 'desafio-genie:idioma';

/** First language: the one chosen on this computer, else the browser's (en, es), else Portuguese. */
export function idiomaInicial(): Idioma {
  if (typeof navigator === 'undefined') return 'pt';
  try { const salvo = localStorage.getItem(CHAVE); if (ehIdioma(salvo)) return salvo; } catch { /* private mode */ }
  const nav = (navigator.languages?.[0] ?? navigator.language ?? 'pt').slice(0, 2).toLowerCase();
  return ehIdioma(nav) ? nav : 'pt';
}

let atual: Idioma = idiomaInicial();
const ouvintes = new Set<() => void>();
const marcarHtml = () => { if (typeof document !== 'undefined') document.documentElement.lang = atual === 'pt' ? 'pt-BR' : atual; };
marcarHtml();

/** Current language (for formatting outside React components). */
export const idiomaAtual = (): Idioma => atual;

/** BCP 47 locale of the current language, for dates and numbers. */
export const localeAtual = (): string => ({ pt: 'pt-BR', en: 'en-US', es: 'es' })[atual];

/** Switches the language on this computer and re-renders the components that read texts (the account is saved by the caller). */
export function aplicarIdioma(l: Idioma): boolean {
  if (l === atual) return false;
  atual = l;
  marcarHtml();
  try { localStorage.setItem(CHAVE, l); } catch { /* private mode */ }
  ouvintes.forEach((f) => f());
  return true;
}

/** Text by dotted key ("idioma.trocar"), with {{name}} placeholders; falls back to Portuguese, then to the key. */
/**
 * Company words of this install ({{empresa}}, {{agente}}, {{fonte}}, {{fonteCurta}}, {{temasAgente}}), per language, from
 * /api/me: the same texts serve every company version of the app.
 */
let GLOBAIS: Record<Idioma, Record<string, string>> = { pt: {}, en: {}, es: {} };
export function definirGlobais(g: Record<Idioma, Record<string, string>>): void { GLOBAIS = g; ouvintes.forEach((f) => f()); }

/** Text by dotted key ("idioma.trocar"), with {{name}} placeholders; falls back to Portuguese, then to the key. */
export function t(chave: string, vars?: Record<string, string | number>): string {
  const achar = (d: Textos): unknown => chave.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), d);
  const v = achar(DICIONARIOS[atual]) ?? achar(pt);
  const s = typeof v === 'string' ? v : chave;
  const g = GLOBAIS[atual];
  return s.replace(/\{\{(\w+)\}\}/g, (m, k: string) => (vars && k in vars ? String(vars[k]) : k in g ? g[k] : vars ? '' : m));
}

const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
/** In components: re-renders when the language changes. */
export function useIdioma(): { idioma: Idioma; t: typeof t } {
  const idioma = useSyncExternalStore(assinar, idiomaAtual, idiomaAtual);
  return { idioma, t };
}
