import { useState } from 'react';
import { Link } from 'react-router';
import { Button, Card, CardContent, Skeleton } from '@databricks/appkit-ui/react';
import { ArrowRight, CalendarPlus, Check, ChevronDown, Lock, Mic } from 'lucide-react';
import { fmtData, hojeParam, type MissaoView } from '../api';
import { MissionGuide } from '../components/MissionGuide';
import { LoadError, PageHeader } from '../components/ui';
import { useMe, useTourAuto } from '../lib/me';
import { passosDaMissao } from '../lib/jornada';

function estadoDe(m: MissaoView): { rotulo: string; classe: string } {
  if (m.status.concluida) return { rotulo: 'concluída', classe: 'text-[var(--ok)] bg-[var(--ok-bg)]' };
  if (m.estado === 'aberta') return { rotulo: 'aberta agora', classe: 'text-white bg-[var(--cliente)]' };
  if (m.aguardando) return { rotulo: 'aguardando abertura', classe: 'text-[var(--warn)] bg-[var(--warn-bg)]' };
  if (m.estado === 'bloqueada') return { rotulo: `abre em ${fmtData(m.abre)}`, classe: 'text-muted-foreground bg-muted' };
  return { rotulo: 'encerrada', classe: 'text-muted-foreground bg-muted' };
}

/** The seven missions as a timeline; each card opens the visual guide of the mission, including the ones not open yet. */
export function MissoesPage() {
  const { me, erro, recarregar } = useMe();
  const [aberto, setAberto] = useState<string | null>(null);
  useTourAuto('missoes', Boolean(me?.participante?.registrado));
  if (erro && !me) return <LoadError what={`Não foi possível carregar as missões: ${erro}`} onRetry={recarregar} />;
  if (!me) return <div className="space-y-3"><Skeleton className="h-10 w-64" />{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 w-full" />)}</div>;

  const feitas = me.missoes.filter((m) => m.status.concluida).length;
  // With nothing picked, the next mission still to do is open: the one running now or the next to open.
  // Same choice as the home panel: an open mission with a step left, else the next one still to do.
  const pendenteDe = (m: MissaoView) => passosDaMissao(me, m).find((x) => !x.feito);
  const proximaAFazer = (me.missoes.find((m) => m.estado === 'aberta' && pendenteDe(m)) ?? me.missoes.find((m) => !m.status.concluida && m.estado !== 'encerrada'))?.codigo ?? null;
  const janelas = [...new Set(me.missoes.map((m) => m.janela))];
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Linha do tempo" title="Missões"
        description={`${feitas} de ${me.missoes.length} concluídas. Abra uma missão para ver o passo a passo, mesmo antes de ela abrir.`}
        actions={<Button variant="outline" size="sm" asChild data-tour="missoes-calendario"><a href="/api/calendario.ics"><CalendarPlus className="size-4" />Todas no calendário</a></Button>} />

      {/* Same groups as the sequence bonus on the server (DEZ and JAN in server/missoes.ts). */}
      <div className="grid gap-3 sm:grid-cols-2" data-tour="missoes-progresso">
        {([['Sequência de dezembro', ['M1', 'M2']], ['Sequência de janeiro', ['M4', 'M5', 'M6']]] as const).map(([rotulo, cods]) => {
          const ms = me.missoes.filter((m) => (cods as readonly string[]).includes(m.codigo));
          const ok = ms.filter((m) => m.status.concluida).length;
          const fim = ms[ms.length - 1]?.fecha ?? '';
          return (
            <div key={rotulo} className="rounded-xl border bg-card px-4 py-3">
              <div className="flex items-baseline justify-between gap-2"><span className="eyebrow">{rotulo} · {cods.join(', ')}</span><span className="text-sm font-semibold tnum">{ok} de {ms.length}</span></div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-[var(--ok)] transition-[width]" style={{ width: `${(ok / Math.max(1, ms.length)) * 100}%` }} /></div>
              <div className="mt-1.5 text-xs text-muted-foreground">{ok === ms.length ? `Completa: bônus de +${me.regras.sequencia} no placar.` : `Faça todas até ${fmtData(fim)} e ganhe +${me.regras.sequencia} de bônus.`}</div>
            </div>
          );
        })}
      </div>

      {janelas.map((j, ji) => (
        <section key={j}>
          <div className="eyebrow mb-2">{j}</div>
          <ol className="space-y-3" data-tour={ji === 0 ? 'missoes-lista' : undefined}>
            {me.missoes.filter((m) => m.janela === j).map((m) => {
              const e = estadoDe(m);
              const open = aberto === m.codigo || (aberto === null && m.codigo === proximaAFazer);
              const final = m.codigo === 'M7';
              return (
                <li key={m.codigo}>
                  <Card className={`shadow-none py-0 gap-0 overflow-hidden ${m.estado === 'aberta' ? 'border-[var(--cliente)]' : ''}`}>
                    <button type="button" onClick={() => setAberto(open ? '' : m.codigo)} aria-expanded={open}
                      className="w-full flex items-center gap-3 sm:gap-4 p-4 text-left hover:bg-muted/50 transition-colors">
                      <span className={`inline-flex size-11 shrink-0 items-center justify-center rounded-xl font-display text-base tnum ${
                        m.status.concluida ? 'bg-[var(--ok)] text-white' : final ? 'bg-[var(--lava-soft)] text-[var(--lava)]' : m.estado === 'aberta' ? 'bg-[var(--cliente)] text-white' : 'bg-muted text-muted-foreground'}`}>
                        {m.status.concluida ? <Check className="size-5" /> : final ? <Mic className="size-5" /> : m.estado === 'bloqueada' ? <Lock className="size-4" /> : m.codigo}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-xs text-muted-foreground tnum">{m.codigo} · {fmtData(m.abre)}{m.fecha !== m.abre ? ` a ${fmtData(m.fecha)}` : ''}</span>
                        <span className="block font-medium">{m.titulo}</span>
                        <span className="block text-sm text-muted-foreground truncate">{m.tema}</span>
                      </span>
                      <span className="hidden sm:inline text-xs font-semibold text-[var(--brand)] tnum">{final ? `até +${me.regras.hackdayPart + (me.regras.notaMaxPontos ?? 50)}` : `+${m.pontosMissao + m.pontosQuiz}`} pts</span>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${e.classe}`}>{e.rotulo}</span>
                      <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                    {open && (
                      <CardContent className="border-t bg-background/60 p-4 sm:p-5 text-sm">
                        {m.estado === 'aberta' && pendenteDe(m) && (
                          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--cliente-soft)] px-3 py-2">
                            <span>{m.status.concluida ? `Missão concluída, mas ainda falta: ${pendenteDe(m)?.titulo.toLowerCase() ?? ''}. Vale até ${fmtData(m.fecha)}.` : `Esta missão está aberta até ${fmtData(m.fecha)}.`}</span>
                            <Button size="sm" asChild><Link to={'/' + hojeParam() + `#passo-${pendenteDe(m)?.id ?? 'pergunta'}`}>Fazer agora <ArrowRight className="size-4" /></Link></Button>
                          </div>
                        )}
                        {m.estado === 'bloqueada' && <p className="mb-4 text-muted-foreground">{m.aguardando ? 'Prévia: os embaixadores abrem esta missão hoje; você recebe o aviso no Teams.' : `Prévia: os passos ficam disponíveis em ${fmtData(m.abre)}.`}</p>}
                        <MissionGuide me={me} m={m} modo="previa" />
                      </CardContent>
                    )}
                  </Card>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
