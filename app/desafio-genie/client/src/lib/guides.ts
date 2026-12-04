import { t } from '../i18n';

export interface Guide {
  title: string;
  intro: string;
  steps: string[];
}

/** One guide from its texts: title, intro and the first `n` steps (p1, p2, ...). */
const guia = (chave: string, n: number): Guide => ({
  title: t(`tours.guias.${chave}.titulo`),
  intro: t(`tours.guias.${chave}.intro`),
  steps: Array.from({ length: n }, (_, i) => t(`tours.guias.${chave}.p${i + 1}`)),
});

/** Short how-to of each page, opened from the "?" button in the header. Read at render time (follows the language). */
export function guias(): Record<string, Guide> {
  return {
    '/': guia('inicio', 5),
    '/missoes': guia('missoes', 4),
    '/comunidade': guia('comunidade', 4),
    '/conquistas': guia('conquistas', 3),
    '/pitch': guia('pitch', 6),
    '/aprenda': guia('aprenda', 4),
    '/sobre': guia('sobre', 3),
    '/faq': guia('faq', 2),
    '/placar': guia('placar', 3),
    '/embaixadores': guia('embaixadores', 11),
  };
}

export const guiaDe = (path: string): Guide => {
  const todas = guias();
  return todas[path === '/conquistas' ? '/placar' : path] ?? todas['/'];
};
