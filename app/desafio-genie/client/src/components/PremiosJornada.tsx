import { useState } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@databricks/appkit-ui/react';
import { GraduationCap, Shirt, ZoomIn } from 'lucide-react';
import { useIdioma } from '../i18n';
import { useMe } from '../lib/me';

type Premio = 'camiseta' | 'mochila' | 'garrafa' | 'curso';
const PREMIOS: Premio[] = ['camiseta', 'mochila', 'garrafa', 'curso'];

function usePremio(premio: Premio) {
  const { t } = useIdioma();
  const { me } = useMe();
  const src = premio === 'camiseta' ? (me?.fotoCamisetaUrl ?? null) : premio === 'mochila' ? '/premios/mochila.jpg' : premio === 'garrafa' ? '/premios/garrafa.jpg' : null;
  return { src, titulo: t(`jornada.premios.${premio}`), texto: t(`jornada.premios.${premio}Texto`), alt: premio === 'camiseta' ? t('jornada.premios.alt') : t(`jornada.premios.${premio}`),
    Icone: premio === 'curso' ? GraduationCap : Shirt, ampliar: t('jornada.premios.ampliar') };
}

function Zoom({ premio, aberta, setAberta }: { premio: Premio; aberta: boolean; setAberta: (v: boolean) => void }) {
  const { src, titulo, texto, alt, Icone } = usePremio(premio);
  return (
    <Dialog open={aberta} onOpenChange={setAberta}>
      <DialogContent className="sm:max-w-md p-3">
        <DialogTitle className="px-1 text-base">{titulo}</DialogTitle>
        {src ? <img src={src} alt={alt} className="w-full rounded-md bg-white object-contain p-4" />
          : <div className="flex aspect-video items-center justify-center rounded-md bg-[var(--brand-soft)]"><Icone className="size-20 text-[var(--brand)]" /></div>}
        <p className="px-1 text-sm text-muted-foreground">{texto}</p>
      </DialogContent>
    </Dialog>
  );
}

/** Photo (or icon) of a prize as a thumbnail that opens large on click. The T-shirt photo comes with the install (company brand). */
export function FotoPremio({ premio, className = 'size-14' }: { premio: Premio; className?: string }) {
  const { src, titulo, alt, Icone, ampliar } = usePremio(premio);
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button type="button" onClick={(e) => { e.stopPropagation(); e.preventDefault(); setAberta(true); }} aria-label={`${titulo}: ${ampliar}`} title={`${titulo} · ${ampliar}`}
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white hover:ring-2 hover:ring-[var(--brand)]/30 focus-visible:ring-2 focus-visible:ring-[var(--brand)] ${className}`}>
        {src ? <img src={src} alt={alt} loading="lazy" className="size-full object-contain p-0.5" /> : <Icone className="size-1/2 text-[var(--brand)]" />}
      </button>
      <Zoom premio={premio} aberta={aberta} setAberta={setAberta} />
    </>
  );
}
/** Kept for the sign-up form: the T-shirt thumbnail. */
export const FotoCamiseta = ({ className }: { className?: string }) => <FotoPremio premio="camiseta" className={className} />;

/** One prize card: the whole photo opens the zoom (magnifier in the corner), the badge says who wins it. */
function CartaoPremio({ premio, compacto }: { premio: Premio; compacto: boolean }) {
  const { t } = useIdioma();
  const { src, titulo, texto, alt, Icone, ampliar } = usePremio(premio);
  const [aberta, setAberta] = useState(false);
  const top200 = premio === 'camiseta';
  return (
    <figure className="flex h-full flex-col overflow-hidden rounded-xl border bg-card">
      <button type="button" onClick={() => setAberta(true)} aria-label={`${titulo}: ${ampliar}`} className="group relative block aspect-square bg-white focus-visible:outline-2 focus-visible:outline-[var(--brand)]">
        {src ? <img src={src} alt={alt} loading="lazy" className={`absolute inset-0 size-full object-contain ${compacto ? 'p-3 pt-8' : 'p-4 pt-9'}`} />
          : <span className="absolute inset-0 flex items-center justify-center"><Icone className={`${compacto ? 'size-12' : 'size-16'} text-[var(--brand)]`} /></span>}
        <span className={`absolute left-2 top-2 rounded-full px-2.5 py-0.5 text-xs font-semibold ${top200 ? 'bg-[var(--brand)] text-white' : 'bg-foreground text-background'}`}>{t(top200 ? 'jornada.premios.top200' : 'jornada.premios.top10')}</span>
        <span className="absolute bottom-2 right-2 rounded-full bg-background/90 p-1.5 shadow-sm opacity-80 group-hover:opacity-100"><ZoomIn className="size-3.5" /></span>
      </button>
      <figcaption className={`flex-1 border-t ${compacto ? 'p-2.5 text-xs' : 'p-3 text-sm'}`}><b className="block leading-snug">{titulo}</b><span className="text-muted-foreground">{texto}</span></figcaption>
      <Zoom premio={premio} aberta={aberta} setAberta={setAberta} />
    </figure>
  );
}

/**
 * Prizes of the "Seus dados" journey in four equal cards (2x2 when compact): the T-shirt for the top 200 of the pitch ranking
 * and, for the top 10, also the Databricks backpack, the thermal bottle and the 4-hour course.
 */
export function PremiosJornada({ compacto = false }: { compacto?: boolean }) {
  return <div className={`grid grid-cols-2 gap-3 ${compacto ? '' : 'md:grid-cols-4'}`}>{PREMIOS.map((p) => <CartaoPremio key={p} premio={p} compacto={compacto} />)}</div>;
}
