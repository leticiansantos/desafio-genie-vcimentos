import { Button, Card, CardContent, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@databricks/appkit-ui/react';
import { Check, ExternalLink, Play } from 'lucide-react';
import type { Video } from '../api';
import { linkYoutube, miniatura } from '../lib/youtube';
import { useIdioma } from '../i18n';

/** Card of a short video: thumbnail, level, title, summary and the "watched" toggle. */
export function VideoCard({ v, onAbrir, onVisto }: { v: Video; onAbrir: () => void; onVisto: () => void }) {
  const { t } = useIdioma();
  return (
    <Card className="shadow-none py-0 gap-0 overflow-hidden h-full">
      <button type="button" onClick={onAbrir} className="group relative block w-full aspect-video bg-muted" aria-label={t('aprenda.assistirVideo', { title: v.titulo })}>
        <img src={miniatura(v.id)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
        <span className="absolute inset-0 bg-black/10 group-hover:bg-black/25 transition-colors" />
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 inline-flex size-14 items-center justify-center rounded-full bg-[var(--lava)] text-white shadow-lg group-hover:scale-105 transition-transform">
          <Play className="size-6 fill-current translate-x-0.5" />
        </span>
        {v.minutos && <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-white tnum">{v.minutos} {t('aprenda.min')}</span>}
        {v.visto && <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-[var(--ok)] px-2 py-0.5 text-[11px] font-semibold text-white"><Check className="size-3" />{t('aprenda.assistido')}</span>}
      </button>
      <CardContent className="p-4 flex flex-col gap-2 flex-1">
        <span className={`w-fit rounded-full px-2 py-0.5 text-[11px] font-medium ${v.comecar ? 'bg-[var(--ok-bg)] text-[var(--ok)]' : 'bg-[var(--brand-soft)] text-[var(--brand)]'}`}>{v.nivel}</span>
        <button type="button" onClick={onAbrir} className="text-left font-medium leading-snug hover:underline">{v.titulo}</button>
        <p className="text-sm text-muted-foreground leading-relaxed">{v.resumo}</p>
        <div className="mt-auto pt-2 flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">{t('aprenda.emIngles')}</span>
          <Button size="sm" variant={v.visto ? 'secondary' : 'outline'} onClick={onVisto} aria-pressed={v.visto} className={v.visto ? 'text-[var(--ok)]' : ''}>
            <Check className="size-4" />{v.visto ? t('aprenda.assistidoBotao') : t('aprenda.marcarVisto')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Player in a dialog: the YouTube iframe (privacy-enhanced domain) only loads when it opens.
 * "Abrir no YouTube" is always there, for company networks that block embedded videos.
 */
export function VideoPlayer({ v, onClose, onVisto }: { v: Video | null; onClose: () => void; onVisto: (v: Video) => void }) {
  const { t } = useIdioma();
  return (
    <Dialog open={Boolean(v)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl p-0 gap-0 overflow-hidden [&_[data-slot=dialog-close]]:z-10 [&_[data-slot=dialog-close]]:rounded-full [&_[data-slot=dialog-close]]:bg-black/60 [&_[data-slot=dialog-close]]:p-1 [&_[data-slot=dialog-close]]:text-white [&_[data-slot=dialog-close]]:opacity-90">
        {v && (
          <>
            <div className="aspect-video w-full bg-black">
              <iframe title={v.titulo} src={`https://www.youtube-nocookie.com/embed/${v.id}?rel=0&autoplay=1&cc_load_policy=1`} className="size-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
            </div>
            <DialogHeader className="p-4 sm:p-5 text-left">
              <DialogTitle className="font-display text-lg leading-snug">{v.titulo}</DialogTitle>
              <DialogDescription>{v.resumo}</DialogDescription>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <a href={linkYoutube(v.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-[var(--brand)] hover:underline">
                  <ExternalLink className="size-4" />{t('aprenda.abrirYoutube')}
                </a>
                <Button size="sm" variant={v.visto ? 'secondary' : 'default'} onClick={() => onVisto(v)}><Check className="size-4" />{v.visto ? t('aprenda.assistidoBotao') : t('aprenda.marcarVisto')}</Button>
              </div>
            </DialogHeader>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
