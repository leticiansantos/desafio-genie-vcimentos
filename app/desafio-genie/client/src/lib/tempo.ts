import { useEffect, useState } from 'react';
import { localeAtual } from '../i18n';

/** Seconds since `desde` (ms), ticking every second while `ativo`; frozen at `ate` when given. */
export function useSegundos(desde: number | null, ativo: boolean, ate?: number | null) {
  const [agora, setAgora] = useState(() => desde ?? 0);
  useEffect(() => { if (!ativo) return; const id = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(id); }, [ativo]);
  if (!desde) return 0;
  return Math.max(0, ((ate ?? agora) - desde) / 1000);
}
export const fmtSeg = (s: number) => s.toLocaleString(localeAtual(), { maximumFractionDigits: s < 10 ? 1 : 0 });
