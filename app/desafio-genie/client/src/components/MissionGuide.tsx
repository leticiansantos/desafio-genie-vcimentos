import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert, AlertDescription, Button, Checkbox, Input, Label, RadioGroup, RadioGroupItem, Textarea } from '@databricks/appkit-ui/react';
import { ArrowRight, CalendarPlus, Check, ExternalLink, Lock } from 'lucide-react';
import { fmtData, hojeParam, post, type Me, type MissaoView } from '../api';
import { MissionIllustration, type Ilustracao } from './MissionIllustrations';
import { miniatura, VIDEO_INICIANTE } from '../lib/youtube';
import { irPara } from '../lib/jornada';

interface Passo {
  id: string;
  titulo: string;
  texto: string;
  pontos?: string;
  feito: boolean;
  /** Cannot be done yet: an earlier step is missing. */
  travado?: string;
  ilustracao: Ilustracao;
  acao?: ReactNode;
}

const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/**
 * Goes to the program chat: on the home page it scrolls there (the check happens on click, because the chat is
 * rendered after the mission card), elsewhere it opens the home page at the chat.
 */
function IrParaChat() {
  const navigate = useNavigate();
  const ir = () => {
    if (irPara('chat-programa')) { window.setTimeout(() => document.querySelector<HTMLTextAreaElement>('#chat-programa textarea, #chat-programa input')?.focus({ preventScroll: true }), 500); return; }
    void navigate('/' + hojeParam() + '#chat-programa');
  };
  return <Button size="sm" variant="outline" onClick={ir}>Ir para o chat do Genie <ArrowRight className="size-4" /></Button>;
}

/** The question inside the hint ("Pergunte ao Genie: 'qual linha...'"), or the quiz question itself. */
const perguntaDaDica = (dica: string, pergunta: string) => (/['"‘“]([^'"’”]{8,})['"’”]/.exec(dica)?.[1] ?? pergunta).trim();

/** Sends the hint question to the program chat (on the home page) and scrolls there; the chat has "Voltar ao quiz". */
function PerguntarDica({ pergunta }: { pergunta: string }) {
  const navigate = useNavigate();
  const ir = () => {
    if (!irPara('chat-programa')) { void navigate('/' + hojeParam() + '#chat-programa'); return; }
    window.setTimeout(() => window.dispatchEvent(new CustomEvent('missoes:perguntar', { detail: pergunta })), 450);
  };
  return <Button size="sm" variant="outline" className="shrink-0 bg-card" onClick={ir}>Perguntar a dica no chat <ArrowRight className="size-4" /></Button>;
}

/**
 * Visual guide of one mission: numbered steps with their state, what to do, a small illustration and the action.
 * modo "acao" is the open mission (steps can be done); "previa" shows the same guide without actions.
 */
export function MissionGuide({ me, m, onMudou, modo = 'acao', semResumo = false }: { me: Me; m: MissaoView; onMudou?: () => void; modo?: 'acao' | 'previa'; /** The home page already shows the next step in its own panel. */ semResumo?: boolean }) {
  const [resp, setResp] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [texto, setTexto] = useState('');
  const [ideia, setIdeia] = useState(me.ideia ?? { titulo: '', problema: '', pergunta: '', resultado: '' });
  const s = m.status;
  const acao = modo === 'acao' && m.estado === 'aberta';
  const r = me.regras;

  const [enviando, setEnviando] = useState(false);
  const act = async (url: string, body: unknown, ok: string) => {
    if (enviando) return;
    setEnviando(true);
    const res = await post(url, body).finally(() => setEnviando(false));
    if (!res.ok) setMsg({ ok: false, texto: res.error ?? 'Erro' });
    else { setMsg(res.correta === false ? { ok: false, texto: 'Ainda não. Pergunte ao Genie e tente de novo.' } : { ok: true, texto: ok }); onMudou?.(); }
  };

  const passos: Passo[] = [];
  if (m.codigo !== 'M7') {
    passos.push({
      id: 'pergunta', titulo: 'Faça uma pergunta ao Genie do programa', ilustracao: 'chat', feito: s.perguntaOk,
      texto: `No chat "Pergunte ao Genie". Use uma sugestão ou pergunte o que quiser sobre o programa ou a ${me.operacao.rotulo}. Vale quando o Genie responde.`,
      acao: <IrParaChat />,
    });
  }
  if (m.quiz) {
    const quiz = m.quiz;
    passos.push({
      id: 'quiz', titulo: `Quiz: ${quiz.pergunta}`, pontos: m.pontosQuiz ? `+${m.pontosQuiz}` : undefined, ilustracao: 'quiz', feito: s.quizOk,
      texto: `Dica: ${quiz.dica}`, travado: s.perguntaOk ? undefined : 'Libera depois da sua pergunta ao Genie (passo 1).',
      acao: (
        <div className="space-y-2">
          <RadioGroup value={resp} onValueChange={setResp} disabled={!s.perguntaOk} className="grid gap-1.5 sm:grid-cols-2">
            {quiz.opcoes.map((o) => (
              <Label key={o} htmlFor={`${m.codigo}-${o}`} className={`flex items-center gap-2 rounded-lg border px-3 py-2 font-normal cursor-pointer ${resp === o ? 'border-[var(--brand)] bg-[var(--brand-soft)]' : 'bg-card hover:bg-muted'} ${!s.perguntaOk ? 'opacity-50 cursor-not-allowed' : ''}`}>
                <RadioGroupItem value={o} id={`${m.codigo}-${o}`} />{o}
              </Label>
            ))}
          </RadioGroup>
          <Button size="sm" disabled={!resp || !s.perguntaOk || enviando} onClick={() => void act(`/api/missao/${m.codigo}/quiz`, { resposta: resp }, 'Resposta certa!')}>Responder</Button>
          {s.quizTentativas > 0 && !s.quizOk && <span className="ml-2 text-xs text-muted-foreground">Não foi dessa vez. Pergunte ao Genie e tente de novo: não há limite de tentativas.</span>}
          {s.perguntaOk && (
            <div className="mt-1 flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-dashed border-[var(--brand)] bg-[var(--brand-soft)] px-3 py-2">
              <span className="flex-1 text-xs leading-relaxed"><b>Não sabe a resposta?</b> Pergunte ao Genie no chat com a dica, veja o resultado e volte aqui para marcar.</span>
              <PerguntarDica pergunta={perguntaDaDica(quiz.dica, quiz.pergunta)} />
            </div>
          )}
        </div>
      ),
    });
  }
  if (m.codigo === 'M2') {
    passos.push({
      id: 'tarefa', titulo: 'Leve o Genie no bolso: tarefa agendada semanal', pontos: `+${r.tarefa}`, ilustracao: 'celular', feito: s.tarefa,
      texto: 'Instale o app Databricks no celular. No Genie One, peça: "toda segunda às 8h, me mande um resumo da minha área". Depois confirme aqui.',
      acao: <div className="flex items-center gap-2"><Checkbox id="tarefa" checked={s.tarefa} disabled={enviando || s.tarefa} onCheckedChange={(v) => { if (v) void act('/api/missao/M2/tarefa', {}, 'Tarefa registrada!'); }} /><Label htmlFor="tarefa">Criei a tarefa agendada</Label></div>,
    });
  }
  if (m.codigo === 'M5') {
    passos.push({
      id: 'ideia', titulo: 'Envie sua ideia para o Genie Pitch', pontos: `+${r.ideia}`, ilustracao: 'ideia', feito: Boolean(me.ideia),
      texto: 'Um problema real da sua área, a pergunta (ou o agente) que você faria ao Genie e o resultado que espera. Depois, apresente essa ideia no pitch da M7, no app.',
      acao: (
        <div className="grid gap-2 sm:grid-cols-2">
          {(['titulo', 'problema', 'pergunta', 'resultado'] as const).map((k) => (
            <div key={k} className={`space-y-1 ${k === 'titulo' ? 'sm:col-span-2' : ''}`}>
              <Label htmlFor={k} className="text-xs text-muted-foreground">{{ titulo: 'Título da ideia', problema: 'Problema', pergunta: 'Pergunta ou agente no Genie', resultado: 'Resultado esperado' }[k]}</Label>
              {k === 'titulo' ? <Input id={k} value={ideia[k]} onChange={(e) => setIdeia({ ...ideia, [k]: e.target.value })} />
                : <Textarea id={k} rows={2} value={ideia[k]} onChange={(e) => setIdeia({ ...ideia, [k]: e.target.value })} />}
            </div>
          ))}
          <div className="sm:col-span-2"><Button size="sm" disabled={enviando} onClick={() => void act('/api/missao/M5/ideia', ideia, 'Ideia enviada!')}>Enviar ideia</Button></div>
        </div>
      ),
    });
  }
  if (m.codigo === 'M6') {
    passos.push({
      id: 'treino', titulo: 'Treine o seu pitch com a banca do Genie', ilustracao: 'pitch', feito: me.pitchTreino,
      texto: 'Na página Pitch, escolha Treino e apresente seu caso em até 5 minutos, com a tela do Genie One compartilhada. O treino não tem nota: a banca diz o que melhorar. Vale um treino de pelo menos 1 minuto.',
      acao: <Button size="sm" asChild><Link to={'/pitch' + hojeParam()}>Ir para o Pitch <ArrowRight className="size-4" /></Link></Button>,
    });
  }
  if (m.codigo === 'M7') {
    passos.push({
      id: 'pitch', titulo: 'Faça o seu Genie Pitch avaliado', pontos: `até +${r.hackdayPart + (r.notaMaxPontos ?? 50)}`, ilustracao: 'pitch', feito: me.pitchAvaliado,
      texto: `Na página Pitch, escolha Avaliação. A banca de IA dá uma nota de 0 a 100; você pode repetir até ${fmtData(m.fecha)} e vale a maior nota. As 10 maiores notas ganham pontos extras e prêmios.`,
      acao: <Button size="sm" asChild><Link to={'/pitch' + hojeParam()}>Ir para o Pitch <ArrowRight className="size-4" /></Link></Button>,
    });
  }
  passos.push({
    id: 'genieone', titulo: 'Fora do app: pergunte no Genie One da sua área', pontos: `+${r.genieOneMes} no mês`, ilustracao: 'genieone', feito: s.genieOne,
    texto: 'Abra o Genie One (no navegador ou no app do celular), escolha o Genie da sua área e faça uma pergunta do seu dia a dia. Depois escreva aqui a pergunta que fez (obrigatório).',
    acao: (
      <div className="space-y-2">
        {me.genieOneUrl && <Button variant="outline" size="sm" asChild><a href={me.genieOneUrl} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />Abrir o Genie One</a></Button>}
        <Textarea rows={2} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Qual pergunta você fez? (obrigatória)" />
        <Button size="sm" variant="secondary" disabled={texto.trim().length < 5 || enviando} title={texto.trim().length < 5 ? 'Escreva a pergunta que você fez no Genie One' : undefined} onClick={() => void act(`/api/missao/${m.codigo}/genie-one`, { texto }, 'Registrado!')}>Já perguntei no Genie One</Button>
      </div>
    ),
  });

  const pendente = passos.find((p) => !p.feito);
  const proxima = me.missoes.find((x) => x.abre > m.fecha);
  // When a step is done, bring the next one into view (only in the open mission, never on the first render).
  const pendenteId = pendente?.id ?? null;
  const anterior = useRef(pendenteId);
  useEffect(() => {
    if (modo === 'acao' && anterior.current && pendenteId && anterior.current !== pendenteId) window.setTimeout(() => irPara(`passo-${pendenteId}`), 250);
    anterior.current = pendenteId;
  }, [pendenteId, modo]);
  return (
    <div>
      {modo === 'acao' && !semResumo && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/50 px-4 py-3">
          <div className="min-w-0">
            <div className="eyebrow eyebrow-brand">Próximo passo</div>
            <p className="text-sm leading-snug">
              {pendente ? `Falta: ${minuscula(pendente.titulo.replace(/^Quiz: .*/, 'responder o quiz'))}. A missão fecha em ${fmtData(m.fecha)}.`
                : proxima ? `Missão completa! Volte em ${fmtData(proxima.abre)} para a ${proxima.codigo} · ${proxima.titulo}.` : 'Você concluiu a última missão. Obrigado por participar!'}
            </p>
          </div>
          {!pendente && proxima && <Button variant="outline" size="sm" asChild><a href="/api/calendario.ics"><CalendarPlus className="size-4" />Lembrar no calendário</a></Button>}
        </div>
      )}
      <ol className="relative">
        {passos.map((p, i) => {
          const atual = acao && p === pendente;
          return (
            <li key={p.id} id={modo === 'acao' ? `passo-${p.id}` : undefined} data-tour={modo === 'acao' ? `passo-${p.id}` : undefined} className="relative flex gap-3 sm:gap-4 pb-5 last:pb-0">
              {i < passos.length - 1 && <span className={`absolute left-[15px] top-9 bottom-1 w-0.5 rounded-full ${p.feito ? 'bg-[var(--ok)]' : 'bg-border'}`} aria-hidden />}
              <span className={`relative z-10 inline-flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold tnum ${
                p.feito ? 'border-[var(--ok)] bg-[var(--ok)] text-white' : atual ? 'border-[var(--brand)] bg-[var(--brand)] text-white' : 'border-border bg-card text-muted-foreground'}`}>
                {p.feito ? <Check className="size-4" /> : p.travado && acao ? <Lock className="size-3.5" /> : i + 1}
              </span>
              <div className={`flex-1 min-w-0 rounded-xl border p-3 sm:p-4 ${atual ? 'border-[var(--brand)] bg-card shadow-sm' : p.feito ? 'border-transparent bg-[var(--ok-bg)]' : 'bg-card'}`}>
                <div className="flex flex-col md:flex-row gap-3 md:gap-5">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-medium ${p.feito ? 'text-[var(--ok)]' : ''}`}>{p.titulo}</span>
                      {p.pontos && <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tnum ${p.feito ? 'bg-card text-[var(--ok)]' : 'bg-[var(--brand-soft)] text-[var(--brand)]'}`}>{p.pontos}</span>}
                      {p.feito && <span className="text-xs text-[var(--ok)]">feito</span>}
                    </div>
                    {!p.feito && <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{p.texto}</p>}
                    {!p.feito && acao && p.travado && <p className="mt-1 text-xs text-[var(--warn)]">{p.travado}</p>}
                    {!p.feito && acao && p.acao && <div className="mt-3">{p.acao}</div>}
                  </div>
                  {!p.feito && <div className={`md:w-60 shrink-0 ${acao && p.acao ? 'hidden md:block' : ''}`}><MissionIllustration tipo={p.ilustracao} /></div>}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {(m.codigo === 'M2' || m.codigo === 'M4') && (
        <Link to={'/aprenda' + hojeParam()} className="mt-4 flex items-center gap-3 rounded-xl border bg-card p-2.5 hover:bg-muted/50 transition-colors">
          <img src={miniatura(VIDEO_INICIANTE)} alt="" loading="lazy" className="h-12 w-20 shrink-0 rounded-md object-cover bg-muted" />
          <span className="min-w-0 text-sm"><span className="eyebrow eyebrow-brand block">Vídeo recomendado · 6 min</span>Guia do Genie One para iniciantes, na área Aprenda</span>
        </Link>
      )}

      {msg && <Alert variant={msg.ok ? 'default' : 'destructive'} className="mt-3"><AlertDescription>{msg.texto}</AlertDescription></Alert>}

    </div>
  );
}
