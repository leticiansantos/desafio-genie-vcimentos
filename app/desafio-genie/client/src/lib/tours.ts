import type { Me } from '../api';
import { passosDaMissao } from './jornada';
import { t } from '../i18n';

/** One stop of an on-screen tour: the element marked with data-tour="alvo" gets the spotlight. */
export interface TourPasso { alvo: string; titulo: string; texto: string }

/** Title and text of a tour step, from the tours texts (read at call time, so it follows the language). */
const passo = (alvo: string, grupo: string, id: string): TourPasso => ({
  alvo,
  titulo: t(`tours.${grupo}.${id}.titulo`),
  texto: t(`tours.${grupo}.${id}.texto`),
});

/** Mission steps that have a tip (keys of tours.passos). */
const DICAS = ['pergunta', 'quiz', 'tarefa', 'ideia', 'treino', 'pitch', 'genieone'];

/** Tours by key. "missao-M3" is built from the steps of that mission. */
export function tourDe(chave: string, me: Me): TourPasso[] {
  if (chave === 'app') return [
    passo('proximo-passo', 'app', 'proximoPasso'),
    passo('missao-da-vez', 'app', 'missaoDaVez'),
    passo('chat', 'app', 'chat'),
    passo('kpis', 'app', 'kpis'),
    passo('nav', 'app', 'nav'),
    passo('ajuda', 'app', 'ajuda'),
    passo('menu-pessoa', 'app', 'menuPessoa'),
  ];
  if (chave.startsWith('missao-')) {
    const m = me.missoes.find((x) => `missao-${x.codigo}` === chave);
    if (!m) return [];
    return [
      { alvo: 'missao-da-vez', titulo: `${m.codigo} · ${m.titulo}`, texto: t('tours.missao.texto', { data: m.fecha.split('-').reverse().slice(0, 2).join('/') }) },
      ...passosDaMissao(me, m).filter((p) => !p.feito).map((p) => ({ alvo: `passo-${p.id}`, titulo: p.titulo, texto: DICAS.includes(p.id) ? t(`tours.passos.${p.id}`) : '' })),
    ];
  }
  if (chave === 'missoes') return [
    passo('missoes-progresso', 'missoes', 'progresso'),
    passo('missoes-lista', 'missoes', 'lista'),
    passo('missoes-calendario', 'missoes', 'calendario'),
  ];
  if (chave === 'pitch') return [
    passo('pitch-modo', 'pitch', 'modo'),
    passo('pitch-preparar', 'pitch', 'preparar'),
    passo('pitch-palco', 'pitch', 'palco'),
    passo('pitch-iniciar', 'pitch', 'iniciar'),
    passo('pitch-rubrica', 'pitch', 'rubrica'),
  ];
  if (chave === 'embaixador') return [
    passo('aba-hoje', 'embaixador', 'hoje'),
    passo('abas', 'embaixador', 'abas'),
    passo('aba-uso', 'embaixador', 'uso'),
    passo('aba-perfis', 'embaixador', 'perfis'),
    passo('aba-calendario', 'embaixador', 'calendario'),
    passo('aba-personalizacao', 'embaixador', 'personalizacao'),
  ];
  return [];
}

/** Tour shown by "Mostrar na tela" in the page guide. */
export function tourDaPagina(path: string, me: Me | null): string | null {
  if (path === '/') return me?.participante?.registrado ? 'app' : null;
  if (path === '/missoes') return 'missoes';
  if (path === '/pitch') return 'pitch';
  if (path === '/embaixadores') return me?.embaixador ? 'embaixador' : null;
  return null;
}
