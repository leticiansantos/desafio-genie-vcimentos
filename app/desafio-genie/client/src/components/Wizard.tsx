import { useState, type ReactNode } from 'react';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Spinner } from '@databricks/appkit-ui/react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useIdioma } from '../i18n';

export interface WizardSlide {
  /** Small uppercase label above the title. */
  eyebrow: string;
  title: string;
  description?: string;
  body: ReactNode;
  /** When false, the user cannot move past this slide yet (a required field is missing). */
  ready?: boolean;
}

/**
 * Guided flow in slides: one idea or one small group of fields per slide, progress dots,
 * Back and Next, and a final action. Used for the welcome tour and for the creation flows.
 */
export function Wizard({
  slides,
  onClose,
  onFinish,
  finishLabel,
  busy = false,
  error,
  inicio = 0,
}: {
  slides: WizardSlide[];
  onClose: () => void;
  /** Final action. Omit it when the last slide carries its own actions. */
  onFinish?: () => void;
  finishLabel?: string;
  busy?: boolean;
  error?: string | null;
  /** Slide to start on (0-based). */
  inicio?: number;
}) {
  const { t } = useIdioma();
  const [index, setIndex] = useState(Math.max(0, Math.min(inicio, slides.length - 1)));
  const slide = slides[Math.min(index, slides.length - 1)];
  if (!slide) return null;
  const last = index >= slides.length - 1;
  const ready = slide.ready !== false;

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-4xl max-h-[92vh] flex flex-col gap-0 p-0">
        <DialogHeader className="px-5 sm:px-8 pt-7 sm:pt-8 pb-4 sm:pb-5 text-center sm:text-center">
          <div className="eyebrow eyebrow-brand">{slide.eyebrow}</div>
          <DialogTitle className="font-display text-2xl">{slide.title}</DialogTitle>
          {slide.description && <DialogDescription className="mx-auto max-w-2xl text-[15px] leading-relaxed">{slide.description}</DialogDescription>}
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 pb-5 sm:pb-6">
          <div className="rounded-xl border bg-background p-4 sm:p-6 min-h-56 [&_input]:bg-card [&_textarea]:bg-card [&_button[role=combobox]]:bg-card">{slide.body}</div>
          {error && <p className="mt-3 text-sm text-[var(--bad)]">{error}</p>}
        </div>

        <div className="grid grid-cols-3 items-center border-t px-4 sm:px-8 py-3 sm:py-4">
          <div>
            {index > 0 && (
              <Button variant="ghost" onClick={() => setIndex(index - 1)} disabled={busy}>
                <ArrowLeft className="size-4" /> {t('geral.wizard.voltar')}
              </Button>
            )}
          </div>
          <div className="flex items-center justify-center gap-1.5" role="status" aria-label={t('geral.wizard.passo', { atual: index + 1, total: slides.length })}>
            {slides.map((s, i) => (
              <span key={s.title} className={`h-1.5 rounded-full transition-all ${i === index ? 'w-6 bg-[var(--brand)]' : 'w-1.5 bg-[var(--input)]'}`} />
            ))}
          </div>
          <div className="flex justify-end">
            {!last ? (
              <Button onClick={() => setIndex(index + 1)} disabled={!ready}>
                {t('geral.wizard.proximo')} <ArrowRight className="size-4" />
              </Button>
            ) : onFinish ? (
              <Button onClick={onFinish} disabled={!ready || busy}>
                {busy && <Spinner />} {finishLabel ?? t('geral.wizard.concluir')}
              </Button>
            ) : (
              <Button variant="outline" onClick={onClose}>
                {t('geral.fechar')}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
