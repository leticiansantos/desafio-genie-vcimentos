import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Alert, AlertDescription, Button, Card, CardContent, Checkbox, Label, Skeleton, Spinner } from '@databricks/appkit-ui/react';
import { ArrowLeft, Captions, CheckCircle2, ExternalLink, LogOut, Mic, MicOff, MonitorUp, RotateCcw, Square, Timer, Trophy } from 'lucide-react';
import { fmtData, getJson, hojeParam, MeusPitchesSchema, PitchConfigSchema, PitchSchema, post, type Pitch, type PitchConfig } from '../api';
import { bipe, Gravador, Speaker, Tela } from '../lib/pitchVoz';
import { LoadError, PageHeader } from '../components/ui';
import { useMe, useTourAuto } from '../lib/me';
import { Premios } from '../components/Premios';

type Fase = 'preparar' | 'abertura' | 'falando' | 'enviando' | 'avaliando' | 'resultado';
type Modo = 'treino' | 'avaliacao';
const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const TELA_CADA = 30;

/** Score bands, the same colours everywhere the pitch score shows. */
const faixa = (n: number) => (n >= 80 ? 'text-[var(--ok)]' : n >= 60 ? 'text-[var(--warn)]' : 'text-[var(--bad)]');

function Resultado({ p, cfg, melhor, onDeNovo, onVoltar }: { p: Pitch; cfg: PitchConfig; melhor: number | null; onDeNovo: () => void; onVoltar: () => void }) {
  const [verTexto, setVerTexto] = useState(false);
  const a = p.avaliacao;
  if (p.status === 'sem_fala' || !a) {
    return (
      <Card className="shadow-none"><CardContent className="p-6 space-y-3">
        <div className="font-display text-xl">Não ouvimos o seu pitch</div>
        <p className="text-sm text-muted-foreground">A transcrição ficou curta demais para avaliar. Confira se o microfone certo está ligado e fale perto dele.</p>
        <div className="flex gap-2"><Button variant="outline" onClick={onVoltar}><ArrowLeft className="size-4" />Voltar</Button><Button onClick={onDeNovo}><RotateCcw className="size-4" />Tentar de novo</Button></div>
      </CardContent></Card>
    );
  }
  const avaliacao = p.modo === 'avaliacao';
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onVoltar}><ArrowLeft className="size-4" />Voltar para a sala do pitch</Button>
        <Button variant="ghost" size="sm" asChild><Link to={'/placar' + hojeParam()}><Trophy className="size-4" />Ver o placar</Link></Button>
      </div>
      {p.status === 'anulado' && <Alert variant="destructive"><AlertDescription>Este pitch foi anulado pelos embaixadores{p.motivo ? `: ${p.motivo}` : ''}. Ele não conta para o ranking.</AlertDescription></Alert>}
      <Card className="shadow-none py-0 gap-0 overflow-hidden border-[var(--cliente)]">
        <div className="h-1 bg-[var(--cliente)]" />
        <CardContent className="p-5 flex flex-wrap items-center gap-6">
          {avaliacao ? (
            <div className="text-center">
              <div className={`font-display text-6xl tnum leading-none ${faixa(p.nota ?? 0)}`}>{p.nota}</div>
              <div className="text-xs text-muted-foreground mt-1">de 100</div>
            </div>
          ) : <span className="inline-flex size-16 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)]"><Mic className="size-8" /></span>}
          <div className="flex-1 min-w-56">
            <div className="eyebrow" style={{ color: 'var(--cliente)' }}>{avaliacao ? 'Avaliação da banca' : 'Feedback do treino · sem nota'}</div>
            <div className="font-display text-xl mt-0.5">{a.caso || 'Seu caso de uso'}</div>
            <p className="text-sm text-muted-foreground mt-1">Duração {mmss(p.duracao)}{avaliacao && melhor !== null ? ` · sua melhor nota: ${melhor}` : ''}{p.telas.length ? ` · ${p.telas.length} ${p.telas.length === 1 ? 'tela analisada' : 'telas analisadas'}` : ''}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setVerTexto(!verTexto)}><Captions className="size-4" />{verTexto ? 'Esconder' : 'Ver'} transcrição</Button>
            <Button onClick={onDeNovo}><RotateCcw className="size-4" />Tentar de novo</Button>
          </div>
        </CardContent>
      </Card>
      {verTexto && <Card className="shadow-none"><CardContent className="p-5 text-sm leading-relaxed whitespace-pre-line">{p.transcricao}</CardContent></Card>}

      <div className="grid gap-3 md:grid-cols-2">
        {cfg.rubrica.map((c) => {
          const r = a.criterios.find((x) => x.id === c.id);
          return (
            <Card key={c.id} className="shadow-none py-0 gap-0"><CardContent className="p-4 space-y-2 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{c.nome} <span className="text-xs font-normal text-muted-foreground">({c.peso}%)</span></span>
                {avaliacao && r && <span className={`font-display text-2xl tnum ${faixa(r.nota)}`}>{Math.round(r.nota)}</span>}
              </div>
              {avaliacao && r && <div className="h-1.5 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${r.nota}%` }} /></div>}
              {r?.comentario && <p>{r.comentario}</p>}
              {r?.evidencia && <p className="rounded-md bg-muted px-2.5 py-1.5 text-xs italic text-muted-foreground">“{r.evidencia}”</p>}
              {r?.faltou && <p className="text-xs"><span className="font-semibold text-[var(--warn)]">Faltou: </span>{r.faltou}</p>}
            </CardContent></Card>
          );
        })}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {a.pontos_fortes.length > 0 && (
          <Card className="shadow-none py-0 gap-0"><CardContent className="p-4">
            <div className="eyebrow mb-2">Pontos fortes</div>
            <ul className="space-y-1.5 text-sm">{a.pontos_fortes.map((t) => <li key={t} className="flex gap-2"><CheckCircle2 className="size-4 shrink-0 mt-0.5 text-[var(--ok)]" />{t}</li>)}</ul>
          </CardContent></Card>
        )}
        {a.melhorias.length > 0 && (
          <Card className="shadow-none py-0 gap-0 border-[var(--brand)]"><CardContent className="p-4">
            <div className="eyebrow eyebrow-brand mb-2">Para a próxima tentativa</div>
            <ol className="space-y-1.5 text-sm list-decimal pl-5">{a.melhorias.map((t) => <li key={t}>{t}</li>)}</ol>
          </CardContent></Card>
        )}
      </div>
    </div>
  );
}

/** Genie Pitch room: the panel introduces itself, the person speaks up to 5 minutes, the AI panel comments or scores. */
export function PitchPage() {
  const [cfg, setCfg] = useState<PitchConfig | null>(null);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [modo, setModo] = useState<Modo>('treino');
  const [entendo, setEntendo] = useState(false);
  const [fase, setFase] = useState<Fase>('preparar');
  const [restante, setRestante] = useState(300);
  const [nivel, setNivel] = useState(0);
  const [legenda, setLegenda] = useState<string[]>([]);
  const [verLegenda, setVerLegenda] = useState(true);
  const [telaOn, setTelaOn] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Pitch | null>(null);
  const [historico, setHistorico] = useState<Pitch[]>([]);
  const [melhor, setMelhor] = useState<number | null>(null);
  const [rank, setRank] = useState<{ posicao: number | null; total: number; provisorio: boolean } | null>(null);
  const { me } = useMe();
  useTourAuto('pitch', Boolean(cfg) && fase === 'preparar');
  const [bancaFala, setBancaFala] = useState(false);
  const [reavaliar, setReavaliar] = useState(false);
  const [falaBanca, setFalaBanca] = useState('');
  // Screen sharing does not exist in phone browsers: the pitch needs a computer.
  const semTela = typeof navigator === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function';

  const id = useRef<string | null>(null);
  const grav = useRef<Gravador | null>(null);
  const tela = useRef<Tela | null>(null);
  const speaker = useRef<Speaker | null>(null);
  const envios = useRef<Promise<unknown>[]>([]);
  const inicio = useRef(0);
  const timer = useRef(0);
  const alertas = useRef(new Set<number>());
  const preview = useRef<HTMLVideoElement>(null);
  const encerrar = useRef<() => void>(() => {});
  const bancaFalou = useRef(false);
  const faseRef = useRef<Fase>('preparar');
  const comecarRef = useRef<() => void>(() => {});

  const carregarHistorico = useCallback(() => {
    getJson('/api/pitch/meus' + hojeParam(), MeusPitchesSchema).then((d) => { setHistorico(d.pitches); setMelhor(d.melhor); setRank({ posicao: d.posicao, total: d.totalRanking, provisorio: d.provisorio }); }).catch(() => {});
  }, []);
  useEffect(() => {
    getJson('/api/pitch/config' + hojeParam(), PitchConfigSchema).then((c) => { setCfg(c); setRestante(c.duracaoMax); }).catch((e: Error) => setErroCarga(e.message));
    carregarHistorico();
  }, [carregarHistorico]);

  // Leaving the page mid-pitch closes the microphone and the screen share.
  useEffect(() => () => {
    window.clearInterval(timer.current); grav.current?.fechar(); tela.current?.fechar(); speaker.current?.stop();
    if (id.current && faseRef.current !== 'resultado' && faseRef.current !== 'preparar') navigator.sendBeacon(`/api/pitch/${id.current}/cancelar`);
  }, []);

  const enviarTela = useCallback(() => {
    const img = tela.current?.quadro();
    if (img && id.current) envios.current.push(post(`/api/pitch/${id.current}/tela`, { imagem: img }));
  }, []);

  /** Asks the panel to evaluate; on failure the speech is kept and the person can retry without speaking again. */
  const avaliarAgora = useCallback(async () => {
    if (!id.current) return;
    setFase('avaliando'); setErro(null); setReavaliar(false);
    const r = await post(`/api/pitch/${id.current}/fim`, {});
    if (!r.ok) { setErro(r.error ?? 'Erro na avaliação'); setReavaliar(true); setFase('preparar'); return; }
    const p = await getJson(`/api/pitch/${id.current}`, PitchSchema);
    setResultado(p); setFase('resultado'); carregarHistorico();
  }, [carregarHistorico]);

  const finalizar = useCallback(async (porTempo: boolean) => {
    window.clearInterval(timer.current);
    if (!id.current) return;
    setFase('enviando');
    grav.current?.parar();
    if (tela.current?.aberta) enviarTela();
    const fim = porTempo ? 'Tempo encerrado. Obrigada, já estou avaliando o seu pitch.' : 'Obrigada, já estou avaliando o seu pitch.';
    setFalaBanca(fim);
    speaker.current?.say(fim);
    await Promise.allSettled(envios.current);
    grav.current?.fechar(); tela.current?.fechar(); setTelaOn(false);
    setFase('avaliando');
    await avaliarAgora();
  }, [enviarTela, avaliarAgora]);

  useEffect(() => { encerrar.current = () => { void finalizar(false); }; }, [finalizar]);

  const comecarFala = useCallback(() => {
    if (faseRef.current !== 'abertura') return;
    faseRef.current = 'falando';
    grav.current?.iniciar();
    inicio.current = Date.now();
    alertas.current = new Set();
    setFase('falando');
    const max = cfg?.duracaoMax ?? 300;
    timer.current = window.setInterval(() => {
      const passou = (Date.now() - inicio.current) / 1000;
      const r = Math.ceil(max - passou);
      setRestante(r);
      for (const marco of [60, 30]) if (r <= marco && !alertas.current.has(marco)) { alertas.current.add(marco); bipe(marco === 60 ? 660 : 880, 250); }
      if (r <= 10 && r > 0 && !alertas.current.has(r)) { alertas.current.add(r); bipe(1000, 90); }
      if (tela.current?.aberta && Math.floor(passou) > 0 && Math.floor(passou) % TELA_CADA === 5 && !alertas.current.has(1000 + Math.floor(passou))) {
        alertas.current.add(1000 + Math.floor(passou)); enviarTela();
      }
      if (r <= 0) void finalizar(true);
    }, 250);
  }, [cfg, enviarTela, finalizar]);

  const iniciar = async () => {
    if (!cfg) return;
    setErro(null); setLegenda([]); setResultado(null); envios.current = [];
    const g = new Gravador({
      onNivel: setNivel,
      onPerdido: () => { setErro('O microfone parou de responder. O pitch foi encerrado com o que já foi ouvido.'); encerrar.current(); },
      onTrecho: (wav, segundos, ordem) => {
        const pid = id.current;
        if (!pid) return;
        const envio = fetch(`/api/pitch/${pid}/trecho?ordem=${ordem}&segundos=${segundos.toFixed(1)}`, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav })
          .then(async (r) => { const j = (await r.json().catch(() => ({}))) as { texto?: string }; if (j.texto) setLegenda((l) => { const n = [...l]; n[ordem] = j.texto ?? ''; return n; }); });
        envios.current.push(envio);
      },
    });
    try { await g.abrir(); } catch { setErro('Não foi possível usar o microfone. Libere o acesso ao microfone no navegador e tente de novo.'); return; }
    grav.current = g;
    const res = await fetch('/api/pitch' + hojeParam(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modo }) });
    const j = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
    if (!res.ok || !j.id) { g.fechar(); setErro(j.error ?? 'Não foi possível iniciar'); return; }
    id.current = j.id;
    bancaFalou.current = false;
    const sp = new Speaker((s) => {
      if (s) bancaFalou.current = true;
      setBancaFala(s);
      // The opening ended: the clock starts now.
      if (!s && bancaFalou.current && faseRef.current === 'abertura') comecarRef.current();
    }, cfg.temVoz ? {
      fetchAudio: async (frase, signal) => {
        const res = await fetch('/api/pitch-voz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ frase }), signal });
        if (!res.ok) throw new Error('voz');
        return res.arrayBuffer();
      },
    } : {});
    sp.unlock();
    speaker.current = sp;
    setRestante(cfg.duracaoMax);
    faseRef.current = 'abertura';
    setFase('abertura');
    setFalaBanca(cfg.abertura);
    sp.say(cfg.abertura);
  };

  // The timer starts when the panel finishes the opening; if there is no voice at all, after a few seconds.
  useEffect(() => {
    faseRef.current = fase;
    comecarRef.current = comecarFala;
    if (fase !== 'abertura') return;
    const t = window.setTimeout(comecarFala, speaker.current?.available ? 25_000 : 4_000);
    return () => window.clearTimeout(t);
  }, [fase, comecarFala]);

  const voltar = () => { setFase('preparar'); setResultado(null); setRestante(cfg?.duracaoMax ?? 300); faseRef.current = 'preparar'; };

  /** Leave the room mid-pitch: nothing is evaluated and the attempt does not count. */
  const cancelar = () => {
    if (!window.confirm('Sair do pitch agora? Esta tentativa não será avaliada.')) return;
    window.clearInterval(timer.current);
    speaker.current?.stop(); grav.current?.fechar(); pararTela();
    if (id.current) void post(`/api/pitch/${id.current}/cancelar`, {});
    id.current = null; faseRef.current = 'preparar';
    setFase('preparar'); setRestante(cfg?.duracaoMax ?? 300); setLegenda([]);
  };

  const compartilhar = async () => {
    const t = new Tela();
    try {
      const s = await t.abrir(() => { setTelaOn(false); if (faseRef.current === 'falando') setErro('O compartilhamento da tela parou. Compartilhe a tela do Genie One de novo para a banca ver a sua demonstração.'); });
      tela.current = t; setTelaOn(true);
      if (preview.current) { preview.current.srcObject = s; void preview.current.play(); }
    } catch (e) {
      // Cancelling the picker is fine; anything else is shown.
      if ((e as Error).name !== 'NotAllowedError' && (e as Error).name !== 'AbortError') setErro('Não foi possível compartilhar a tela neste navegador. Use o Chrome ou o Edge num computador.');
    }
  };
  function pararTela() { tela.current?.fechar(); tela.current = null; setTelaOn(false); }

  if (erroCarga) return <LoadError what={`Não foi possível carregar o pitch: ${erroCarga}`} onRetry={() => window.location.reload()} />;
  if (!cfg) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-96" /><Skeleton className="h-96" /></div></div>;

  const emCurso = fase === 'abertura' || fase === 'falando' || fase === 'enviando' || fase === 'avaliando';
  const bloqueado = !cfg.aberto || !cfg.temFala;
  const alerta = fase === 'falando' ? (restante <= 30 ? 'vermelho' : restante <= 60 ? 'amarelo' : null) : null;
  const progresso = ((cfg.duracaoMax - restante) / cfg.duracaoMax) * 100;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Pitch avaliado por IA, no app" title="Genie Pitch"
        description={`Apresente seu caso de uso do Genie em até ${cfg.duracaoMax / 60} minutos para a banca de IA, mostrando a tela do Genie One. Treine quantas vezes quiser; na avaliação vale a sua maior nota.`}
        actions={emCurso ? (
          <Button variant="outline" size="sm" onClick={cancelar} disabled={fase === 'enviando' || fase === 'avaliando'}><LogOut className="size-4" />Sair sem avaliar</Button>
        ) : (
          <>
            {melhor !== null && <span className="rounded-full border bg-card px-3 py-1 text-xs tnum">Maior nota <b className={faixa(melhor)}>{melhor}</b>{rank?.posicao ? ` · ${rank.posicao}º de ${rank.total}${rank.provisorio ? ' (provisório)' : ''}` : ''}</span>}
            <Button variant="ghost" size="sm" asChild><Link to={'/' + hojeParam()}><ArrowLeft className="size-4" />Voltar ao início</Link></Button>
          </>
        )} />

      {fase === 'resultado' && resultado ? (
        <Resultado p={resultado} cfg={cfg} melhor={melhor} onVoltar={voltar} onDeNovo={voltar} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
          {semTela && (
            <Alert className="lg:col-span-2"><AlertDescription>O Genie Pitch precisa de um computador: o celular não permite compartilhar a tela do Genie One. Use o Chrome ou o Edge no computador. Aqui você pode ler a rubrica e se preparar.</AlertDescription></Alert>
          )}
          {/* Scenario, persona and rubric: after the stage on small screens, so the start button comes first */}
          <Card className="shadow-none py-0 gap-0 bg-muted/40 order-2 lg:order-none"><CardContent className="p-5 space-y-5">
            <div>
              <div className="eyebrow mb-1.5">Cenário</div>
              <div className="flex items-center gap-2.5 rounded-lg border bg-card px-3 py-2.5"><Trophy className="size-4 text-[var(--lava)]" /><span className="font-medium">Genie Pitch · pitch avaliado no app</span></div>
            </div>
            <div>
              <div className="eyebrow mb-1.5">Banca</div>
              <div className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2.5">
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-[var(--brand-soft)]"><img src="/brand/genie.svg" alt="" className="size-6" /></span>
                <div className="min-w-0"><div className="font-medium flex items-center gap-2">Banca do Genie <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[var(--brand)]">CRÍTICA</span></div>
                  <div className="text-xs text-muted-foreground">Diretoria que decide se o caso merece escalar</div></div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm"><Timer className="size-4" /><span className="font-semibold">A IA encerra o pitch após:</span> {cfg.duracaoMax / 60} minutos</div>
            <div data-tour="pitch-modo">
              <div className="eyebrow mb-1.5">Modo</div>
              <div className="grid grid-cols-2 gap-2">
                {([['treino', 'Treino', 'Sem nota. Feedback do que melhorar.'], ['avaliacao', 'Avaliação', 'Vale para o ranking. Conta a maior nota.']] as const).map(([k, t, d]) => (
                  <button key={k} type="button" disabled={emCurso} onClick={() => setModo(k)} aria-pressed={modo === k}
                    className={`rounded-lg border p-3 text-left text-sm transition-colors ${modo === k ? 'border-[var(--brand)] bg-[var(--brand-soft)]' : 'bg-card hover:bg-muted'}`}>
                    <span className="block font-medium">{t}</span><span className="block text-xs text-muted-foreground">{d}</span>
                  </button>
                ))}
              </div>
            </div>
            <div data-tour="pitch-rubrica">
              <div className="eyebrow mb-1.5">Rubrica</div>
              <ul className="space-y-2.5 text-sm">
                {cfg.rubrica.map((c) => (
                  <li key={c.id} className="flex gap-2"><CheckCircle2 className="size-4 shrink-0 mt-0.5 text-[var(--brand)]" />
                    <span><span className="font-semibold">{c.nome} ({c.peso}%)</span><span className="block text-muted-foreground">{c.procura}</span></span></li>
                ))}
              </ul>
            </div>
            <details className="text-sm"><summary className="cursor-pointer font-medium">Exemplo de pitch que tira cerca de 90</summary><p className="mt-2 text-muted-foreground leading-relaxed">{cfg.exemplo}</p></details>
            <div>
              <div className="eyebrow mb-1.5">Prêmios das 10 maiores notas</div>
              <Premios compacto />
            </div>
          </CardContent></Card>

          {/* Stage */}
          <div className="space-y-3 order-1 lg:order-none" data-tour="pitch-palco">
            <div className={`relative overflow-hidden rounded-2xl border p-3 bg-[var(--brand-soft)]/40 ${alerta === 'vermelho' ? 'border-[var(--bad)] ring-2 ring-[var(--bad)]/40' : alerta === 'amarelo' ? 'border-[var(--warn)] ring-2 ring-[var(--warn)]/40' : ''}`}>
              <div className="relative aspect-video rounded-xl border bg-card overflow-hidden">
                <video ref={preview} muted playsInline className={`absolute inset-0 size-full object-contain bg-black ${telaOn ? '' : 'hidden'}`} />
                {!telaOn && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center px-6">
                    {fase === 'preparar' && <p className="text-sm text-muted-foreground">Compartilhe a tela do Genie One para ela aparecer aqui. A banca fará uma breve introdução antes de você apresentar.</p>}
                    {fase === 'abertura' && <p className="text-sm font-medium">A banca está falando…</p>}
                    {fase === 'falando' && <p className="text-sm text-muted-foreground">Fale à vontade. A banca não vai interromper.</p>}
                    {(fase === 'enviando' || fase === 'avaliando') && <p className="flex items-center gap-2 text-sm font-medium"><Spinner />A banca está avaliando o seu pitch…</p>}
                  </div>
                )}
                <div className="absolute left-3 top-3 flex items-center gap-2 rounded-xl border bg-card/95 px-2.5 py-2 shadow-sm">
                  <span className={`relative inline-flex size-9 items-center justify-center rounded-full bg-[var(--brand-soft)] ${bancaFala ? 'ring-2 ring-[var(--brand)] animate-pulse' : ''}`}><img src="/brand/genie.svg" alt="" className="size-5" /></span>
                  <span className="text-xs leading-tight"><span className="block font-semibold text-[var(--brand)]">Banca do Genie</span><span className="text-muted-foreground">{bancaFala ? 'falando' : fase === 'falando' ? 'ouvindo' : 'aguardando'}</span></span>
                </div>
                {(fase === 'falando' || fase === 'abertura') && (
                  <div className={`absolute right-3 top-3 rounded-xl px-3 py-1.5 font-display text-2xl tnum shadow-sm ${alerta === 'vermelho' ? 'bg-[var(--bad)] text-white' : alerta === 'amarelo' ? 'bg-[var(--warn)] text-white' : 'bg-card/95'}`}><span aria-live="off">{mmss(restante)}</span></div>
                )}
                {fase === 'falando' && (
                  <div className="absolute bottom-3 left-3 flex items-end gap-0.5 h-6" aria-hidden>
                    {([['a', 0.5], ['b', 0.8], ['c', 1], ['d', 0.8], ['e', 0.5]] as const).map(([chave, k]) => <span key={chave} className="w-1.5 rounded-full bg-[var(--ok)] transition-all" style={{ height: `${Math.max(12, Math.min(100, nivel * 100 * k))}%` }} />)}
                  </div>
                )}
                {fase === 'falando' && restante <= 60 && (
                  <div className={`absolute inset-x-0 bottom-0 px-4 py-1.5 text-center text-xs font-semibold text-white ${alerta === 'vermelho' ? 'bg-[var(--bad)]' : 'bg-[var(--warn)]'}`}>
                    {restante <= 10 ? `Encerrando em ${restante}…` : restante <= 30 ? 'Últimos 30 segundos: conclua com o resultado e o próximo passo' : 'Falta 1 minuto'}
                  </div>
                )}
              </div>
              {fase === 'falando' && <div className="mt-2 h-1 rounded-full bg-muted overflow-hidden"><div className={`h-full ${alerta === 'vermelho' ? 'bg-[var(--bad)]' : alerta === 'amarelo' ? 'bg-[var(--warn)]' : 'bg-[var(--brand)]'}`} style={{ width: `${progresso}%` }} /></div>}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button variant="outline" size="icon" disabled aria-label="Microfone">{emCurso ? <Mic className="size-4 text-[var(--ok)]" /> : <MicOff className="size-4" />}</Button>
              <Button variant={verLegenda ? 'secondary' : 'outline'} size="icon" onClick={() => setVerLegenda(!verLegenda)} aria-label="Legenda ao vivo" aria-pressed={verLegenda} title="Legenda ao vivo"><Captions className="size-4" /></Button>
              <Button variant={telaOn ? 'secondary' : 'outline'} size="icon" onClick={() => void (telaOn ? Promise.resolve(pararTela()) : compartilhar())} disabled={fase === 'enviando' || fase === 'avaliando'} aria-label="Compartilhar a tela do Genie One" aria-pressed={telaOn} title={telaOn ? 'Parar de compartilhar' : 'Compartilhar a tela do Genie One'}><MonitorUp className="size-4" /></Button>
              {fase === 'falando' ? (
                <Button className="min-w-44 bg-[var(--bad)] hover:bg-[var(--bad)]/90" onClick={() => { if (window.confirm('Encerrar o pitch agora e enviar para a banca avaliar?')) void finalizar(false); }}><Square className="size-4 fill-current" />Encerrar pitch</Button>
              ) : (
                <Button data-tour="pitch-iniciar" className="min-w-44" disabled={bloqueado || semTela || !entendo || !telaOn || emCurso} onClick={() => void iniciar()} title={!telaOn ? 'Compartilhe a tela do Genie One para iniciar' : undefined}>{emCurso ? <Spinner /> : <Mic className="size-4" />}Iniciar {modo === 'treino' ? 'treino' : 'avaliação'}</Button>
              )}
            </div>
            {fase === 'preparar' && !bloqueado && !semTela && (!entendo || !telaOn) && (
              <p className="text-center text-xs text-muted-foreground" aria-live="polite">Para iniciar, falta: {[!telaOn && 'compartilhar a tela do Genie One', !entendo && 'marcar o aceite'].filter(Boolean).join(' e ')}.</p>
            )}

            {/* What the panel says, also in text (for whoever cannot hear it) */}
            {falaBanca && (fase === 'abertura' || fase === 'enviando' || fase === 'avaliando') && (
              <p className="rounded-lg bg-[var(--brand-soft)] px-3 py-2 text-sm" aria-live="polite"><b>Banca:</b> {falaBanca}</p>
            )}
            {/* Screen readers hear the time only at the alerts, not every second */}
            <span className="sr-only" aria-live="assertive">{fase === 'falando' && (restante === 60 || restante === 30 || restante === 10) ? `Faltam ${restante} segundos` : ''}</span>
            {verLegenda && legenda.filter(Boolean).length > 0 && (
              <Card className="shadow-none py-0 gap-0"><CardContent className="p-3 text-xs text-muted-foreground max-h-32 overflow-y-auto leading-relaxed">{legenda.filter(Boolean).join(' ')}</CardContent></Card>
            )}
            {verLegenda && fase === 'falando' && legenda.length === 0 && <p className="text-center text-xs text-muted-foreground">A legenda aparece a cada minuto de fala.</p>}

            {erro && <Alert variant="destructive"><AlertDescription className="flex flex-wrap items-center gap-2">{erro}{reavaliar && <Button size="sm" variant="outline" className="h-7" onClick={() => void avaliarAgora()}>Avaliar de novo</Button>}</AlertDescription></Alert>}
            {!cfg.temFala && <Alert><AlertDescription>Esta instalação ainda não tem o modelo de fala configurado. Fale com os embaixadores.</AlertDescription></Alert>}
            {cfg.temFala && !cfg.aberto && <Alert><AlertDescription>O pitch abre de {fmtData(cfg.janela.abre)} a {fmtData(cfg.janela.fecha)}. Até lá, prepare sua história com a rubrica ao lado.</AlertDescription></Alert>}

            {fase === 'preparar' && (
              <Card data-tour="pitch-preparar" className="shadow-none py-0 gap-0"><CardContent className="p-4 space-y-3 text-sm">
                <div className="eyebrow eyebrow-brand">Antes de iniciar</div>
                <ol className="space-y-2.5">
                  <li className="flex flex-wrap items-center gap-2"><span className="inline-flex size-5 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[11px] font-semibold text-[var(--brand)]">1</span>
                    <span className="flex-1 min-w-48">Abra o Genie One numa aba e deixe pronta a pergunta que você vai mostrar.</span>
                    {me?.genieOneUrl && <Button size="sm" variant="outline" asChild><a href={me.genieOneUrl} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />Abrir o Genie One</a></Button>}</li>
                  <li className="flex flex-wrap items-center gap-2"><span className={`inline-flex size-5 items-center justify-center rounded-full text-[11px] font-semibold ${telaOn ? 'bg-[var(--ok)] text-white' : 'bg-[var(--brand-soft)] text-[var(--brand)]'}`}>{telaOn ? '✓' : '2'}</span>
                    <span className="flex-1 min-w-48">Compartilhe a aba do Genie One (<b>obrigatório</b>). Durante o pitch, explique a pergunta que fez e o resultado da resposta.</span>
                    <Button size="sm" variant={telaOn ? 'secondary' : 'default'} onClick={() => void (telaOn ? Promise.resolve(pararTela()) : compartilhar())}><MonitorUp className="size-4" />{telaOn ? 'Tela compartilhada' : 'Compartilhar a tela'}</Button></li>
                  <li className="flex items-start gap-2"><span className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${entendo ? 'bg-[var(--ok)] text-white' : 'bg-[var(--brand-soft)] text-[var(--brand)]'}`}>{entendo ? '✓' : '3'}</span>
                    <Label htmlFor="entendo" className="flex flex-1 items-start gap-2 font-normal leading-snug cursor-pointer">
                      <Checkbox id="entendo" checked={entendo} onCheckedChange={(v) => setEntendo(v === true)} className="mt-0.5" />
                      <span>Entendo que o áudio e a tela <b>não são gravados</b>: a banca vê quadros da tela e guarda só a descrição. Ficam no programa o texto transcrito e a avaliação, que os embaixadores podem ler.</span>
                    </Label></li>
                </ol>
              </CardContent></Card>
            )}
          </div>
        </div>
      )}

      {historico.length > 0 && fase !== 'falando' && (
        <section>
          <div className="eyebrow mb-2">Suas tentativas{melhor !== null ? ` · melhor nota ${melhor}` : ''}</div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {historico.slice(0, 9).map((p) => (
              <button key={p.id} type="button" onClick={() => { setResultado(p); setFase('resultado'); }}
                className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left hover:bg-muted/50">
                <span className={`font-display text-xl tnum w-10 text-center ${p.nota !== null ? faixa(p.nota) : 'text-muted-foreground'}`}>{p.modo === 'avaliacao' && p.nota !== null ? p.nota : p.status === 'anulado' ? '×' : '•'}</span>
                <span className="min-w-0"><span className="block text-sm font-medium truncate">{p.caso || (p.status === 'sem_fala' ? 'Sem fala' : 'Pitch')}</span>
                  <span className="block text-xs text-muted-foreground">{p.modo === 'treino' ? 'Treino' : p.status === 'anulado' ? 'Anulado pelos embaixadores' : 'Avaliação'} · {new Date(p.iniciadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · {mmss(p.duracao)}</span></span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
