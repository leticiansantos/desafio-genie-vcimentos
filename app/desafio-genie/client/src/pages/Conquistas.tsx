import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Card, CardContent, Skeleton } from '@databricks/appkit-ui/react';
import { Download } from 'lucide-react';
import { Link } from 'react-router';
import { ConquistasSchema, fmtData, getJson, hojeParam, type Conquista, type MissaoView } from '../api';
import { BadgeMark } from '../components/BadgeMark';
import { baixarBadge } from '../lib/badgePng';
import { LoadError, PageHeader } from '../components/ui';
import { useMe } from '../lib/me';
import { nomeExibido } from '../lib/pessoa';

/** When the person can still earn a badge: the next mission that grants it, or why not. */
function proximaChance(c: Conquista, missoes: MissaoView[]): { texto: string; agora: boolean; para?: string } {
  if (c.id === 'destaque') return { texto: 'Publique na Comunidade e torça pelo destaque', agora: false };
  if (c.id === 'aprendiz') return { texto: 'Assistir na área Aprenda', agora: true, para: '/aprenda' };
  const m = missoes.find((x) => c.missoes.includes(x.codigo) && !x.status.concluida && x.estado !== 'encerrada');
  if (!m) return { texto: 'Não dá mais para ganhar neste programa', agora: false };
  return m.estado === 'aberta' ? { texto: `Disponível agora na ${m.codigo}`, agora: true } : { texto: `Libera em ${fmtData(m.abre)} na ${m.codigo}`, agora: false };
}

function Cartao({ c, nome, empresa, missoes }: { c: Conquista; nome: string; empresa: string; missoes: MissaoView[] }) {
  const ref = useRef<SVGSVGElement>(null);
  const [erro, setErro] = useState(false);
  // A plain calendar day (YYYY-MM-DD) is shown as is; timestamps are converted to the local day.
  const data = !c.quando ? null : c.quando.length === 10 ? c.quando.split('-').reverse().join('/') : new Date(c.quando).toLocaleDateString('pt-BR');
  return (
    <Card className={`shadow-none py-0 gap-0 h-full ${c.ganho ? '' : 'bg-card/60'}`}>
      <CardContent className="p-4 flex flex-col items-center text-center h-full">
        <BadgeMark ref={ref} icone={c.icone} cor={c.cor} ganho={c.ganho} size={84} />
        <div className={`mt-2 font-medium leading-snug ${c.ganho ? '' : 'text-muted-foreground'}`}>{c.titulo}</div>
        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{c.criterio}</p>
        {c.progresso && !c.ganho && (
          <div className="mt-2 w-full max-w-36">
            <div className="h-1.5 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${(c.progresso.atual / c.progresso.meta) * 100}%` }} /></div>
            <div className="mt-1 text-[11px] text-muted-foreground tnum">{c.progresso.atual} de {c.progresso.meta}</div>
          </div>
        )}
        <div className="mt-auto pt-3 w-full">
          {c.ganho ? (
            <div className="space-y-2">
              <div className="text-xs font-medium text-[var(--ok)]">{c.detalhe ?? 'Conquistado'}{data ? ` em ${data}` : ''}</div>
              <Button size="sm" variant="outline" className="w-full" onClick={() => { if (ref.current) baixarBadge(ref.current, c.titulo, nome, empresa).catch(() => setErro(true)); }}>
                <Download className="size-4" />Baixar para postar
              </Button>
              {erro && <div className="text-[11px] text-[var(--bad)]">Não foi possível gerar a imagem neste navegador.</div>}
            </div>
          ) : (() => {
            const p = proximaChance(c, missoes);
            return p.agora
              ? <Button size="sm" className="w-full" asChild><Link to={(p.para ?? '/') + hojeParam()}>{p.texto}</Link></Button>
              : <div className="text-xs text-muted-foreground">{p.texto}</div>;
          })()}
        </div>
      </CardContent>
    </Card>
  );
}

/** Badges of the person: what was earned, what is missing and the progress towards the count-based ones. */
export function ConquistasPage({ embutido = false }: { embutido?: boolean }) {
  const { me } = useMe();
  const [lista, setLista] = useState<Conquista[] | null>(null);
  const [empresa, setEmpresa] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const carregar = useCallback(() => {
    getJson('/api/conquistas', ConquistasSchema).then((d) => { setLista(d.conquistas); setEmpresa(d.empresaCurta); setErro(null); }).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(carregar, [carregar]);
  if (erro) return <LoadError what={`Não foi possível carregar as conquistas: ${erro}`} onRetry={carregar} />;
  if (!lista || !me) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><div className="grid gap-3 grid-cols-2 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-56" />)}</div></div>;

  const ganhos = lista.filter((c) => c.ganho).length;
  const nome = nomeExibido(me);
  return (
    <div className="space-y-6">
      {embutido
        ? <p className="text-sm text-muted-foreground">{ganhos} de {lista.length} conquistadas. Cada badge mostra o critério; baixe os que você ganhou para postar no LinkedIn ou no Teams.</p>
        : <PageHeader eyebrow="Badges do programa" title="Conquistas" description={`${ganhos} de ${lista.length} conquistadas. Cada badge mostra o critério; baixe os que você ganhou para postar no LinkedIn ou no Teams.`} />}
      <div className="h-2 rounded-full bg-muted overflow-hidden max-w-xl" role="progressbar" aria-valuemin={0} aria-valuemax={lista.length} aria-valuenow={ganhos} aria-label={`${ganhos} de ${lista.length} conquistas`}>
        <div className="h-full rounded-full bg-[var(--ok)] transition-[width]" style={{ width: `${(ganhos / lista.length) * 100}%` }} />
      </div>
      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {[...lista].sort((a, b) => Number(b.ganho) - Number(a.ganho)).map((c) => <Cartao key={c.id} c={c} nome={nome} empresa={empresa} missoes={me.missoes} />)}
      </div>
    </div>
  );
}
