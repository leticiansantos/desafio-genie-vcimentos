import type { ReactNode } from 'react';
import { Button, Card, CardContent } from '@databricks/appkit-ui/react';
import { iniciais } from '../lib/pessoa';
import { useIdioma } from '../i18n';

/** Page title block: eyebrow, headline, description and actions (same as Process Discovery). */
export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow eyebrow-brand mb-1">{eyebrow}</div>}
        <h1 className="font-display text-[1.75rem] leading-tight text-foreground">{title}</h1>
        {description && <p className="text-sm text-muted-foreground mt-1 max-w-2xl">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** App brand: the Databricks mark next to the app name. */
export function AppBrand({ compact = false }: { compact?: boolean }) {
  const { idioma } = useIdioma();
  return (
    <span className="flex items-center gap-2 min-w-0">
      <img src="/brand/databricks-mark.svg" alt="Databricks" width={20} height={22} className="shrink-0" />
      {!compact && <span className="truncate text-[15px] font-semibold tracking-tight">{idioma === 'pt' ? 'Desafio +IA' : idioma === 'es' ? 'Desafío +AI' : '+AI Challenge'}</span>}
    </span>
  );
}

/** KPI tile: uppercase label, large value with unit, a note on where the number comes from and an optional progress bar. */
export function Kpi({ label, value, unit, note, progress, accent = false }: { label: string; value: string; unit?: string; note?: ReactNode; progress?: number; accent?: boolean }) {
  return (
    <Card className={`py-0 gap-0 shadow-none ${accent ? 'border-[var(--brand)] bg-[var(--brand-soft)]' : ''}`}>
      <CardContent className="p-3.5 sm:p-5">
        <div className="eyebrow truncate">{label}</div>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className={`text-[1.5rem] sm:text-[2rem] leading-none font-semibold tracking-tight tnum ${accent ? 'text-[var(--brand)]' : 'text-foreground'}`}>{value}</span>
          {unit && <span className="text-xs sm:text-sm text-muted-foreground">{unit}</span>}
        </div>
        {progress !== undefined && (
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-[var(--ok)] transition-[width]" style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
          </div>
        )}
        {note && <div className="hidden sm:block text-xs text-muted-foreground mt-2">{note}</div>}
      </CardContent>
    </Card>
  );
}

/** Customer mark for co-branding: uploaded logo, or initials when there is none. */
export function ClientMark({ name, logo, logoEscuro, size = 32, largo = false }: { name: string; logo?: string | null; logoEscuro?: string | null; size?: number; largo?: boolean }) {
  // Wide company logos (word marks) keep their proportion instead of being squeezed into a square. On the dark theme the
  // install's dark version is used (e.g. the white word mark); without one, the logo sits on a white chip.
  if (logo && largo) return (
    <picture className="shrink-0">
      {logoEscuro && <source srcSet={logoEscuro} media="(prefers-color-scheme: dark)" />}
      <img src={logo} alt={name} className={`object-contain ${logoEscuro ? '' : 'dark:rounded-md dark:bg-white dark:px-1.5 dark:py-0.5'}`} style={{ height: size * 0.85, width: 'auto', maxWidth: size * 4.5, boxSizing: 'content-box' }} />
    </picture>
  );
  if (logo) {
    return <img src={logo} alt={name} className="rounded-md object-contain bg-white border border-border shrink-0" style={{ width: size, height: size, padding: Math.round(size / 10) }} />;
  }
  return (
    <span className="inline-flex items-center justify-center rounded-md bg-[var(--cliente)] text-white font-semibold shrink-0" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>
      {iniciais(name)}
    </span>
  );
}

/** Round avatar with the person's initials. */
export function PersonMark({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <span className="inline-flex items-center justify-center rounded-full bg-[var(--brand-soft)] text-[var(--brand)] font-semibold shrink-0 tnum" style={{ width: size, height: size, fontSize: size * 0.4 }} aria-hidden>
      {iniciais(name)}
    </span>
  );
}

/** A list or detail that could not be loaded. It must never look like "there is nothing here". */
export function LoadError({ what, onRetry }: { what: string; onRetry?: () => void }) {
  const { t } = useIdioma();
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-[var(--bad)]" role="alert">
      <span>{what}</span>
      {onRetry && <Button size="sm" variant="outline" className="h-7" onClick={onRetry}>{t('geral.tentarNovamente')}</Button>}
    </p>
  );
}

/** Section title inside a page. */
export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 mb-2">
      <h2 className="font-display text-lg text-foreground">{children}</h2>
      {aside}
    </div>
  );
}
