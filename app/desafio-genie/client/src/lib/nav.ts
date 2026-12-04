import { CircleHelp, Flag, GraduationCap, Home, Info, Mic, ShieldCheck, Trophy, Users, type LucideIcon } from 'lucide-react';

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
}

/**
 * Pages in the order of the journey: today's mission, the missions ahead, the final pitch, where you stand,
 * then the community, learning and the program rules. Ambassadors last.
 */
export const NAV: NavItem[] = [
  { to: '/', label: 'Início', icon: Home },
  { to: '/missoes', label: 'Missões', icon: Flag },
  { to: '/pitch', label: 'Genie Pitch', icon: Mic },
  { to: '/placar', label: 'Ranking', icon: Trophy, tambem: ['/conquistas'] },
  { to: '/comunidade', label: 'Comunidade', icon: Users, noMais: true },
  { to: '/aprenda', label: 'Aprenda', icon: GraduationCap, noMais: true },
  { to: '/sobre', label: 'Sobre', icon: Info, noMais: true },
  { to: '/faq', label: 'Perguntas frequentes', icon: CircleHelp, semTopo: true, noMais: true },
  { to: '/embaixadores', label: 'Embaixadores', icon: ShieldCheck, restrito: true, noMais: true },
];
