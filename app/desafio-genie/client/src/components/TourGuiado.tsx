import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@databricks/appkit-ui/react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import type { Me } from '../api';
import { tourDe } from '../lib/tours';
import { useIdioma } from '../i18n';

interface Caixa { top: number; left: number; width: number; height: number }

/** First element marked with data-tour="alvo" that is on screen (the header and the bottom bar share keys). */
function achar(alvo: string): HTMLElement | null {
  const els = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${alvo}"]`));
  return els.find((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }) ?? null;
}

/**
 * On-screen tour: darkens the page, cuts a hole around the real element and explains it in a balloon.
 * Steps whose element is not on the page (phone layout, another state) are skipped.
 */
export function TourGuiado({ chave, me, onClose }: { chave: string; me: Me; onClose: () => void }) {
  const { t } = useIdioma();
  // Frozen when the tour opens: a reload of /api/me in the middle does not reshuffle the steps.
  // Only the stops that are on this screen now, so the counter ("2 de 5") matches what the person sees.
  const [passos] = useState(() => { const todos = tourDe(chave, me); const aqui = todos.filter((p) => achar(p.alvo)); return aqui.length ? aqui : todos; });
  const [i, setI] = useState(0);
  const [caixa, setCaixa] = useState<Caixa | null>(null);
  const [dir, setDir] = useState<1 | -1>(1);
  const balao = useRef<HTMLDivElement>(null);
  const passo = passos[i];

  // Find the element of the step (after the page settles), scroll it into view and follow scroll and resize.
  useEffect(() => {
    if (!passo) { onClose(); return; }
    let el: HTMLElement | null = null;
    let raf = 0;
    const medir = () => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      setCaixa({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    const seguir = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(medir); };
    const t = window.setTimeout(() => {
      el = achar(passo.alvo);
      if (!el) {
        const prox = i + dir;
        if (prox < 0 || prox >= passos.length) onClose(); else setI(prox);
        return;
      }
      el.scrollIntoView({ behavior: 'smooth', block: el.getBoundingClientRect().height > window.innerHeight * 0.6 ? 'start' : 'center' });
      // Smooth scrolling moves the element for a while: measure a few times, then on every scroll.
      [0, 150, 350, 600].forEach((d) => window.setTimeout(seguir, d));
      window.setTimeout(() => balao.current?.focus(), 380);
    }, i === 0 ? 350 : 60);
    window.addEventListener('scroll', seguir, true);
    window.addEventListener('resize', seguir);
    return () => { window.clearTimeout(t); cancelAnimationFrame(raf); window.removeEventListener('scroll', seguir, true); window.removeEventListener('resize', seguir); };
  }, [passo, i, dir, passos.length, onClose]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') { setDir(1); setI((x) => x + 1); }
      if (e.key === 'ArrowLeft') { setDir(-1); setI((x) => Math.max(0, x - 1)); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  if (!passo) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const largura = Math.min(360, vw - 24);
  const pad = 6;
  const furo = caixa && {
    top: Math.max(4, caixa.top - pad), left: Math.max(4, caixa.left - pad),
    width: Math.min(vw - 8, caixa.width + pad * 2), height: Math.min(vh - 8, caixa.height + pad * 2),
  };
  // Balloon below the element, or above it, or fixed at the bottom when the element fills the screen.
  const altoBalao = 190;
  const rodape = vw < 1024 ? 84 : 16;
  let pos: CSSProperties = { left: (vw - largura) / 2, bottom: rodape };
  if (furo) {
    const left = Math.min(Math.max(12, furo.left + furo.width / 2 - largura / 2), vw - largura - 12);
    if (furo.top + furo.height + altoBalao + 12 < vh - rodape) pos = { left, top: furo.top + furo.height + 10 };
    else if (furo.top > altoBalao + 70) pos = { left, top: furo.top - altoBalao - 10 };
  }
  const ultimo = i >= passos.length - 1;

  return createPortal(
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-labelledby="tour-titulo">
      {/* Blocks clicks on the page while the tour is open; the hole is only visual. */}
      <div className="absolute inset-0" onClick={() => undefined} aria-hidden />
      {furo ? (
        <div className="pointer-events-none absolute rounded-xl ring-2 ring-[var(--brand)] transition-all duration-300 ease-out"
          style={{ ...furo, boxShadow: '0 0 0 9999px rgb(15 23 42 / 0.58)' }} aria-hidden />
      ) : <div className="absolute inset-0 bg-slate-900/60" aria-hidden />}
      <div ref={balao} tabIndex={-1} className="absolute rounded-xl border bg-card p-4 shadow-xl outline-none transition-all duration-300 ease-out" style={{ ...pos, width: largura }}>
        <div className="flex items-start justify-between gap-2">
          <div className="eyebrow eyebrow-brand tnum">{t('tours.passo', { atual: i + 1, total: passos.length })}</div>
          <button type="button" onClick={onClose} className="-mr-1 -mt-1 rounded-md p-1 text-muted-foreground hover:bg-muted" aria-label={t('tours.fechar')}><X className="size-4" /></button>
        </div>
        <div id="tour-titulo" className="mt-1 font-display text-base leading-snug">{passo.titulo}</div>
        <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{passo.texto}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex gap-1" aria-hidden>{passos.map((p, j) => <span key={p.alvo} className={`h-1.5 rounded-full transition-all ${j === i ? 'w-5 bg-[var(--brand)]' : 'w-1.5 bg-[var(--input)]'}`} />)}</div>
          <div className="flex gap-1.5">
            {i > 0 ? <Button size="sm" variant="ghost" onClick={() => { setDir(-1); setI(i - 1); }}><ArrowLeft className="size-4" />{t('tours.voltar')}</Button>
              : <Button size="sm" variant="ghost" onClick={onClose}>{t('tours.pular')}</Button>}
            <Button size="sm" onClick={() => { if (ultimo) onClose(); else { setDir(1); setI(i + 1); } }}>{ultimo ? t('tours.entendi') : <>{t('tours.proximo')} <ArrowRight className="size-4" /></>}</Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
