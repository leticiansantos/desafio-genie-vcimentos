import { Link, useLocation } from 'react-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, AlertDescription, Button, Card, CardContent, Skeleton } from '@databricks/appkit-ui/react';
import { CadastroCampos, useCadastro } from '../components/Cadastro';
import { ArrowUp, Check, ExternalLink, Lock, PlayCircle } from 'lucide-react';
import { MissionGuide } from '../components/MissionGuide';
import { fmtData, hojeParam, type Me, type MissaoView } from '../api';
import { ProgramaChat } from '../ProgramaChat';
import { Kpi, LoadError, PageHeader, SectionTitle } from '../components/ui';
import { useMe, useTourAuto } from '../lib/me';
import { ProximoPasso } from '../components/ProximoPasso';
import { irPara, jaViu, proximoPasso } from '../lib/jornada';
import { Megaphone } from 'lucide-react';

const SUGESTOES_REGISTRO = ['Quantos dias faltam para o Genie Pitch?', 'Qual é a missão desta semana?', 'Quantos pontos vale cada ação do programa?'];

export function Inicio() {
  const { me, erro, recarregar: carregar } = useMe();
  const [aviso, setAviso] = useState<string | null>(null);
  const carregado = Boolean(me);
  // Coming from another page with an anchor: "Ir para o chat do Genie" (#chat-programa) or "Fazer agora" (#passo-quiz).
  const { hash } = useLocation();
  useEffect(() => {
    const alvo = hash.slice(1);
    if (carregado && /^[\w-]+$/.test(alvo)) setTimeout(() => irPara(alvo), 350);
  }, [carregado, hash]);
  // On-screen tours: the app tour once after the registration, then one per new mission.
  const registrado = Boolean(me?.participante?.registrado);
  const pp = me && registrado ? proximoPasso(me) : null;
  const missaoDoPasso = pp?.fase === 'passo' ? pp.missao ?? null : null;
  useTourAuto('app', registrado);
  useTourAuto(missaoDoPasso ? `missao-${missaoDoPasso.codigo}` : null, registrado && Boolean(me && jaViu(me.email, 'app')));

  const onRespondida = useCallback((r: { registrouAgora?: boolean }) => {
    if (r.registrouAgora) setAviso(`Registro concluído! Você ganhou ${me?.regras.registro ?? 50} pontos e já está no placar.`);
    carregar();
  }, [carregar, me?.regras.registro]);

  if (erro && !me) return <LoadError what={`Não foi possível carregar o app: ${erro}`} onRetry={carregar} />;
  if (!me) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><div className="grid gap-3 sm:grid-cols-3"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div><Skeleton className="h-96 w-full" /></div>;

  const p = me.participante;
  if (!p || !p.registrado) return <Registro me={me} onCadastro={carregar} onRespondida={onRespondida} />;

  // The mission shown is the one with the next step (an older open mission still pending comes first).
  const atual = missaoDoPasso ?? me.missoes.find((m) => m.codigo === me.missaoAtual) ?? null;
  // Next mission still to do that has not opened yet (one done early with a simulated date does not count).
  const proxima = me.missoes.find((m) => m.estado === 'bloqueada' && !m.status.concluida);
  const feitas = me.missoes.filter((m) => m.status.concluida).length;
  return (
    <div className="space-y-6">
      {aviso && <Alert><AlertDescription>{aviso}</AlertDescription></Alert>}
      {me.embaixador && me.missoes.filter((m) => m.aguardando).map((m) => (
        <Alert key={m.codigo} className="border-[var(--warn)] bg-[var(--warn-bg)]"><AlertDescription className="flex flex-wrap items-center justify-between gap-2">
          <span><b>{m.codigo} pronta para abrir hoje.</b> Ela está no modo manual: abra quando quiser e mande o aviso no Teams.</span>
          <Link to={'/embaixadores' + (hojeParam() ? hojeParam() + '&' : '?') + 'aba=hoje'} className="text-sm font-semibold text-[var(--brand)] hover:underline">Ver o que fazer hoje</Link>
        </AlertDescription></Alert>
      ))}
      <Recado me={me} />
      <PageHeader
        eyebrow={`Programa Embaixador Genie · ${me.empresaCurta}`}
        title={`Olá, ${p.nome.split(' ')[0]}`}
        description={`${p.area} · ${p.pontos} pontos${p.posicao ? ` · ${p.posicao}º de ${me.totalParticipantes} no placar` : ''} · ${feitas} de ${me.missoes.length} missões`}
        actions={<>
          {me.genieOneUrl && <Button size="sm" asChild><a href={me.genieOneUrl} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />Abrir o Genie One</a></Button>}
        </>}
      />
      <ProximoPasso me={me} />

      {atual && (
        <div data-tour="missao-da-vez"><MissaoCard me={me} m={atual} onMudou={carregar} /></div>
      )}

      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="space-y-2" id="chat-programa" data-tour="chat">
          <SectionTitle aside={pp?.passo?.id === 'pergunta' && pp.missao ? <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand)]">esta pergunta conta para a {pp.missao.codigo}</span>
            : pp?.passo?.id === 'quiz' ? <Button size="sm" variant="outline" onClick={() => irPara('passo-quiz')}><ArrowUp className="size-4" />Achou? Voltar ao quiz</Button> : undefined}>Pergunte ao Genie</SectionTitle>
          <ProgramaChat email={me.email} sugestoes={['Qual a dica de hoje?', 'Qual é a missão desta semana?', me.operacao.perguntaExemplo]} onRespondida={onRespondida} />
        </div>
        <div className="space-y-2">
          {/* The full calendar lives on the Missions page: here only what comes next. */}
          <SectionTitle aside={<Button variant="link" size="sm" className="px-0" asChild><Link to={'/missoes' + hojeParam()}>Todas as missões</Link></Button>}>Próximas missões</SectionTitle>
          <Card className="shadow-none py-0"><CardContent className="p-2">
            <ol>
              {me.missoes.filter((m) => !m.status.concluida && m.estado !== 'encerrada').slice(0, 3).map((m) => (
                <li key={m.codigo} className="flex items-start gap-3 rounded-lg px-3 py-2.5 text-sm">
                  <span className={`mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold ${m.estado === 'aberta' ? 'border-[var(--brand)] text-[var(--brand)]' : 'text-muted-foreground'}`}>{m.estado === 'bloqueada' ? <Lock className="size-3" /> : m.codigo.slice(1)}</span>
                  <div className="flex-1 min-w-0"><div className="font-medium">{m.titulo}</div><div className="text-xs text-muted-foreground">{m.codigo} · {fmtData(m.abre)}{m.fecha !== m.abre ? ` a ${fmtData(m.fecha)}` : ''}</div></div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${m.estado === 'aberta' ? 'text-[var(--brand)] bg-[var(--brand-soft)]' : m.aguardando ? 'text-[var(--warn)] bg-[var(--warn-bg)]' : 'text-muted-foreground bg-muted'}`}>{m.estado === 'aberta' ? 'aberta' : m.aguardando ? 'abre hoje' : 'em breve'}</span>
                </li>
              ))}
              {me.missoes.every((m) => m.status.concluida || m.estado === 'encerrada') && <li className="px-3 py-2.5 text-sm text-muted-foreground">Nenhuma missão pela frente. Acompanhe o ranking.</li>}
            </ol>
          </CardContent></Card>
          {Object.keys(p.detalhes).length > 0 && (
            <Card className="shadow-none py-0"><CardContent className="p-5">
              <div className="eyebrow mb-3">De onde vêm seus pontos</div>
              <div className="text-sm divide-y">
                {Object.entries(p.detalhes).map(([k, v]) => <div key={k} className="flex justify-between py-1.5"><span>{k}</span><span className="font-medium tnum">+{v}</span></div>)}
                <div className="flex justify-between pt-2 font-semibold"><span>Total</span><span className="tnum">{p.pontos}</span></div>
              </div>
            </CardContent></Card>
          )}
        </div>
      </div>

      <div className="grid gap-2 sm:gap-3 grid-cols-3" data-tour="kpis">
        <Kpi accent label="Seus pontos" value={String(p.pontos)} unit="pts" note={`${p.area} · registro, missões, quiz e Genie One`} />
        <Kpi label="Posição" value={p.posicao ? `${p.posicao}º` : '–'} unit={`de ${me.totalParticipantes}`} note={me.totalParticipantes === 1 ? '1 participante registrado' : `${me.totalParticipantes} participantes registrados`} />
        <Kpi label="Missões" value={String(feitas)} unit={`de ${me.missoes.length}`} progress={(feitas / me.missoes.length) * 100}
          note={proxima ? `Próxima: ${proxima.codigo} em ${fmtData(proxima.abre)}` : 'Todas as missões já abriram'} />
      </div>
    </div>
  );
}

function Registro({ me, onCadastro, onRespondida }: { me: Me; onCadastro: () => void; onRespondida: (r: { registrouAgora?: boolean }) => void }) {
  const c = useCadastro(me);
  const { abrirTour } = useMe();
  const [erro, setErro] = useState<string | null>(null);
  const cadastrado = Boolean(me.participante);
  const salvar = async () => {
    const e = await c.salvar();
    setErro(e);
    if (!e) onCadastro();
  };
  return (
    <div className="space-y-6">
      <Recado me={me} />
      <PageHeader eyebrow={`Programa Embaixador Genie · ${me.empresaCurta}`} title="Entre no programa em 2 minutos"
        description="Dois passos: diga quem você é e faça sua primeira pergunta ao Genie. O registro fica completo com a resposta do Genie."
        actions={<Button variant="outline" size="sm" onClick={abrirTour}><PlayCircle className="size-4" />Como funciona o programa</Button>} />
      <Card className="shadow-none">
        <CardContent className="p-5 space-y-4 text-sm">
          <ol className="grid gap-2 sm:grid-cols-2">
            {['Diga seu nome e sua área', 'Faça sua primeira pergunta ao Genie'].map((t, i) => {
              const feito = i === 0 && cadastrado;
              const atual = (i === 0 && !cadastrado) || (i === 1 && cadastrado);
              return (
                <li key={t} className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${atual ? 'border-[var(--cliente)] bg-[var(--cliente-soft)]' : ''}`}>
                  <span className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tnum ${feito ? 'bg-[var(--ok)] text-white' : atual ? 'bg-[var(--cliente)] text-white' : 'bg-muted text-muted-foreground'}`}>
                    {feito ? <Check className="size-3.5" /> : i + 1}
                  </span>
                  <span className={feito ? 'text-muted-foreground line-through' : 'font-medium'}>{t}</span>
                </li>
              );
            })}
          </ol>
          {!cadastrado && (
            <div className="space-y-3">
              <CadastroCampos me={me} c={c} />
              <Button onClick={() => void salvar()} disabled={!c.pronto}>Continuar</Button>
            </div>
          )}
          {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
          {me.embaixadores.length > 0 && <p className="text-xs text-muted-foreground">Embaixadores: {me.embaixadores.join(' e ')}.</p>}
        </CardContent>
      </Card>
      {cadastrado && <ProgramaChat email={me.email} sugestoes={SUGESTOES_REGISTRO} onRespondida={onRespondida} />}
    </div>
  );
}

function Recado({ me }: { me: Me }) {
  if (!me.boasVindas.trim()) return null;
  return (
    <div className="flex items-start gap-3 rounded-xl border border-[var(--cliente)] bg-[var(--cliente-soft)] px-4 py-3">
      <Megaphone className="size-4 shrink-0 mt-0.5 text-[var(--cliente)]" />
      <div className="text-sm min-w-0"><span className="font-semibold">Recado dos embaixadores · </span><span className="whitespace-pre-line">{me.boasVindas}</span></div>
    </div>
  );
}

function MissaoCard({ me, m, onMudou }: { me: Me; m: MissaoView; onMudou: () => void }) {
  const s = m.status;
  return (
    <Card className="shadow-none py-0 gap-0 overflow-hidden border-[var(--cliente)]">
      <div className="h-1 bg-[var(--cliente)]" aria-hidden />
      <div className="px-4 sm:px-5 pt-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="eyebrow" style={{ color: 'var(--cliente)' }}>Missão da vez · {m.codigo} · até {fmtData(m.fecha)}</div>
          <div className="font-display text-xl mt-1">{m.titulo}</div>
          <p className="text-sm text-muted-foreground mt-0.5">{m.tema}</p>
        </div>
        {s.concluida
          ? <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ok-bg)] px-3 py-1 text-xs font-semibold text-[var(--ok)]"><Check className="size-3.5" />Missão concluída · +{m.pontosMissao}</span>
          : <span className="rounded-full bg-[var(--cliente-soft)] px-3 py-1 text-xs font-semibold text-[var(--cliente)] tnum">vale +{m.pontosMissao + m.pontosQuiz} pts</span>}
      </div>
      <CardContent className="p-4 sm:p-5 text-sm">
        <MissionGuide me={me} m={m} onMudou={onMudou} semResumo />
      </CardContent>
    </Card>
  );
}
