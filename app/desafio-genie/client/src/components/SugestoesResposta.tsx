import { useEffect, useState } from 'react';
import { CornerDownRight } from 'lucide-react';
import { idiomaAtual, useIdioma } from '../i18n';

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Up to 3 follow-up chips under the LAST finished answer, right above the input. `prontas` are Genie's own suggestions (Chat
 * mode); without them the app asks a small model (/api/sugestoes, the person's login). Questions already asked or already in
 * the side column (`evitar`) are dropped, so nothing repeats on screen.
 */
export function SugestoesResposta({ pergunta, resposta, tabelas = [], prontas, evitar = [], onPerguntar }: {
  pergunta: string; resposta: string; tabelas?: string[]; prontas?: string[]; evitar?: string[]; onPerguntar: (q: string) => void;
}) {
  const { t } = useIdioma();
  const [geradas, setGeradas] = useState<string[] | null>(prontas ? [] : null);
  useEffect(() => {
    if (prontas) return;
    let vivo = true;
    fetch('/api/sugestoes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pergunta, resposta: resposta.slice(0, 3000), tabelas, idioma: idiomaAtual() }) })
      .then((r) => (r.ok ? r.json() : { sugestoes: [] }))
      .then((j: { sugestoes?: unknown }) => { if (vivo) setGeradas(Array.isArray(j.sugestoes) ? j.sugestoes.map(String) : []); })
      .catch(() => { if (vivo) setGeradas([]); });
    return () => { vivo = false; };
    // One request per answer: the answer text identifies it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resposta]);
  const vistas = new Set([pergunta, ...evitar].map(norm));
  const lista = [...new Set((prontas ?? geradas ?? []).map((q) => q.trim()))].filter((q) => q && !vistas.has(norm(q))).slice(0, 3);
  if (geradas === null) return (
    <div className="flex flex-wrap gap-1.5" aria-hidden>{[44, 56, 36].map((w) => <span key={w} className="h-6 animate-pulse rounded-full bg-muted" style={{ width: `${w * 4}px` }} />)}</div>
  );
  if (!lista.length) return null;
  return (
    <div className="space-y-1.5" aria-label={t('dados.chat.continuar')}>
      <div className="flex items-center gap-1 text-[11px] text-muted-foreground"><CornerDownRight className="size-3" />{t('dados.chat.continuar')}</div>
      <div className="flex flex-wrap gap-1.5">{lista.map((q) => (
        <button key={q} type="button" onClick={() => onPerguntar(q)}
          className="min-h-10 rounded-full border border-[var(--brand)]/30 bg-[var(--brand-soft)]/30 px-3 py-1.5 text-left text-[13px] leading-snug sm:min-h-0 sm:py-1 sm:text-xs text-foreground hover:border-[var(--brand)]/70 hover:bg-[var(--brand-soft)]/60">{q}</button>
      ))}</div>
    </div>
  );
}

/** Empty chat: a short line and up to 3 example questions right where the person is about to type. */
export function ComeceAqui({ texto, exemplos, onPerguntar, ocupado = false }: { texto: string; exemplos: string[]; onPerguntar: (q: string) => void; ocupado?: boolean }) {
  const { t } = useIdioma();
  return (
    <div className="mx-auto max-w-xl space-y-3 px-2 py-8 text-center">
      <p className="text-sm text-muted-foreground">{texto}</p>
      {exemplos.length > 0 && <>
        <div className="text-xs font-medium text-foreground">{t('dados.chat.comece')}</div>
        <div className="flex flex-col items-stretch gap-1.5 sm:items-center">{exemplos.slice(0, 3).map((q) => (
          <button key={q} type="button" disabled={ocupado} onClick={() => onPerguntar(q)}
            className="min-h-11 rounded-full border border-[var(--brand)]/30 bg-[var(--brand-soft)]/30 px-3.5 py-2 sm:min-h-0 sm:py-1.5 text-left text-[13px] leading-snug hover:border-[var(--brand)]/70 hover:bg-[var(--brand-soft)]/60 disabled:opacity-60 sm:text-center">{q}</button>
        ))}</div>
      </>}
    </div>
  );
}
