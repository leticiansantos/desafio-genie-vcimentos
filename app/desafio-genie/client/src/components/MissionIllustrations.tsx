import { Bell, Lightbulb, Mic, Monitor, Search, Smartphone } from 'lucide-react';
import { useMe } from '../lib/me';
import { useIdioma } from '../i18n';

export type Ilustracao = 'chat' | 'quiz' | 'genieone' | 'celular' | 'ideia' | 'pitch';

/** Small mock of what the person will see when doing the step. Pure markup on the app tokens, no images. */
export function MissionIllustration({ tipo }: { tipo: Ilustracao }) {
  const { t } = useIdioma();
  const { me } = useMe();
  const frame = 'w-full max-w-60 rounded-lg border bg-card p-2.5 text-[10px] leading-snug shadow-sm select-none';
  switch (tipo) {
    case 'chat':
      return (
        <div className={frame} aria-hidden>
          <div className="flex items-center gap-1 mb-2 text-muted-foreground"><img src="/brand/genie.svg" alt="" className="size-3" />{t('missao.ilAssistente')}</div>
          <div className="ml-auto w-fit max-w-[85%] rounded-lg rounded-br-sm bg-[var(--brand)] px-2 py-1 text-white">{me?.operacao.perguntaExemplo ?? t('missao.ilPergunta')}</div>
          <div className="mt-1.5 w-[88%] rounded-lg rounded-bl-sm bg-muted px-2 py-1.5">
            {me?.operacao.linhaExemplo ?? 'Linha 1'}, {me?.operacao.ilustracao ?? t('missao.ilIlustracao')}.
            <div className="mt-1.5 flex items-end gap-1 h-6">{[90, 55, 70, 40, 62].map((h, i) => <span key={`barra-${h}`} className="flex-1 rounded-sm bg-[var(--brand)]" style={{ height: `${h}%`, opacity: i === 0 ? 1 : 0.35 }} />)}</div>
          </div>
        </div>
      );
    case 'quiz':
      return (
        <div className={frame} aria-hidden>
          <div className="font-medium mb-1.5">{t('missao.ilQuiz')}</div>
          {['A', 'B', 'C'].map((letra, i) => (
            <div key={letra} className={`flex items-center gap-1.5 rounded-md px-1.5 py-1 ${i === 1 ? 'bg-[var(--ok-bg)] text-[var(--ok)] font-medium' : ''}`}>
              <span className={`inline-block size-2.5 rounded-full border ${i === 1 ? 'border-[var(--ok)] bg-[var(--ok)]' : 'border-[var(--input)]'}`} />{t('missao.ilOpcao', { letra })}
            </div>
          ))}
          <div className="mt-1.5 text-muted-foreground">{t('missao.ilDica')}</div>
        </div>
      );
    case 'genieone':
      return (
        <div className={frame} aria-hidden>
          <div className="flex items-center gap-1 mb-2"><span className="inline-flex size-3.5 items-center justify-center rounded bg-[var(--lava)] text-[7px] font-bold text-white">D</span><span className="font-medium">Databricks One</span></div>
          <div className="flex items-center gap-1.5 rounded-full border px-2 py-1 text-muted-foreground"><Search className="size-3" />{t('missao.ilBusca')}</div>
          <div className="mt-2 grid grid-cols-2 gap-1">{[t('missao.ilGenies.producao'), t('missao.ilGenies.qualidade')].map((g) => <div key={g} className="rounded-md bg-[var(--brand-soft)] px-1.5 py-1 text-[var(--brand)]">{g}</div>)}</div>
        </div>
      );
    case 'celular':
      return (
        <div className="flex justify-center" aria-hidden>
          <div className="relative w-28 rounded-[18px] border-2 border-foreground/70 bg-card px-2 pt-4 pb-3 text-[9px] leading-snug shadow-sm">
            <span className="absolute left-1/2 top-1.5 h-1 w-8 -translate-x-1/2 rounded-full bg-foreground/30" />
            <div className="rounded-md bg-muted p-1.5">
              <div className="flex items-center gap-1 font-medium"><Bell className="size-2.5 text-[var(--lava)]" />{t('missao.ilNotifTitulo')}</div>
              <div className="mt-0.5 text-muted-foreground">{t('missao.ilNotifTexto')}</div>
            </div>
            <div className="mt-1.5 flex items-center justify-center gap-1 text-muted-foreground"><Smartphone className="size-2.5" />{t('missao.ilApp')}</div>
          </div>
        </div>
      );
    case 'ideia':
      return (
        <div className={frame} aria-hidden>
          <div className="flex items-center gap-1 mb-1.5 font-medium"><Lightbulb className="size-3 text-[var(--warn)]" />{t('missao.ilIdeiaTitulo')}</div>
          {[t('missao.ilIdeia.problema'), t('missao.ilIdeia.pergunta'), t('missao.ilIdeia.resultado')].map((c) => (
            <div key={c} className="mb-1"><div className="text-muted-foreground">{c}</div><div className="h-2 rounded bg-muted" /></div>
          ))}
        </div>
      );
    case 'pitch':
      return (
        <div className={frame} aria-hidden>
          <div className="flex items-center justify-between mb-1.5"><span className="font-medium">{t('missao.ilPitchTitulo')}</span><span className="rounded bg-[var(--warn)] px-1 font-semibold text-white tnum">0:58</span></div>
          <div className="rounded-md border bg-muted p-1.5 text-muted-foreground"><Monitor className="inline size-3 mr-1" />{t('missao.ilTela')}</div>
          <div className="mt-1.5 flex items-center gap-1"><Mic className="size-3 text-[var(--ok)]" /><span className="h-1.5 flex-1 rounded bg-[var(--ok)]/60" /></div>
          <div className="mt-1.5 font-semibold text-[var(--ok)]">{t('missao.ilNota', { nota: 82 })}</div>
        </div>
      );
  }
}
