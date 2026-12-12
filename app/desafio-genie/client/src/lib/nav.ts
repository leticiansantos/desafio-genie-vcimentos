import { CircleHelp, Database, Flag, GraduationCap, Home, Info, Mic, ShieldCheck, Trophy, Users, type LucideIcon } from 'lucide-react';
import { t } from '../i18n';
import type { Me } from '../api';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Only for the ambassadors (the server also refuses the data to everyone else). */
  restrito?: boolean;
  /** Not in the desktop header (reached from the "?" button and the About page). */
  semTopo?: boolean;
  /** On phones it goes under "Mais" instead of the bottom bar. */
  noMais?: boolean;
  /** Other paths that highlight this item (pages merged into it). */
  tambem?: string[];
  /** Only in installs with the "Pergunte aos seus dados" experiment (CHAT_DADOS=1). */
  soDados?: boolean;
  /** Which journey shows the item: the M1 to M7 missions, the "Seus dados" journey (JORNADA=dados) or both (default). */
  jornada?: 'missoes' | 'dados';
}

/**
 * Genie Pitch for the person: in the "Seus dados" journey participants get it from the phase 2 date (ambassadors always do).
 * The missions journey has it all along.
 */
export function pitchAberto(me: Me | null): boolean {
  if (!me || me.jornada !== 'dados' || me.embaixador) return true;
  const datas = me.datasJornada;
  return datas !== null && me.hoje >= datas.fase2Inicio;
}

/**
 * Pages in the order of the journey: today's mission, the missions ahead, the final pitch, where you stand,
 * then the community, learning and the program rules. Ambassadors last. Labels are read at render time.
 */
export function nav(jornada: 'missoes' | 'dados' = 'missoes', pitch = true): NavItem[] {
  const n = (k: string) => t(`geral.nav.${k}`);
  const itens: NavItem[] = [
    { to: '/', label: n('inicio'), icon: Home },
    { to: '/missoes', label: n('missoes'), icon: Flag, jornada: 'missoes' },
    { to: '/dados', label: n('meusDados'), icon: Database, jornada: 'dados' },
    { to: '/pitch', label: n('pitch'), icon: Mic },
    { to: '/placar', label: n('ranking'), icon: Trophy, tambem: ['/conquistas'] },
    { to: '/dados', label: n('dados'), icon: Database, soDados: true, jornada: 'missoes' },
    { to: '/comunidade', label: n('comunidade'), icon: Users, noMais: true, jornada: 'missoes' },
    { to: '/aprenda', label: n('aprenda'), icon: GraduationCap, noMais: true },
    { to: '/sobre', label: n('sobre'), icon: Info, noMais: true },
    { to: '/faq', label: n('faq'), icon: CircleHelp, semTopo: true, noMais: true, jornada: 'missoes' },
    { to: '/embaixadores', label: n('embaixadores'), icon: ShieldCheck, restrito: true, noMais: true },
  ];
  return itens.filter((i) => (!i.jornada || i.jornada === jornada) && (pitch || i.to !== '/pitch'));
}
