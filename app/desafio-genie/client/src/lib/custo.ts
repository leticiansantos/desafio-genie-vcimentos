import { localeAtual } from '../i18n';

/** Cost display chosen by the company in Personalização: US$ (list price) or R$ at an informed exchange rate. */
export interface OpcoesCusto { custoVisivel: boolean; moeda: 'USD' | 'BRL'; cambio: number; dicas: boolean }
export const OPCOES_PADRAO: OpcoesCusto = { custoVisivel: true, moeda: 'USD', cambio: 5.5, dicas: true };

/** Small amounts: 3 decimals, "~" for estimates; below the smallest unit, "< US$ 0,001". */
export function formatarCusto(usd: number, o: Pick<OpcoesCusto, 'moeda' | 'cambio'>, casas = 3): string {
  const v = o.moeda === 'BRL' ? usd * o.cambio : usd;
  const simbolo = o.moeda === 'BRL' ? 'R$' : 'US$';
  const minimo = 10 ** -casas;
  if (v > 0 && v < minimo) return `< ${simbolo} ${minimo.toLocaleString(localeAtual(), { minimumFractionDigits: casas })}`;
  return `~${simbolo} ${v.toLocaleString(localeAtual(), { minimumFractionDigits: casas, maximumFractionDigits: casas })}`;
}
export const seg = (ms: number) => `${(ms / 1000).toLocaleString(localeAtual(), { maximumFractionDigits: 1 })} s`;
