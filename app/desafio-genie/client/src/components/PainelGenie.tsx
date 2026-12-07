import type { ReactNode } from 'react';
import { Card, CardContent } from '@databricks/appkit-ui/react';
import { CheckCircle2, ExternalLink, Lock, MessageSquareText } from 'lucide-react';
import { useIdioma } from '../i18n';

export interface InfoAgente { titulo: string; descricao: string; selos: string[]; url?: string | null; curta?: string }

/**
 * Chat header: who answers (icon, name, one short line), that it runs with the person's login and the link to Databricks, next
 * to the conversation actions. Replaces the info card that used to sit at the bottom of the side column.
 */
export function CabecalhoChat({ info, direita, abaixo }: { info: InfoAgente; direita?: ReactNode; abaixo?: ReactNode }) {
  const { t } = useIdioma();
  return (
    <div className="space-y-2 border-b px-3 py-2.5 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-[var(--brand-soft)]"><img src="/brand/genie.svg" alt="" width={16} height={16} /></span>
        <div className="min-w-0 flex-1 basis-[calc(100%-2.5rem)] sm:basis-auto">
          <div className="font-medium leading-tight">{info.titulo}</div>
          <div className="text-xs leading-snug text-muted-foreground sm:truncate" title={info.descricao}>{info.curta ?? info.descricao}</div>
        </div>
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" title={t('jornada.painel.login')}><Lock className="size-3" />{t('jornada.painel.comLogin')}</span>
        {info.url && <a href={info.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-[var(--brand)] hover:underline">{t('jornada.painel.abrir')}<ExternalLink className="size-3" /></a>}
        {direita}
      </div>
      {abaixo}
    </div>
  );
}

/**
 * Layout of a Genie chat (Genie One or a Genie Agent): the conversation on the left and, on the right, what the agent is and the
 * example questions, always visible (even after the first question) and marked when already asked. On mobile the column goes below.
 */
export function PainelGenie({ sugestoes, feitas, onSugestao, ocupado, topo, historico, extra, grupo, children }: {
  info?: InfoAgente; sugestoes: string[]; feitas: Set<string>; onSugestao: (q: string) => void; ocupado: boolean; topo?: ReactNode; historico?: ReactNode; extra?: ReactNode;
  /** A second group of examples in the same card (e.g. "From your SharePoint"). */
  grupo?: { titulo: string; perguntas: string[]; cta?: ReactNode } | null; children: ReactNode;
}) {
  const { t } = useIdioma();
  const botao = (q: string) => {
              const feita = feitas.has(q);
              return (
                <li key={q}>
                  <button type="button" disabled={ocupado} onClick={() => onSugestao(q)}
                    className={`group flex w-full items-start gap-2 rounded-md border px-2.5 py-2 text-left text-[13px] leading-snug transition-colors hover:border-[var(--brand)]/60 hover:bg-[var(--brand-soft)]/40 disabled:opacity-60 ${feita ? 'bg-muted/40 text-muted-foreground' : 'bg-card'}`}>
                    {feita ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-[var(--ok)]" /> : <MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-[var(--brand)]" />}
                    <span>{q}</span>
                  </button>
                </li>
              );
            };
  return (
    <div className="space-y-3">
    {topo}
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-3">{children}</div>
      <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
        {(sugestoes.length > 0 || Boolean(grupo)) && (
          <Card className="py-0 gap-0 shadow-none"><CardContent className="px-4 py-4 space-y-2">
            {sugestoes.length > 0 && <><div className="eyebrow text-muted-foreground">{t('jornada.painel.experimente')}</div>
            <ul className="space-y-1.5">{sugestoes.map(botao)}</ul></>}
            {grupo && <><div className={`eyebrow text-muted-foreground ${sugestoes.length ? 'pt-2' : ''}`}>{grupo.titulo}</div>
            {grupo.perguntas.length > 0 && <ul className="space-y-1.5">{grupo.perguntas.map(botao)}</ul>}{grupo.cta}</>}
          </CardContent></Card>
        )}
        {extra}
        {historico}
      </aside>
    </div>
    </div>
  );
}
