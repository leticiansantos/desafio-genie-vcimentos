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
import { useIdioma, t } from '../i18n';
import { Megaphone, Sparkles } from 'lucide-react';
import { InicioJornada } from './InicioJornada';

/** Points breakdown labels come from the server in Portuguese (the same text as the rules): shown in the page language. */
const FIXOS: Record<string, string> = { Registro: 'registro', 'Tarefa agendada': 'tarefa', 'Genie One em dezembro': 'genieDez', 'Genie One em janeiro': 'genieJan',
  'Todas as missões de dezembro': 'todasDez', 'Todas as missões de janeiro': 'todasJan', 'Ideia para o Genie Pitch': 'ideia',
  'Destaque da semana na comunidade': 'destaque', 'Genie Pitch avaliado': 'pitch', 'Nota do pitch (metade da maior)': 'notaPitch', 'Pesquisa do caso': 'pesquisaCaso' };
/** "Seus casos" installs: the December extra challenge (revisit the workshop case, ask the data, answer the survey). */
function DesafioCaso({ feito, pontos }: { feito: boolean; pontos: number }) {
  const { t: tt } = useIdioma();
  return (
    <Card className="border-[var(--brand)]/40 bg-[var(--brand-soft)]/40"><CardContent className="flex flex-wrap items-center gap-3 py-4">
      <Sparkles className="size-5 shrink-0 text-[var(--brand)]" />
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--brand)]">{tt('dados.casos.desafio.selo')}</div>
        <div className="font-medium">{tt('dados.casos.desafio.titulo')}</div>
        <p className="text-sm text-muted-foreground">{feito ? tt('dados.casos.desafio.feito') : tt('dados.casos.desafio.texto', { n: pontos })}</p>
      </div>
      <Button size="sm" asChild><Link to={'/dados?aba=casos'}>{tt('dados.casos.desafio.botao')}</Link></Button>
    </CardContent></Card>
  );
}

function rotuloPonto(k: string): string {
  if (FIXOS[k]) return t(`inicio.pontosDe.${FIXOS[k]}`);
  const m = /^(Missão|Quiz) (M\d)$/.exec(k);
  if (m) return t(m[1] === 'Quiz' ? 'inicio.pontosDe.quiz' : 'inicio.pontosDe.missao', { c: m[2] });
  const l = /^Pitch: (\d+)º lugar$/.exec(k);
  return l ? t('inicio.pontosDe.lugar', { n: l[1] }) : k;
}

function InicioMissoes() {
  const { t } = useIdioma();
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
    if (r.registrouAgora) setAviso(t('inicio.registroConcluido', { pontos: me?.regras.registro ?? 50 }));
    carregar();
  }, [carregar, me?.regras.registro, t]);

  if (erro && !me) return <LoadError what={t('inicio.erroApp', { erro })} onRetry={carregar} />;
  if (!me) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><div className="grid gap-3 sm:grid-cols-3"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div><Skeleton className="h-96 w-full" /></div>;

  const p = me.participante;
  if (!p || !p.registrado) return <Registro me={me} onCadastro={carregar} onRespondida={onRespondida} />;

  // The mission shown is the one with the next step (an older open mission still pending comes first).
  const atual = missaoDoPasso ?? me.missoes.find((m) => m.codigo === me.missaoAtual) ?? null;
  // Next mission still to do that has not opened yet (one done early with a simulated date does not count).
  const proxima = me.missoes.find((m) => m.estado === 'bloqueada' && !m.status.concluida);
  const feitas = me.missoes.filter((m) => m.status.concluida).length;
  const placar = p.posicao ? t('inicio.noPlacar', { posicao: p.posicao, total: me.totalParticipantes }) : '';
  return (
    <div className="space-y-6">
      {aviso && <Alert><AlertDescription>{aviso}</AlertDescription></Alert>}
      {me.embaixador && me.missoes.filter((m) => m.aguardando).map((m) => (
        <Alert key={m.codigo} className="border-[var(--warn)] bg-[var(--warn-bg)]"><AlertDescription className="flex flex-wrap items-center justify-between gap-2">
          <span><b>{m.codigo} {t('inicio.prontaHoje')}</b> {t('inicio.modoManual')}</span>
          <Link to={'/embaixadores' + (hojeParam() ? hojeParam() + '&' : '?') + 'aba=hoje'} className="text-sm font-semibold text-[var(--brand)] hover:underline">{t('inicio.verHoje')}</Link>
        </AlertDescription></Alert>
      ))}
      <Recado me={me} />
      <PageHeader
        eyebrow={t('inicio.eyebrow', { empresa: me.empresaCurta })}
        title={t('inicio.ola', { nome: p.nome.split(' ')[0] ?? '' })}
        description={t('inicio.descricao', { area: p.area, pontos: p.pontos, placar, feitas, total: me.missoes.length })}
        actions={<>
          {me.genieOneUrl && <Button size="sm" asChild><a href={me.genieOneUrl} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />{t('inicio.abrirGenieOne')}</a></Button>}
        </>}
      />
      <ProximoPasso me={me} />
      {me.casos && <DesafioCaso feito={Boolean(p.detalhes['Pesquisa do caso'])} pontos={me.regras.pesquisaCaso} />}

      {atual && (
        <div data-tour="missao-da-vez"><MissaoCard key={atual.codigo} me={me} m={atual} onMudou={carregar} /></div>
      )}

      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="space-y-2" id="chat-programa" data-tour="chat">
          <SectionTitle aside={pp?.passo?.id === 'pergunta' && pp.missao ? <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand)]">{t('inicio.contaPara', { codigo: pp.missao.codigo })}</span>
            : pp?.passo?.id === 'quiz' ? <Button size="sm" variant="outline" onClick={() => irPara('passo-quiz')}><ArrowUp className="size-4" />{t('inicio.voltarQuiz')}</Button> : undefined}>{t('inicio.perguntaAoGenie')}</SectionTitle>
          <ProgramaChat email={me.email} sugestoes={[t('chat.sugestaoDica'), t('chat.sugestaoMissao'), me.operacao.perguntaExemplo]} onRespondida={onRespondida} />
        </div>
        <div className="space-y-2">
          {/* The full calendar lives on the Missions page: here only what comes next. */}
          <SectionTitle aside={<Button variant="link" size="sm" className="px-0" asChild><Link to={'/missoes' + hojeParam()}>{t('inicio.todasMissoes')}</Link></Button>}>{t('inicio.proximasMissoes')}</SectionTitle>
          <Card className="shadow-none py-0"><CardContent className="p-2">
            <ol>
              {me.missoes.filter((m) => !m.status.concluida && m.estado !== 'encerrada').slice(0, 3).map((m) => (
                <li key={m.codigo} className="flex items-start gap-3 rounded-lg px-3 py-2.5 text-sm">
                  <span className={`mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold ${m.estado === 'aberta' ? 'border-[var(--brand)] text-[var(--brand)]' : 'text-muted-foreground'}`}>{m.estado === 'bloqueada' ? <Lock className="size-3" /> : m.codigo.slice(1)}</span>
                  <div className="flex-1 min-w-0"><div className="font-medium">{m.titulo}</div><div className="text-xs text-muted-foreground">{m.codigo} · {m.fecha !== m.abre ? t('inicio.periodo', { ini: fmtData(m.abre), fim: fmtData(m.fecha) }) : fmtData(m.abre)}</div></div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${m.estado === 'aberta' ? 'text-[var(--brand)] bg-[var(--brand-soft)]' : m.aguardando ? 'text-[var(--warn)] bg-[var(--warn-bg)]' : 'text-muted-foreground bg-muted'}`}>{m.estado === 'aberta' ? t('inicio.aberta') : m.aguardando ? t('inicio.abreHoje') : t('inicio.emBreve')}</span>
                </li>
              ))}
              {me.missoes.every((m) => m.status.concluida || m.estado === 'encerrada') && <li className="px-3 py-2.5 text-sm text-muted-foreground">{t('inicio.semMissoes')}</li>}
            </ol>
          </CardContent></Card>
          {Object.keys(p.detalhes).length > 0 && (
            <Card className="shadow-none py-0"><CardContent className="p-5">
              <div className="eyebrow mb-3">{t('inicio.deOndePontos')}</div>
              <div className="text-sm divide-y">
                {Object.entries(p.detalhes).map(([k, v]) => <div key={k} className="flex justify-between py-1.5"><span>{rotuloPonto(k)}</span><span className="font-medium tnum">+{v}</span></div>)}
                <div className="flex justify-between pt-2 font-semibold"><span>{t('inicio.total')}</span><span className="tnum">{p.pontos}</span></div>
              </div>
            </CardContent></Card>
          )}
        </div>
      </div>

      <div className="grid gap-2 sm:gap-3 grid-cols-3" data-tour="kpis">
        <Kpi accent label={t('inicio.seusPontos')} value={String(p.pontos)} unit="pts" note={t('inicio.origemPontos', { area: p.area })} />
        <Kpi label={t('inicio.posicao')} value={p.posicao ? `${p.posicao}º` : '-'} unit={t('inicio.deTotal', { total: me.totalParticipantes })} note={me.totalParticipantes === 1 ? t('inicio.umParticipante') : t('inicio.participantes', { total: me.totalParticipantes })} />
        <Kpi label={t('inicio.missoes')} value={String(feitas)} unit={t('inicio.deTotal', { total: me.missoes.length })} progress={(feitas / me.missoes.length) * 100}
          note={proxima ? t('inicio.proximaEm', { codigo: proxima.codigo, data: fmtData(proxima.abre) }) : t('inicio.todasAbriram')} />
      </div>
    </div>
  );
}

function Registro({ me, onCadastro, onRespondida }: { me: Me; onCadastro: () => void; onRespondida: (r: { registrouAgora?: boolean }) => void }) {
  const { t } = useIdioma();
  const c = useCadastro(me);
  const { abrirTour } = useMe();
  const [erro, setErro] = useState<string | null>(null);
  const cadastrado = Boolean(me.participante);
  const salvar = async () => {
    const e = await c.salvar();
    setErro(e);
    if (!e) onCadastro();
  };
  const passos = [t('inicio.passoNome'), t('inicio.passoPergunta')];
  const sugestoes = [t('chat.sugestaoDias'), t('chat.sugestaoMissao'), t('chat.sugestaoPontos')];
  return (
    <div className="space-y-6">
      <Recado me={me} />
      <PageHeader eyebrow={t('inicio.eyebrow', { empresa: me.empresaCurta })} title={t('inicio.entrePrograma')}
        description={t('inicio.registroDescricao')}
        actions={<Button variant="outline" size="sm" onClick={abrirTour}><PlayCircle className="size-4" />{t('inicio.comoFunciona')}</Button>} />
      <Card className="shadow-none">
        <CardContent className="p-5 space-y-4 text-sm">
          <ol className="grid gap-2 sm:grid-cols-2">
            {passos.map((passo, i) => {
              const feito = i === 0 && cadastrado;
              const atual = (i === 0 && !cadastrado) || (i === 1 && cadastrado);
              return (
                <li key={passo} className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${atual ? 'border-[var(--cliente)] bg-[var(--cliente-soft)]' : ''}`}>
                  <span className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tnum ${feito ? 'bg-[var(--ok)] text-white' : atual ? 'bg-[var(--cliente)] text-white' : 'bg-muted text-muted-foreground'}`}>
                    {feito ? <Check className="size-3.5" /> : i + 1}
                  </span>
                  <span className={feito ? 'text-muted-foreground line-through' : 'font-medium'}>{passo}</span>
                </li>
              );
            })}
          </ol>
          {!cadastrado && (
            <div className="space-y-3">
              <CadastroCampos me={me} c={c} />
              <Button onClick={() => void salvar()} disabled={!c.pronto}>{t('inicio.continuar')}</Button>
            </div>
          )}
          {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
          {me.embaixadores.length > 0 && <p className="text-xs text-muted-foreground">{t('inicio.embaixadores', { nomes: me.embaixadores.join(t('inicio.eLista')) })}</p>}
        </CardContent>
      </Card>
      {cadastrado && <ProgramaChat email={me.email} sugestoes={sugestoes} onRespondida={onRespondida} />}
    </div>
  );
}

function Recado({ me }: { me: Me }) {
  const { t } = useIdioma();
  if (!me.boasVindas.trim()) return null;
  return (
    <div className="flex items-start gap-3 rounded-xl border border-[var(--cliente)] bg-[var(--cliente-soft)] px-4 py-3">
      <Megaphone className="size-4 shrink-0 mt-0.5 text-[var(--cliente)]" />
      <div className="text-sm min-w-0"><span className="font-semibold">{t('inicio.recado')}</span><span className="whitespace-pre-line">{me.boasVindas}</span></div>
    </div>
  );
}

function MissaoCard({ me, m, onMudou }: { me: Me; m: MissaoView; onMudou: () => void }) {
  const { t } = useIdioma();
  const s = m.status;
  return (
    <Card className="shadow-none py-0 gap-0 overflow-hidden border-[var(--cliente)]">
      <div className="h-1 bg-[var(--cliente)]" aria-hidden />
      <div className="px-4 sm:px-5 pt-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="eyebrow" style={{ color: 'var(--cliente)' }}>{t('inicio.missaoDaVez', { codigo: m.codigo, data: fmtData(m.fecha) })}</div>
          <div className="font-display text-xl mt-1">{m.titulo}</div>
          <p className="text-sm text-muted-foreground mt-0.5">{m.tema}</p>
        </div>
        {s.concluida
          ? <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ok-bg)] px-3 py-1 text-xs font-semibold text-[var(--ok)]"><Check className="size-3.5" />{t('inicio.missaoConcluida', { pontos: m.pontosMissao })}</span>
          : <span className="rounded-full bg-[var(--cliente-soft)] px-3 py-1 text-xs font-semibold text-[var(--cliente)] tnum">{t('inicio.vale', { pontos: m.pontosMissao + m.pontosQuiz })}</span>}
      </div>
      <CardContent className="p-4 sm:p-5 text-sm">
        <MissionGuide me={me} m={m} onMudou={onMudou} semResumo />
      </CardContent>
    </Card>
  );
}

/** Home: the "Seus dados" journey (JORNADA=dados) or the M1 to M7 missions. */
export function Inicio() {
  const { me } = useMe();
  return me?.jornada === 'dados' ? <InicioJornada /> : <InicioMissoes />;
}
