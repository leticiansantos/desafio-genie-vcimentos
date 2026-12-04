import { CircleHelp, Flag, GraduationCap, Home, Info, Mic, ShieldCheck, Trophy, Users, type LucideIcon } from 'lucide-react';
import { t } from '../i18n';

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
 * then the community, learning and the program rules. Ambassadors last. Labels are read at render time.
 */
export function nav(): NavItem[] {
  const n = (k: string) => t(`geral.nav.${k}`);
  return [
    { to: '/', label: n('inicio'), icon: Home },
    { to: '/missoes', label: n('missoes'), icon: Flag },
    { to: '/pitch', label: n('pitch'), icon: Mic },
    { to: '/placar', label: n('ranking'), icon: Trophy, tambem: ['/conquistas'] },
    { to: '/comunidade', label: n('comunidade'), icon: Users, noMais: true },
    { to: '/aprenda', label: n('aprenda'), icon: GraduationCap, noMais: true },
    { to: '/sobre', label: n('sobre'), icon: Info, noMais: true },
    { to: '/faq', label: n('faq'), icon: CircleHelp, semTopo: true, noMais: true },
    { to: '/embaixadores', label: n('embaixadores'), icon: ShieldCheck, restrito: true, noMais: true },
  ];
}
