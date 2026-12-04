import { forwardRef } from 'react';
import {
  Flame, Lightbulb, Lock, Medal, MessageCircleQuestion, Mic, PlayCircle, Smartphone, Snowflake, Star, Target, Trophy, type LucideIcon,
} from 'lucide-react';

const ICONES: Record<string, LucideIcon> = {
  message: MessageCircleQuestion, target: Target, phone: Smartphone, flame: Flame, snow: Snowflake,
  bulb: Lightbulb, star: Star, mic: Mic, trophy: Trophy, medal: Medal, play: PlayCircle,
};

const CORES: Record<string, { forte: string; suave: string }> = {
  brand: { forte: 'var(--brand)', suave: 'var(--brand-soft)' },
  ok: { forte: 'var(--ok)', suave: 'var(--ok-bg)' },
  warn: { forte: 'var(--warn)', suave: 'var(--warn-bg)' },
  lava: { forte: 'var(--lava)', suave: 'var(--lava-soft)' },
};

const HEX = 'M50 3 L91 26.5 L91 73.5 L50 97 L9 73.5 L9 26.5 Z';

/** Hexagonal badge drawn in SVG with the theme colours: coloured when earned, grey with a lock when not. */
export const BadgeMark = forwardRef<SVGSVGElement, { icone: string; cor: string; ganho: boolean; size?: number }>(function BadgeMark({ icone, cor, ganho, size = 88 }, ref) {
  const Icon = ICONES[icone] ?? Medal;
  const c = ganho ? (CORES[cor] ?? CORES.brand) : { forte: 'var(--muted-foreground)', suave: 'var(--muted)' };
  return (
    <svg ref={ref} viewBox="0 0 100 100" width={size} height={size} role="img" aria-hidden className={ganho ? '' : 'opacity-70'}>
      <path d={HEX} fill={c.suave} stroke={c.forte} strokeWidth={ganho ? 4 : 2.5} strokeLinejoin="round" />
      <path d="M50 13 L82 31.5 L82 68.5 L50 87 L18 68.5 L18 31.5 Z" fill="none" stroke={c.forte} strokeOpacity={0.25} strokeWidth={1.5} strokeLinejoin="round" />
      <Icon x={30} y={30} width={40} height={40} color={c.forte} strokeWidth={1.75} />
      {!ganho && (
        <g>
          <circle cx={76} cy={76} r={13} fill="var(--card)" stroke="var(--border)" strokeWidth={2} />
          <Lock x={69} y={69} width={14} height={14} color="var(--muted-foreground)" strokeWidth={2.25} />
        </g>
      )}
    </svg>
  );
});
