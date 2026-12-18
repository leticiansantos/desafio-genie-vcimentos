import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getJson, hojeParam, MeSchema, type Me } from '../api';
import { jaViu, marcarVisto } from './jornada';
import { aplicarIdioma, definirGlobais, useIdioma, type Idioma } from '../i18n';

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
  /** Language of the person (pt, en, es): from the account, else this computer, else the browser. */
  idioma: Idioma;
  trocarIdioma: (l: Idioma) => void;
}

const Ctx = createContext<MeState>({ me: null, erro: null, recarregar: () => {}, tour: false, abrirTour: () => {}, fecharTour: () => {}, tourTela: null, abrirTourTela: () => {}, fecharTourTela: () => {}, idioma: 'pt', trocarIdioma: () => {} });

/** One /api/me for the whole app: the header, the bottom navigation and the pages read the same person. */
export function MeProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // ?tour=1 opens the tour directly (link for invitations: "veja como funciona").
  const [manual, setManual] = useState(() => new URLSearchParams(window.location.search).has('tour'));
  const [fechado, setFechado] = useState(false);
  // Only the newest /api/me answer counts: a slow older one must not undo a step or the language just chosen.
  const sequencia = useRef(0);
  const recarregar = useCallback(() => {
    const n = ++sequencia.current;
    getJson('/api/me' + hojeParam(), MeSchema)
      .then((m) => { if (n !== sequencia.current) return; if (m.textosMarca) definirGlobais(m.textosMarca as Record<Idioma, Record<string, string>>); setMe(m); setErro(null); })
      .catch((e: Error) => { if (n === sequencia.current) setErro(e.message); });
  }, []);
  useEffect(recarregar, [recarregar]);
  // Re-render on language change; the choice saved in the account wins over this computer's.
  const { idioma } = useIdioma();
  const salvo = me?.idioma ?? null;
  // Mission and operation texts come from the server in the language of the request: fetch again when it changes.
  useEffect(() => { if (salvo && aplicarIdioma(salvo)) recarregar(); }, [salvo, recarregar]);
  const trocarIdioma = useCallback((l: Idioma) => {
    const mudou = aplicarIdioma(l);
    setMe((m) => (m ? { ...m, idioma: l } : m));
    void fetch('/api/me/idioma' + hojeParam(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idioma: l }) }).then(() => { if (mudou) recarregar(); });
  }, [recarregar]);
  // Customer accent chosen by the ambassadors: replaces the lava default everywhere --cliente is used.
  const cor = me?.corDestaque ?? null;
  const jornadaDados = me?.jornada === 'dados';
  useEffect(() => {
    const s = document.documentElement.style;
    const escuro = window.matchMedia('(prefers-color-scheme: dark)');
    const aplicar = () => {
      // A dark company colour (e.g. navy) disappears on the dark theme: text, borders and rings use a light tint of it there,
      // and solid fills keep the real colour (--brand-solid, see index.css), so white text on them stays readable.
      const destaque = cor && escuro.matches ? `color-mix(in oklch, ${cor} 40%, white)` : cor;
      if (cor) { s.setProperty('--cliente', cor); s.setProperty('--cliente-soft', `color-mix(in oklch, ${cor} 14%, var(--card))`); }
      else { s.removeProperty('--cliente'); s.removeProperty('--cliente-soft'); }
      // "Seus dados" journey: the company colour is the accent of the whole app (links, badges, highlights).
      if (cor && destaque && jornadaDados) {
        s.setProperty('--brand', destaque); s.setProperty('--brand-solid', cor);
        s.setProperty('--brand-soft', `color-mix(in oklch, ${cor} ${escuro.matches ? 35 : 12}%, var(--card))`);
      } else { s.removeProperty('--brand'); s.removeProperty('--brand-solid'); s.removeProperty('--brand-soft'); }
    };
    aplicar();
    escuro.addEventListener('change', aplicar);
    return () => escuro.removeEventListener('change', aplicar);
  }, [cor, jornadaDados]);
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
  const value = useMemo(() => ({ me, erro, recarregar, tour, abrirTour, fecharTour, tourTela, abrirTourTela, fecharTourTela, idioma, trocarIdioma }),
    [me, erro, recarregar, tour, abrirTour, fecharTour, tourTela, abrirTourTela, fecharTourTela, idioma, trocarIdioma]);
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
