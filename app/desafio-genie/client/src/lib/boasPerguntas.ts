import type { Avaliacao } from '../../../shared/qualidadePergunta';
import { t } from '../i18n';

export interface ParPergunta { ruim: string; bom: string; porque: string }

/** The six habits of a good question to Genie (chat dialog and Learn area). Call at render time: the texts follow the language. */
export function praticas(): { titulo: string; texto: string }[] {
  return ['decisao', 'metrica', 'termos', 'umaPergunta', 'confira', 'habito'].map((k) => ({
    titulo: t(`chat.praticas.${k}.titulo`),
    texto: t(`chat.praticas.${k}.texto`),
  }));
}

/**
 * A better version of an incomplete question. If only the period or the breakdown is missing, completes the person's own
 * question; otherwise offers the closest example of the industry (shared words), or the default example question.
 */
export function versaoMelhor(texto: string, a: Avaliacao, pares: ParPergunta[], exemplo: string): string {
  const base = texto.trim().replace(/[?.!\s]+$/, '');
  const falta = (Object.keys(a.criterios) as (keyof Avaliacao['criterios'])[]).filter((c) => !a.criterios[c]);
  if (falta.every((c) => c === 'periodo' || c === 'recorte')) {
    return t('chat.completarPergunta', {
      base,
      periodo: a.criterios.periodo ? '' : t('chat.emNovembro'),
      recorte: a.criterios.recorte ? '' : t('chat.compMesAnterior'),
    });
  }
  const palavras = new Set(base.toLowerCase().split(/\W+/).filter((w) => w.length > 3));
  const melhor = pares.map((p) => ({ p, n: p.ruim.toLowerCase().split(/\W+/).filter((w) => palavras.has(w)).length + p.bom.toLowerCase().split(/\W+/).filter((w) => palavras.has(w)).length }))
    .sort((x, y) => y.n - x.n)[0];
  return melhor && melhor.n > 0 ? melhor.p.bom : exemplo;
}
