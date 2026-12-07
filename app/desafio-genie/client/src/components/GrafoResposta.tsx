import { Bot, Database, ExternalLink, FileText, LayoutDashboard, Link2, MessageSquareText } from 'lucide-react';
import type { Grafo, No } from '../../../shared/ontologia';
import { useIdioma } from '../i18n';

const COR: Record<string, string> = {
  pergunta: 'var(--brand)', page: 'var(--chart-cat-2)', tabela: 'var(--chart-cat-1)', painel: 'var(--chart-cat-3)',
  agente: 'var(--chart-cat-4)', conversa: 'var(--chart-cat-6)', dominio: 'var(--chart-cat-5)', link: 'var(--chart-cat-7)',
};
const ICONE: Record<string, typeof Database> = { tabela: Database, page: FileText, painel: LayoutDashboard, agente: Bot, conversa: MessageSquareText, dominio: Link2, link: Link2 };
const LINHA = 56; const GAP = 10; const LARGURA_LIGACAO = 96;

/**
 * Graph of one answer, laid out for reading: the question on the left, one card per source on the right (schema.table, icon,
 * citation number), joined by curves labelled "consultou" (the SQL used it) or "citou" (cited in the text). Height follows the
 * number of sources, so there is no empty space. Stacks as a list on small screens.
 */
export function GrafoResposta({ grafo }: { grafo: Grafo }) {
  const { t } = useIdioma();
  const q = grafo.nos.find((n) => n.tipo === 'pergunta');
  const fontes = grafo.nos.filter((n) => n.tipo !== 'pergunta');
  if (!q || fontes.length === 0) return null;
  const tipoAresta = (n: No) => grafo.arestas.find((a) => a.de === 'q' && a.para === n.id)?.tipo ?? 'cita';
  const altura = Math.max(LINHA, fontes.length * LINHA + (fontes.length - 1) * GAP);
  const yQ = altura / 2;
  const yF = (i: number) => i * (LINHA + GAP) + LINHA / 2;
  const nomeFonte = (n: No) => {
    const partes = (n.detalhe ?? n.rotulo).split('.');
    return n.tipo === 'tabela' && partes.length === 3 ? { titulo: partes[2], sub: `${partes[0]}.${partes[1]}` } : { titulo: n.rotulo, sub: t(`dados.legenda.${n.tipo}`) };
  };
  const cartao = (n: No, i: number) => {
    const I = ICONE[n.tipo] ?? Link2; const { titulo, sub } = nomeFonte(n);
    const corpo = (
      <span className="flex h-full items-center gap-2.5 rounded-lg border bg-card px-3 shadow-xs transition-colors group-hover:border-[var(--brand)]/60" style={{ borderLeft: `3px solid ${COR[n.tipo]}` }}>
        <I className="size-4 shrink-0" style={{ color: COR[n.tipo] }} />
        <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-[13px] font-medium" title={n.detalhe ?? titulo}>{titulo}</span><span className="block truncate text-[11px] text-muted-foreground">{sub}</span></span>
        <span className="hidden shrink-0 rounded-full border px-1.5 text-[11px] text-muted-foreground md:inline">{tipoAresta(n) === 'usa' ? t('dados.grafo.consultou') : t('dados.grafo.citou')}</span>
        <span className="shrink-0 rounded bg-[var(--brand-soft)] px-1.5 text-[11px] font-semibold text-[var(--brand)] tnum">{i + 1}</span>
        {n.url && <ExternalLink className="size-3 shrink-0 text-muted-foreground" />}
      </span>
    );
    return n.url ? <a key={n.id} href={n.url} target="_blank" rel="noreferrer" className="group block" style={{ height: LINHA }}>{corpo}</a> : <div key={n.id} className="group" style={{ height: LINHA }}>{corpo}</div>;
  };
  return (
    <div className="rounded-lg border bg-muted/20 p-3">
      {/* Wide screens: question, curves, sources */}
      <div className="hidden sm:grid items-center" style={{ gridTemplateColumns: `minmax(0,1fr) ${LARGURA_LIGACAO}px minmax(0,1.2fr)` }}>
        <div className="flex items-center" style={{ height: altura }}>
          <div className="w-full rounded-lg border-2 bg-card px-3 py-2.5 text-[13px] leading-snug" style={{ borderColor: COR.pergunta }}>
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide" style={{ color: COR.pergunta }}><MessageSquareText className="size-3" />{t('dados.legenda.pergunta')}</div>
            <div className="line-clamp-3" title={q.detalhe ?? q.rotulo}>{q.detalhe ?? q.rotulo}</div>
          </div>
        </div>
        <svg width={LARGURA_LIGACAO} height={altura} className="overflow-visible" aria-hidden>
          {fontes.map((n, i) => {
            const y1 = yQ; const y2 = yF(i); const usa = tipoAresta(n) === 'usa';
            return (
              <g key={n.id}>
                <path d={`M0,${y1} C${LARGURA_LIGACAO / 2},${y1} ${LARGURA_LIGACAO / 2},${y2} ${LARGURA_LIGACAO},${y2}`} fill="none" stroke={COR[n.tipo]} strokeOpacity={0.7} strokeWidth={1.75} strokeDasharray={usa ? undefined : '4 3'} />
                <circle cx={LARGURA_LIGACAO} cy={y2} r={3} fill={COR[n.tipo]} />
              </g>
            );
          })}
          <circle cx={0} cy={yQ} r={3.5} fill={COR.pergunta} />
        </svg>
        <div className="flex flex-col" style={{ gap: GAP }}>{fontes.map(cartao)}</div>
      </div>
      {/* Small screens: question, then the sources as a list */}
      <div className="space-y-2 sm:hidden">
        <div className="rounded-lg border-2 bg-card px-3 py-2 text-[13px]" style={{ borderColor: COR.pergunta }}>{q.detalhe ?? q.rotulo}</div>
        <div className="space-y-2 border-l-2 pl-3" style={{ borderColor: COR.pergunta }}>{fontes.map(cartao)}</div>
      </div>
    </div>
  );
}
