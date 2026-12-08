import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@databricks/appkit-ui/react';
import { getJson } from '../api';
import { avaliarPergunta, resumoAvaliacao } from '../../../shared/qualidadePergunta';
import { useMe } from '../lib/me';
import { NotaPontos } from './BoasPerguntas';
import { versaoMelhor } from '../lib/boasPerguntas';
import { formatarCusto, OPCOES_PADRAO, seg } from '../lib/custo';
import { localeAtual, useIdioma } from '../i18n';

const Custo = z.object({
  estado: z.enum(['calculando', 'ok', 'indisponivel', 'sem_sql']).catch('indisponivel'),
  tempoMs: z.number().nullable(), bytesLidos: z.number().nullable(), linhas: z.number().nullable(),
  usd: z.number().nullable(), usdHora: z.number().nullable(), mediaMes: z.number().nullable(), genieSemCustoAte: z.string(),
});
type Custo = z.infer<typeof Custo>;

const mb = (b: number) => (b < 1_000_000 ? `${Math.max(1, Math.round(b / 1000))} KB` : `${(b / 1_000_000).toLocaleString(localeAtual(), { maximumFractionDigits: 1 })} MB`);
const data = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(localeAtual());

/** "Esta pergunta" strip: estimated warehouse cost of the latest answer, measured on the server right after it. */
export function CustoPergunta({ messageId, pergunta, onMelhorar }: { messageId: string; pergunta: string; onMelhorar: (t: string) => void }) {
  const { t, idioma } = useIdioma();
  const [c, setC] = useState<Custo | null>(null);
  const { me } = useMe();
  const a = avaliarPergunta(pergunta, idioma);
  const op = me?.perguntas ?? OPCOES_PADRAO;
  const usd = (v: number) => formatarCusto(v, op);
  useEffect(() => {
    let vivo = true; let tentativas = 0; let proximo: ReturnType<typeof setTimeout> | undefined;
    setC(null);
    const buscar = () => {
      void getJson(`/api/pergunta/${encodeURIComponent(messageId)}/custo`, Custo).then((r) => {
        if (!vivo) return;
        // Still calculating after the last try: say "unavailable" instead of calculating forever.
        if (r.estado === 'calculando' && ++tentativas < 10) { setC(r); proximo = setTimeout(buscar, 2000); } else setC(r.estado === 'calculando' ? { ...r, estado: 'indisponivel' } : r);
      }).catch(() => { if (vivo) setC({ estado: 'indisponivel', tempoMs: null, bytesLidos: null, linhas: null, usd: null, usdHora: null, mediaMes: null, genieSemCustoAte: '2027-01-31' }); });
    };
    const t0 = setTimeout(buscar, 1500);
    return () => { vivo = false; clearTimeout(t0); clearTimeout(proximo); };
  }, [messageId]);

  const [aberto, setAberto] = useState(false);
  const calculando = !c || c.estado === 'calculando';
  const ok = c?.estado === 'ok' && c.usd != null && c.tempoMs != null;
  const curto = calculando ? t('chat.calculando') : ok ? `${seg(c.tempoMs!)} · ${usd(c.usd!)}` : c.estado === 'sem_sql' ? t('chat.semConsulta') : t('chat.custoIndisponivel');
  const melhorar = () => onMelhorar(versaoMelhor(pergunta, a, me?.operacao.boasPerguntas ?? [], me?.operacao.perguntaExemplo ?? ''));
  const linha = 'leading-5';

  // The company may hide the cost from participants (ambassadors always see it); then only the score is shown.
  if (!op.custoVisivel && !a.aplicavel) return null;

  // One line by default, so the answer keeps the room in the chat; details on demand.
  return (
    <div className="mx-3 mb-2 rounded-md border border-dashed bg-muted/40 px-3 py-1 text-xs" aria-live="polite">
      <div className={`flex flex-wrap items-center gap-x-2 ${linha}`}>
        <span className="font-medium">{t('chat.ultimaPergunta')}</span>
        <span className="max-w-[14rem] truncate text-muted-foreground" title={pergunta}>“{pergunta}”</span>
        {op.custoVisivel && <span className="tnum">{curto}</span>}
        {op.custoVisivel && a.aplicavel && <span className="text-muted-foreground/60" aria-hidden>·</span>}
        {a.aplicavel && <span className="inline-flex items-center gap-1">{t('chat.qualidade')} <NotaPontos nota={a.nota} /></span>}
        {a.aplicavel && a.nota < 4 && <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={melhorar}>{t('chat.verMelhor')}</Button>}
        <Button variant="link" size="sm" className="ml-auto h-auto p-0 text-xs text-muted-foreground" aria-expanded={aberto} onClick={() => setAberto((x) => !x)}>
          {aberto ? t('chat.fechar') : t('chat.detalhes')}
        </Button>
      </div>
      {aberto && (
        <div className={`mt-1 space-y-0.5 border-t pt-1 text-muted-foreground ${linha}`}>
          <div className="text-foreground">{a.aplicavel ? resumoAvaliacao(a, idioma) : t('chat.notaSoDados')}</div>
          {ok && op.custoVisivel && <div>{t('chat.tempoWarehouse', { tempo: seg(c.tempoMs!) })}{c.bytesLidos ? t('chat.bytesLidos', { bytes: mb(c.bytesLidos) }) : ''}{t('chat.centoPerguntas', { custo: usd(c.usd! * 100) })}</div>}
          {op.custoVisivel && <div>
            {t('chat.iaSemCusto', { data: data(c?.genieSemCustoAte ?? '2027-01-31') })}
            {c?.mediaMes != null && t('chat.mediaMes', { custo: usd(c.mediaMes) })}
          </div>}
          {op.custoVisivel && <div>{t('chat.estimativa')}</div>}
        </div>
      )}
    </div>
  );
}
