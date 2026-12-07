import { History } from 'lucide-react';
import { localeAtual, useIdioma } from '../i18n';

export interface ItemHistorico { responseId: string; pergunta: string; modo: string; criadoEm: string }

/** The person's last questions, closed by default, only the questions: a click asks again (in the mode it was asked). */
export function HistoricoPerguntas({ itens, onPerguntar, ocupado }: { itens: ItemHistorico[]; onPerguntar: (q: string, modo: string) => void; ocupado: boolean }) {
  const { t } = useIdioma();
  if (!itens.length) return null;
  return (
    <details className="group rounded-xl border bg-card text-sm">
      <summary className="flex cursor-pointer select-none items-center gap-1.5 px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <History className="size-3.5" />{t('jornada.historico.titulo')} ({itens.length})
      </summary>
      <ul className="space-y-1 border-t px-2 py-2">{itens.map((h) => (
        <li key={h.responseId}>
          <button type="button" disabled={ocupado} onClick={() => onPerguntar(h.pergunta, h.modo)} title={t('jornada.historico.denovo')}
            className="w-full rounded-md px-2 py-1.5 text-left text-[12px] leading-snug hover:bg-muted disabled:opacity-60">
            <span className="line-clamp-2">{h.pergunta}</span>
            <span className="mt-0.5 block text-[10px] text-muted-foreground">
              {h.modo === 'agente' ? t('jornada.agente.modo_agente') : h.modo === 'chat' ? t('jornada.agente.modo_chat') : 'Genie One'} · {new Date(h.criadoEm).toLocaleDateString(localeAtual(), { day: '2-digit', month: 'short' })}
            </span>
          </button>
        </li>
      ))}</ul>
    </details>
  );
}
