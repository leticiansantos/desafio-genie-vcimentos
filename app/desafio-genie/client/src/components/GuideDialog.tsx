import { Link } from 'react-router';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@databricks/appkit-ui/react';
import { MousePointerClick } from 'lucide-react';
import type { Guide } from '../lib/guides';
import { useIdioma } from '../i18n';

/** The short how-to of a page, opened from the help button at the top. */
export function GuideDialog({ guide, open, onOpenChange, onTour }: { guide: Guide; open: boolean; onOpenChange: (open: boolean) => void; onTour?: () => void }) {
  const { t } = useIdioma();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="eyebrow eyebrow-brand">{t('tours.guia.rotulo')}</div>
          <DialogTitle className="font-display text-xl">{guide.title}</DialogTitle>
          <DialogDescription>{guide.intro}</DialogDescription>
        </DialogHeader>
        <ol className="space-y-3 text-sm">
          {guide.steps.map((step, i) => (
            <li key={step} className="flex gap-3">
              <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-xs font-semibold text-[var(--brand)] tnum">{i + 1}</span>
              <span className="leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
        <div className="flex items-center justify-between border-t pt-3 text-sm">
          <Link to="/faq" onClick={() => onOpenChange(false)} className="text-[var(--brand)] hover:underline">{t('geral.nav.faq')}</Link>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => onOpenChange(false)}>{t('geral.fechar')}</Button>
            {onTour && <Button size="sm" onClick={onTour}><MousePointerClick className="size-4" />{t('tours.guia.mostrarTela')}</Button>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
