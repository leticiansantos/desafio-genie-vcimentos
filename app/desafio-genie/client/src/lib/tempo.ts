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

const FUSO_PROGRAMA = 'America/Sao_Paulo';
/** "dd/mm hh:mm" in Brasília time (the server sends ISO 8601 UTC); empty when the value is missing or invalid. */
export function fmtAlcancou(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO_PROGRAMA, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month} ${p.hour}:${p.minute}`;
}
