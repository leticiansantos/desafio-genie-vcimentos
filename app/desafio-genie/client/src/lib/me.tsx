import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getJson, hojeParam, MeSchema, type Me } from '../api';
import { jaViu, marcarVisto } from './jornada';

interface MeState {
  me: Me | null;
  erro: string | null;
  recarregar: () => void;
  /** Welcome tour: opens by itself on the first visit and again from the person's menu. */
  tour: boolean;
  abrirTour: () => void;
  fecharTour: () => void;
  /** On-screen tour (spotlight on the real elements) by key: app, missao-M3, missoes, pitch, embaixador. */
  tourTela: string | null;
  abrirTourTela: (chave: string) => void;
  fecharTourTela: () => void;
}

const Ctx = createContext<MeState>({ me: null, erro: null, recarregar: () => {}, tour: false, abrirTour: () => {}, fecharTour: () => {}, tourTela: null, abrirTourTela: () => {}, fecharTourTela: () => {} });

/** One /api/me for the whole app: the header, the bottom navigation and the pages read the same person. */
export function MeProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // ?tour=1 opens the tour directly (link for invitations: "veja como funciona").
  const [manual, setManual] = useState(() => new URLSearchParams(window.location.search).has('tour'));
  const [fechado, setFechado] = useState(false);
  const recarregar = useCallback(() => {
    getJson('/api/me' + hojeParam(), MeSchema)
      .then((m) => { setMe(m); setErro(null); })
      .catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(recarregar, [recarregar]);
  // Customer accent chosen by the ambassadors: replaces the lava default everywhere --cliente is used.
  const cor = me?.corDestaque ?? null;
  useEffect(() => {
    const s = document.documentElement.style;
    if (cor) { s.setProperty('--cliente', cor); s.setProperty('--cliente-soft', `color-mix(in oklch, ${cor} 14%, var(--card))`); }
    else { s.removeProperty('--cliente'); s.removeProperty('--cliente-soft'); }
  }, [cor]);
  // First visit of someone not registered yet: the tour opens by itself until it is closed once.
  const tour = manual || (!fechado && Boolean(me) && !me?.tourVisto && !me?.participante?.registrado);
  const abrirTour = useCallback(() => setManual(true), []);
  const fecharTour = useCallback(() => {
    setManual(false);
    setFechado(true);
    void fetch('/api/onboarding' + hojeParam(), { method: 'POST' });
  }, []);
  const [tourTela, setTourTela] = useState<string | null>(null);
  const email = me?.email ?? '';
  const abrirTourTela = useCallback((chave: string) => setTourTela(chave), []);
  const fecharTourTela = useCallback(() => {
    setTourTela((atual) => {
      if (atual && email) {
        marcarVisto(email, atual);
        // The app tour already shows the mission of the moment: its own tour waits for the next mission.
        if (atual === 'app') me?.missoes.filter((m) => m.estado === 'aberta').forEach((m) => marcarVisto(email, `missao-${m.codigo}`));
      }
      return null;
    });
  }, [email, me?.missoes]);
  const value = useMemo(() => ({ me, erro, recarregar, tour, abrirTour, fecharTour, tourTela, abrirTourTela, fecharTourTela }),
    [me, erro, recarregar, tour, abrirTour, fecharTour, tourTela, abrirTourTela, fecharTourTela]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useMe = () => useContext(Ctx);

/**
 * Opens an on-screen tour by itself once per person and browser, when the page is ready for it
 * and no other tour (slides or on-screen) is open.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useTourAuto(chave: string | null, pronto: boolean) {
  const { me, tour, tourTela, abrirTourTela } = useMe();
  const email = me?.email ?? '';
  useEffect(() => {
    // A link with an anchor ("Fazer agora" from another page) has a destination: the tour waits for the next visit.
    if (!chave || !pronto || !email || tour || tourTela || window.location.hash || jaViu(email, chave)) return;
    const t = window.setTimeout(() => abrirTourTela(chave), 700);
    return () => window.clearTimeout(t);
  }, [chave, pronto, email, tour, tourTela, abrirTourTela]);
}
