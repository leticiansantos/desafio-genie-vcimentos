import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Alert, AlertDescription, Button, Card, CardContent, Checkbox, Label, Skeleton, Spinner } from '@databricks/appkit-ui/react';
import { ArrowLeft, Captions, CheckCircle2, ExternalLink, LogOut, Mic, MicOff, MonitorUp, RotateCcw, Square, Timer, Trophy } from 'lucide-react';
import { fmtData, getJson, hojeParam, MeusPitchesSchema, PitchConfigSchema, PitchSchema, post, type Pitch, type PitchConfig } from '../api';
import { bipe, Gravador, Speaker, Tela } from '../lib/pitchVoz';
import { LoadError, PageHeader } from '../components/ui';
import { useMe, useTourAuto } from '../lib/me';
import { pitchAberto } from '../lib/nav';
import { Premios } from '../components/Premios';
import { PremiosJornada } from '../components/PremiosJornada';
import { InscricaoPitch, type Inscricao } from '../components/InscricaoPitch';
import { z } from 'zod';
import { idiomaAtual, localeAtual, useIdioma } from '../i18n';

type Fase = 'preparar' | 'abertura' | 'falando' | 'enviando' | 'avaliando' | 'resultado';
type Modo = 'treino' | 'avaliacao';
const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const TELA_CADA = 30;

/** Score bands, the same colours everywhere the pitch score shows. */
const faixa = (n: number) => (n >= 80 ? 'text-[var(--ok)]' : n >= 60 ? 'text-[var(--warn)]' : 'text-[var(--bad)]');

function Resultado({ p, cfg, melhor, onDeNovo, onVoltar }: { p: Pitch; cfg: PitchConfig; melhor: number | null; onDeNovo: () => void; onVoltar: () => void }) {
  const { t } = useIdioma();
  const [verTexto, setVerTexto] = useState(false);
  const a = p.avaliacao;
  if (p.status === 'sem_fala' || !a) {
    return (
      <Card className="shadow-none"><CardContent className="p-6 space-y-3">
        <div className="font-display text-xl">{t('pitch.resultado.semFala')}</div>
        <p className="text-sm text-muted-foreground">{t('pitch.resultado.semFalaTexto')}</p>
        <div className="flex gap-2"><Button variant="outline" onClick={onVoltar}><ArrowLeft className="size-4" />{t('pitch.resultado.voltar')}</Button><Button onClick={onDeNovo}><RotateCcw className="size-4" />{t('pitch.resultado.tentarDeNovo')}</Button></div>
      </CardContent></Card>
    );
  }
  const avaliacao = p.modo === 'avaliacao' || p.modo === 'teste';
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onVoltar}><ArrowLeft className="size-4" />{t('pitch.resultado.voltarSala')}</Button>
        <Button variant="ghost" size="sm" asChild><Link to={'/placar' + hojeParam()}><Trophy className="size-4" />{t('pitch.resultado.verPlacar')}</Link></Button>
      </div>
      {p.status === 'anulado' && <Alert variant="destructive"><AlertDescription>{p.motivo ? t('pitch.resultado.anuladoMotivo', { motivo: p.motivo }) : t('pitch.resultado.anulado')}</AlertDescription></Alert>}
      <Card className="shadow-none py-0 gap-0 overflow-hidden border-[var(--cliente)]">
        <div className="h-1 bg-[var(--cliente)]" />
        <CardContent className="p-5 flex flex-wrap items-center gap-6">
          {avaliacao ? (
            <div className="text-center">
              <div className={`font-display text-6xl tnum leading-none ${faixa(p.nota ?? 0)}`}>{p.nota}</div>
              <div className="text-xs text-muted-foreground mt-1">{t('pitch.resultado.deCem')}</div>
            </div>
          ) : <span className="inline-flex size-16 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)]"><Mic className="size-8" /></span>}
          <div className="flex-1 min-w-56">
            <div className="eyebrow" style={{ color: 'var(--cliente)' }}>{avaliacao ? t('pitch.resultado.avaliacaoBanca') : t('pitch.resultado.feedbackTreino')}</div>
            <div className="font-display text-xl mt-0.5">{a.caso || t('pitch.resultado.casoPadrao')}</div>
            <p className="text-sm text-muted-foreground mt-1">{t('pitch.resultado.duracao', { tempo: mmss(p.duracao) })}{avaliacao && melhor !== null ? t('pitch.resultado.melhorNota', { n: melhor }) : ''}{p.telas.length ? ' · ' + (p.telas.length === 1 ? t('pitch.resultado.telaAnalisada', { n: p.telas.length }) : t('pitch.resultado.telasAnalisadas', { n: p.telas.length })) : ''}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setVerTexto(!verTexto)}><Captions className="size-4" />{verTexto ? t('pitch.resultado.esconderTranscricao') : t('pitch.resultado.verTranscricao')}</Button>
            <Button onClick={onDeNovo}><RotateCcw className="size-4" />{t('pitch.resultado.tentarDeNovo')}</Button>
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
              {r?.faltou && <p className="text-xs"><span className="font-semibold text-[var(--warn)]">{t('pitch.resultado.faltou')} </span>{r.faltou}</p>}
            </CardContent></Card>
          );
        })}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {a.pontos_fortes.length > 0 && (
          <Card className="shadow-none py-0 gap-0"><CardContent className="p-4">
            <div className="eyebrow mb-2">{t('pitch.resultado.pontosFortes')}</div>
            <ul className="space-y-1.5 text-sm">{a.pontos_fortes.map((x) => <li key={x} className="flex gap-2"><CheckCircle2 className="size-4 shrink-0 mt-0.5 text-[var(--ok)]" />{x}</li>)}</ul>
          </CardContent></Card>
        )}
        {a.melhorias.length > 0 && (
          <Card className="shadow-none py-0 gap-0 border-[var(--brand)]"><CardContent className="p-4">
            <div className="eyebrow eyebrow-brand mb-2">{t('pitch.resultado.paraProxima')}</div>
            <ol className="space-y-1.5 text-sm list-decimal pl-5">{a.melhorias.map((x) => <li key={x}>{x}</li>)}</ol>
          </CardContent></Card>
        )}
      </div>
    </div>
  );
}

/** Genie Pitch room: the panel introduces itself, the person speaks up to 5 minutes, the AI panel comments or scores. */
export function PitchPage() {
  const { t, idioma } = useIdioma();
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
  const [genieAberto, setGenieAberto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Pitch | null>(null);
  const [historico, setHistorico] = useState<Pitch[]>([]);
  const [melhor, setMelhor] = useState<number | null>(null);
  const [rank, setRank] = useState<{ posicao: number | null; total: number; provisorio: boolean } | null>(null);
  const { me } = useMe();
  // "Seus dados" journey: the pitch is for people signed up; the theme comes from the sign-up.
  const [insc, setInsc] = useState<{ carregado: boolean; i: Inscricao | null; area: string | null }>({ carregado: false, i: null, area: null });
  const [editarInsc, setEditarInsc] = useState(false);
  const [erroInsc, setErroInsc] = useState<string | null>(null);
  const carregarInsc = useCallback(() => {
    getJson('/api/jornada' + hojeParam(), z.object({ inscricao: z.object({ tema: z.string(), casoId: z.string().nullable(), fonte: z.string(), problema: z.string(), camiseta: z.string(), unidade: z.string() }).nullable(),
      area: z.object({ nome: z.string() }).nullable() }))
      .then((x) => { setErroInsc(null); setInsc({ carregado: true, i: x.inscricao, area: x.area?.nome ?? null }); }).catch((e: Error) => setErroInsc(e.message));
  }, []);
  useEffect(() => { if (me?.jornada === 'dados') carregarInsc(); }, [me?.jornada, carregarInsc]);
  const semInscricao = me?.jornada === 'dados' && insc.carregado && !insc.i;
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
  const montado = useRef(true);
  const comecarRef = useRef<() => void>(() => {});

  const carregarHistorico = useCallback(() => {
    getJson('/api/pitch/meus' + hojeParam(), MeusPitchesSchema).then((d) => { setHistorico(d.pitches); setMelhor(d.melhor); setRank({ posicao: d.posicao, total: d.totalRanking, provisorio: d.provisorio }); }).catch(() => {});
  }, []);
  useEffect(() => {
    getJson('/api/pitch/config' + hojeParam(), PitchConfigSchema).then((c) => { setCfg(c); setRestante(c.duracaoMax); }).catch((e: Error) => setErroCarga(e.message));
    carregarHistorico();
  }, [carregarHistorico, idioma]); // rubric, panel lines and example come in the page language

  // Leaving the page mid-pitch closes the microphone and the screen share.
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      window.clearInterval(timer.current); grav.current?.fechar(); tela.current?.fechar();
      const emCurso = Boolean(id.current) && faseRef.current !== 'resultado' && faseRef.current !== 'preparar';
      // Out of the room before the speaker stops: stopping the opening must not start the clock.
      faseRef.current = 'preparar';
      speaker.current?.stop();
      if (emCurso) navigator.sendBeacon(`/api/pitch/${id.current}/cancelar`);
    };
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
    if (!r.ok) { setErro(r.error ?? t('pitch.erroAvaliacao')); setReavaliar(true); setFase('preparar'); return; }
    try {
      const p = await getJson(`/api/pitch/${id.current}`, PitchSchema);
      setResultado(p); setFase('resultado'); carregarHistorico();
    } catch { setErro(t('pitch.erroResultado')); setReavaliar(true); setFase('preparar'); }
  }, [carregarHistorico, t]);

  const finalizar = useCallback(async (porTempo: boolean) => {
    window.clearInterval(timer.current);
    if (!id.current) return;
    setFase('enviando');
    grav.current?.parar();
    if (tela.current?.aberta) enviarTela();
    const fim = porTempo ? t('pitch.fimTempo') : t('pitch.fim');
    setFalaBanca(fim);
    speaker.current?.say(fim);
    const falhas = (await Promise.allSettled(envios.current)).filter((x) => x.status === 'rejected').length;
    grav.current?.fechar(); tela.current?.fechar(); setTelaOn(false);
    setFase('avaliando');
    await avaliarAgora();
    if (falhas) setErro(t('pitch.erroTrechos', { n: falhas }));
  }, [enviarTela, avaliarAgora, t]);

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
      onPerdido: () => { setErro(t('pitch.erroMicParou')); encerrar.current(); },
      onTrecho: (wav, segundos, ordem) => {
        const pid = id.current;
        if (!pid) return;
        const envio = fetch(`/api/pitch/${pid}/trecho?ordem=${ordem}&segundos=${segundos.toFixed(1)}`, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav })
          .then(async (r) => {
            const j = (await r.json().catch(() => ({}))) as { texto?: string; error?: string };
            // A rejected piece is counted: the evaluation still runs, but the person is told part of the speech was lost.
            if (!r.ok) throw new Error(j.error ?? `trecho ${ordem}: ${r.status}`);
            if (j.texto) setLegenda((l) => { const n = [...l]; n[ordem] = j.texto ?? ''; return n; });
          });
        envios.current.push(envio);
      },
    });
    try { await g.abrir(); } catch { g.fechar(); if (montado.current) setErro(t('pitch.erroMic')); return; }
    // Left the page while the browser asked for the microphone: close it, nobody is listening.
    if (!montado.current) { g.fechar(); return; }
    grav.current = g;
    let res: Response;
    try { res = await fetch('/api/pitch' + hojeParam(), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Idioma': idiomaAtual() }, body: JSON.stringify({ modo }) }); }
    catch { g.fechar(); grav.current = null; if (montado.current) setErro(t('pitch.erroIniciar')); return; }
    const j = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
    if (!montado.current) {
      g.fechar(); grav.current = null;
      if (res.ok && j.id) navigator.sendBeacon(`/api/pitch/${j.id}/cancelar`);
      return;
    }
    if (!res.ok || !j.id) { g.fechar(); grav.current = null; setErro(j.error ?? t('pitch.erroIniciar')); return; }
    id.current = j.id;
    bancaFalou.current = false;
    const sp = new Speaker((s) => {
      if (s) bancaFalou.current = true;
      setBancaFala(s);
      // The opening ended: the clock starts now.
      if (!s && bancaFalou.current && faseRef.current === 'abertura') comecarRef.current();
    }, cfg.temVoz ? {
      lang: localeAtual(),
      fetchAudio: async (frase, signal) => {
        const res = await fetch('/api/pitch-voz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ frase }), signal });
        if (!res.ok) throw new Error('voz');
        return res.arrayBuffer();
      },
    } : { lang: localeAtual() });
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
    const espera = window.setTimeout(comecarFala, speaker.current?.available ? 25_000 : 4_000);
    return () => window.clearTimeout(espera);
  }, [fase, comecarFala]);

  const voltar = () => { setFase('preparar'); setResultado(null); setRestante(cfg?.duracaoMax ?? 300); faseRef.current = 'preparar'; };

  /** Leave the room mid-pitch: nothing is evaluated and the attempt does not count. */
  const cancelar = () => {
    if (!window.confirm(t('pitch.sairConfirmar'))) return;
    window.clearInterval(timer.current);
    // Phase first: stopping the speaker during the opening would otherwise start the clock and the recording.
    faseRef.current = 'preparar';
    speaker.current?.stop(); grav.current?.fechar(); pararTela();
    if (id.current) void post(`/api/pitch/${id.current}/cancelar`, {});
    id.current = null;
    setFase('preparar'); setRestante(cfg?.duracaoMax ?? 300); setLegenda([]);
  };

  const compartilhar = async () => {
    const novaTela = new Tela();
    try {
      const s = await novaTela.abrir(() => { setTelaOn(false); if (faseRef.current === 'falando') setErro(t('pitch.erroTelaParou')); });
      tela.current = novaTela; setTelaOn(true);
      if (preview.current) { preview.current.srcObject = s; void preview.current.play(); }
    } catch (e) {
      // Cancelling the picker is fine; anything else is shown.
      if ((e as Error).name !== 'NotAllowedError' && (e as Error).name !== 'AbortError') setErro(t('pitch.erroTela'));
    }
  };
  function pararTela() { tela.current?.fechar(); tela.current = null; setTelaOn(false); }

  if (erroCarga) return <LoadError what={t('pitch.erroCarga', { erro: erroCarga })} onRetry={() => window.location.reload()} />;
  if (!cfg) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-96" /><Skeleton className="h-96" /></div></div>;
  // "Seus dados" journey: until the phase 2 opens, participants only see the opening date (no recording, no practice).
  if (me?.jornada === 'dados' && !pitchAberto(me) && me.datasJornada) return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('pitch.eyebrow')} title="Genie Pitch" />
      <Alert className="border-[var(--warn)] bg-[var(--warn)]/10"><AlertDescription><div className="font-semibold text-foreground">{t('jornada.pitchAbre.titulo', { data: fmtData(me.datasJornada.fase2Inicio) })}</div><div className="mt-1">{t('jornada.pitchAbre.texto')}</div></AlertDescription></Alert>
      <Button variant="ghost" size="sm" className="w-fit" asChild><Link to={'/' + hojeParam()}><ArrowLeft className="size-4" />{t('pitch.voltarInicio')}</Link></Button>
    </div>
  );

  const emCurso = fase === 'abertura' || fase === 'falando' || fase === 'enviando' || fase === 'avaliando';
  const bloqueado = !(modo === 'treino' ? (cfg.treinoAberto ?? cfg.aberto) : cfg.aberto) || !cfg.temFala || semInscricao || Boolean(erroInsc);
  const alerta = fase === 'falando' ? (restante <= 30 ? 'vermelho' : restante <= 60 ? 'amarelo' : null) : null;
  const progresso = ((cfg.duracaoMax - restante) / cfg.duracaoMax) * 100;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('pitch.eyebrow')} title="Genie Pitch"
        description={t('pitch.descricao', { min: cfg.duracaoMax / 60 })}
        actions={emCurso ? (
          <Button variant="outline" size="sm" onClick={cancelar} disabled={fase === 'enviando' || fase === 'avaliando'}><LogOut className="size-4" />{t('pitch.sairSemAvaliar')}</Button>
        ) : (
          <>
            {melhor !== null && <span className="rounded-full border bg-card px-3 py-1 text-xs tnum">{t('pitch.maiorNota')} <b className={faixa(melhor)}>{melhor}</b>{rank?.posicao ? ' · ' + t('pitch.posicao', { pos: rank.posicao, total: rank.total }) + (rank.provisorio ? t('pitch.provisorio') : '') : ''}</span>}
            <Button variant="ghost" size="sm" asChild><Link to={'/' + hojeParam()}><ArrowLeft className="size-4" />{t('pitch.voltarInicio')}</Link></Button>
          </>
        )} />
      {me?.jornada === 'dados' && cfg && !cfg.aberto && cfg.hoje < cfg.janela.abre && !emCurso && (
        <Alert className="border-[var(--warn)] bg-[var(--warn)]/10"><AlertDescription className="space-y-1">
          <div className="font-semibold text-foreground">{t('jornada.pitchFechado.titulo', { abre: fmtData(cfg.janela.abre) })}</div>
          <div>{t('jornada.pitchFechado.texto', { abre: fmtData(cfg.janela.abre), fecha: fmtData(cfg.janela.fecha) })}</div>
        </AlertDescription></Alert>
      )}
      {(me?.casos || me?.jornada === 'dados') && !emCurso && (
        <Alert className="border-[var(--brand)]/40"><AlertDescription className="space-y-1">
          <div className="font-medium text-foreground">{t(me?.jornada === 'dados' ? 'jornada.pitchRegra.titulo' : 'dados.casos.pitch.titulo')}</div>
          <div>{me?.jornada === 'dados' ? t('jornada.pitchRegra.texto') : t('dados.casos.pitch.texto')}</div>
          {me?.jornada === 'dados' && !cfg?.aberto && <div className="text-xs">{t('jornada.pitchRegra.janela', { abre: fmtData(cfg?.janela.abre ?? ''), fecha: fmtData(cfg?.janela.fecha ?? '') })}</div>}
        </AlertDescription></Alert>
      )}

      {me?.jornada === 'dados' && erroInsc && !emCurso && <LoadError what={erroInsc} onRetry={carregarInsc} />}
      {me?.jornada === 'dados' && insc.carregado && !emCurso && (semInscricao || editarInsc ? (
        <Card className="py-0 gap-0 border-[var(--brand)]"><CardContent className="px-5 py-4 space-y-1">
          <div className="font-medium">{t('jornada.pitchInsc.titulo')}</div>
          <p className="text-sm text-muted-foreground">{t('jornada.pitchInsc.texto')}</p>
          <InscricaoPitch atual={insc.i} area={insc.area} onCancelar={() => setEditarInsc(false)} onFeito={() => { setEditarInsc(false); carregarInsc(); }} />
        </CardContent></Card>
      ) : insc.i && (
        <p className="text-sm"><b>{t('jornada.pitchInsc.tema', { tema: insc.i.tema })}</b> <span className="text-muted-foreground">· {insc.i.problema}</span> <button type="button" className="text-xs underline text-muted-foreground" onClick={() => setEditarInsc(true)}>{t('jornada.pitchInsc.editar')}</button></p>
      ))}
      {fase === 'resultado' && resultado ? (
        <Resultado p={resultado} cfg={cfg} melhor={melhor} onVoltar={voltar} onDeNovo={voltar} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
          {semTela && (
            <Alert className="lg:col-span-2"><AlertDescription>{t('pitch.semTela')}</AlertDescription></Alert>
          )}
          {/* Scenario, persona and rubric: after the stage on small screens, so the start button comes first */}
          <Card className="shadow-none py-0 gap-0 bg-muted/40 order-2 lg:order-none"><CardContent className="p-5 space-y-5">
            <div>
              <div className="eyebrow mb-1.5">{t('pitch.cenario')}</div>
              <div className="flex items-center gap-2.5 rounded-lg border bg-card px-3 py-2.5"><Trophy className="size-4 text-[var(--lava)]" /><span className="font-medium">{t('pitch.cenarioValor')}</span></div>
            </div>
            <div>
              <div className="eyebrow mb-1.5">{t('pitch.banca')}</div>
              <div className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2.5">
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-[var(--brand-soft)]"><img src="/brand/genie.svg" alt="" className="size-6" /></span>
                <div className="min-w-0"><div className="font-medium flex items-center gap-2">{t('pitch.bancaNome')} <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[var(--brand)]">{t('pitch.critica')}</span></div>
                  <div className="text-xs text-muted-foreground">{t('pitch.bancaDesc')}</div></div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm"><Timer className="size-4" /><span className="font-semibold">{t('pitch.encerraApos')}</span> {t('pitch.minutos', { min: cfg.duracaoMax / 60 })}</div>
            <div data-tour="pitch-modo">
              <div className="eyebrow mb-1.5">{t('pitch.modo')}</div>
              <div className="grid grid-cols-2 gap-2">
                {([['treino', t('pitch.treino'), t('pitch.treinoDesc')], ['avaliacao', t('pitch.avaliacao'), t('pitch.avaliacaoDesc')]] as const).map(([k, rotulo, d]) => (
                  <button key={k} type="button" disabled={emCurso || (k === 'avaliacao' && !cfg.aberto)} onClick={() => setModo(k)} aria-pressed={modo === k}
                    className={`rounded-lg border p-3 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${modo === k ? 'border-[var(--brand)] bg-[var(--brand-soft)]' : 'bg-card hover:bg-muted'}`}>
                    <span className="block font-medium">{rotulo}</span><span className="block text-xs text-muted-foreground">{k === 'avaliacao' && !cfg.aberto && cfg.hoje < cfg.janela.abre ? t('pitch.avaliacaoAbre', { abre: fmtData(cfg.janela.abre) }) : d}</span>
                  </button>
                ))}
              </div>
            </div>
            <div data-tour="pitch-rubrica">
              <div className="eyebrow mb-1.5">{t('pitch.rubrica')}</div>
              <ul className="space-y-2.5 text-sm">
                {cfg.rubrica.map((c) => (
                  <li key={c.id} className="flex gap-2"><CheckCircle2 className="size-4 shrink-0 mt-0.5 text-[var(--brand)]" />
                    <span><span className="font-semibold">{c.nome} ({c.peso}%)</span><span className="block text-muted-foreground">{c.procura}</span></span></li>
                ))}
              </ul>
            </div>
            <details className="text-sm"><summary className="cursor-pointer font-medium">{t('pitch.exemplo')}</summary><p className="mt-2 text-muted-foreground leading-relaxed">{cfg.exemplo}</p></details>
            <div>
              <div className="eyebrow mb-1.5">{t(me?.jornada === 'dados' ? 'jornada.premios.titulo' : 'pitch.premios')}</div>
              {me?.jornada === 'dados' ? <PremiosJornada compacto /> : <Premios compacto />}
            </div>
          </CardContent></Card>

          {/* Stage */}
          <div className="space-y-3 order-1 lg:order-none" data-tour="pitch-palco">
            <div className={`relative overflow-hidden rounded-2xl border p-3 bg-[var(--brand-soft)]/40 ${alerta === 'vermelho' ? 'border-[var(--bad)] ring-2 ring-[var(--bad)]/40' : alerta === 'amarelo' ? 'border-[var(--warn)] ring-2 ring-[var(--warn)]/40' : ''}`}>
              <div className="relative aspect-video rounded-xl border bg-card overflow-hidden">
                <video ref={preview} muted playsInline className={`absolute inset-0 size-full object-contain bg-black ${telaOn ? '' : 'hidden'}`} />
                {!telaOn && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center px-6">
                    {fase === 'preparar' && <p className="text-sm text-muted-foreground">{t('pitch.preparar')}</p>}
                    {fase === 'abertura' && <p className="text-sm font-medium">{t('pitch.aberturaBanca')}</p>}
                    {fase === 'falando' && <p className="text-sm text-muted-foreground">{t('pitch.falandoInstr')}</p>}
                    {(fase === 'enviando' || fase === 'avaliando') && <p className="flex items-center gap-2 text-sm font-medium"><Spinner />{t('pitch.avaliando')}</p>}
                  </div>
                )}
                <div className="absolute left-3 top-3 flex items-center gap-2 rounded-xl border bg-card/95 px-2.5 py-2 shadow-sm">
                  <span className={`relative inline-flex size-9 items-center justify-center rounded-full bg-[var(--brand-soft)] ${bancaFala ? 'ring-2 ring-[var(--brand)] animate-pulse' : ''}`}><img src="/brand/genie.svg" alt="" className="size-5" /></span>
                  <span className="text-xs leading-tight"><span className="block font-semibold text-[var(--brand)]">{t('pitch.bancaNome')}</span><span className="text-muted-foreground">{bancaFala ? t('pitch.falando') : fase === 'falando' ? t('pitch.ouvindo') : t('pitch.aguardando')}</span></span>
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
                    {restante <= 10 ? t('pitch.encerrando', { n: restante }) : restante <= 30 ? t('pitch.ultimos30') : t('pitch.falta1min')}
                  </div>
                )}
              </div>
              {fase === 'falando' && <div className="mt-2 h-1 rounded-full bg-muted overflow-hidden"><div className={`h-full ${alerta === 'vermelho' ? 'bg-[var(--bad)]' : alerta === 'amarelo' ? 'bg-[var(--warn)]' : 'bg-[var(--brand)]'}`} style={{ width: `${progresso}%` }} /></div>}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button variant="outline" size="icon" disabled aria-label={t('pitch.microfone')}>{emCurso ? <Mic className="size-4 text-[var(--ok)]" /> : <MicOff className="size-4" />}</Button>
              <Button variant={verLegenda ? 'secondary' : 'outline'} size="icon" onClick={() => setVerLegenda(!verLegenda)} aria-label={t('pitch.legendaAoVivo')} aria-pressed={verLegenda} title={t('pitch.legendaAoVivo')}><Captions className="size-4" /></Button>
              <Button variant={telaOn ? 'secondary' : 'outline'} size="icon" onClick={() => void (telaOn ? Promise.resolve(pararTela()) : compartilhar())} disabled={fase === 'enviando' || fase === 'avaliando'} aria-label={t('pitch.compartilharTela')} aria-pressed={telaOn} title={telaOn ? t('pitch.pararCompartilhar') : t('pitch.compartilharTela')}><MonitorUp className="size-4" /></Button>
              {fase === 'falando' ? (
                <Button className="min-w-44 bg-[var(--bad)] hover:bg-[var(--bad)]/90" onClick={() => { if (window.confirm(t('pitch.confirmarEncerrar'))) void finalizar(false); }}><Square className="size-4 fill-current" />{t('pitch.encerrarPitch')}</Button>
              ) : (
                <Button data-tour="pitch-iniciar" className="min-w-44" disabled={bloqueado || semTela || !entendo || !telaOn || emCurso} onClick={() => void iniciar()} title={!telaOn ? t('pitch.telaParaIniciar') : undefined}>{emCurso ? <Spinner /> : <Mic className="size-4" />}{modo === 'treino' ? t('pitch.iniciarTreino') : t('pitch.iniciarAvaliacao')}</Button>
              )}
            </div>
            {fase === 'preparar' && !bloqueado && !semTela && (!entendo || !telaOn) && (
              <p className="text-center text-xs text-muted-foreground" aria-live="polite">{t('pitch.falta', { itens: [!telaOn && t('pitch.itemTela'), !entendo && t('pitch.itemAceite')].filter(Boolean).join(t('pitch.juntar')) })}</p>
            )}

            {/* What the panel says, also in text (for whoever cannot hear it) */}
            {falaBanca && (fase === 'abertura' || fase === 'enviando' || fase === 'avaliando') && (
              <p className="rounded-lg bg-[var(--brand-soft)] px-3 py-2 text-sm" aria-live="polite"><b>{t('pitch.bancaLabel')}</b> {falaBanca}</p>
            )}
            {/* Screen readers hear the time only at the alerts, not every second */}
            <span className="sr-only" aria-live="assertive">{fase === 'falando' && (restante === 60 || restante === 30 || restante === 10) ? t('pitch.segundosRestantes', { n: restante }) : ''}</span>
            {verLegenda && legenda.filter(Boolean).length > 0 && (
              <Card className="shadow-none py-0 gap-0"><CardContent className="p-3 text-xs text-muted-foreground max-h-32 overflow-y-auto leading-relaxed">{legenda.filter(Boolean).join(' ')}</CardContent></Card>
            )}
            {verLegenda && fase === 'falando' && legenda.length === 0 && <p className="text-center text-xs text-muted-foreground">{t('pitch.legendaVazia')}</p>}

            {erro && <Alert variant="destructive"><AlertDescription className="flex flex-wrap items-center gap-2">{erro}{reavaliar && <Button size="sm" variant="outline" className="h-7" onClick={() => void avaliarAgora()}>{t('pitch.avaliarDeNovo')}</Button>}</AlertDescription></Alert>}
            {!cfg.temFala && <Alert><AlertDescription>{t('pitch.semModelo')}</AlertDescription></Alert>}
            {cfg.temFala && !cfg.aberto && me?.jornada !== 'dados' && <Alert><AlertDescription>{t('pitch.janela', { abre: fmtData(cfg.janela.abre), fecha: fmtData(cfg.janela.fecha) })}</AlertDescription></Alert>}

            {fase === 'preparar' && (
              <Card data-tour="pitch-preparar" className="shadow-none py-0 gap-0"><CardContent className="p-4 space-y-3 text-sm">
                <div className="eyebrow eyebrow-brand">{t('pitch.antesDeIniciar')}</div>
                <ol className="space-y-2.5">
                  <li className="flex flex-wrap items-center gap-2"><span className={`inline-flex size-5 items-center justify-center rounded-full text-[11px] font-semibold ${genieAberto ? 'bg-[var(--ok)] text-white' : 'bg-[var(--brand-soft)] text-[var(--brand)]'}`}>{genieAberto ? '✓' : '1'}</span>
                    <span className="flex-1 min-w-48">{t('pitch.passo1')}</span>
                    {me?.genieOneUrl && <Button size="sm" variant="outline" asChild><a href={me.genieOneUrl} target="_blank" rel="noreferrer" onClick={() => setGenieAberto(true)}><ExternalLink className="size-4" />{t('pitch.abrirGenieOne')}</a></Button>}</li>
                  <li className="flex flex-wrap items-center gap-2"><span className={`inline-flex size-5 items-center justify-center rounded-full text-[11px] font-semibold ${telaOn ? 'bg-[var(--ok)] text-white' : 'bg-[var(--brand-soft)] text-[var(--brand)]'}`}>{telaOn ? '✓' : '2'}</span>
                    <span className="flex-1 min-w-48">{t('pitch.passo2a')}<b>{t('pitch.obrigatorio')}</b>{t('pitch.passo2b')}</span>
                    <Button size="sm" variant={telaOn ? 'secondary' : 'default'} onClick={() => void (telaOn ? Promise.resolve(pararTela()) : compartilhar())}><MonitorUp className="size-4" />{telaOn ? t('pitch.telaCompartilhada') : t('pitch.compartilharTelaBtn')}</Button></li>
                  <li className="flex items-start gap-2"><span className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${entendo ? 'bg-[var(--ok)] text-white' : 'bg-[var(--brand-soft)] text-[var(--brand)]'}`}>{entendo ? '✓' : '3'}</span>
                    <Label htmlFor="entendo" className="flex flex-1 items-start gap-2 font-normal leading-snug cursor-pointer">
                      <Checkbox id="entendo" checked={entendo} onCheckedChange={(v) => setEntendo(v === true)} className="mt-0.5" />
                      <span>{t('pitch.passo3a')}<b>{t('pitch.naoGravados')}</b>{t('pitch.passo3b')}</span>
                    </Label></li>
                </ol>
              </CardContent></Card>
            )}
          </div>
        </div>
      )}

      {historico.length > 0 && fase !== 'falando' && (
        <section>
          <div className="eyebrow mb-2">{t('pitch.suasTentativas')}{melhor !== null ? t('pitch.melhorNotaTentativas', { n: melhor }) : ''}</div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {historico.slice(0, 9).map((p) => (
              <button key={p.id} type="button" onClick={() => { setResultado(p); setFase('resultado'); }}
                className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left hover:bg-muted/50">
                <span className={`font-display text-xl tnum w-10 text-center ${p.nota !== null ? faixa(p.nota) : 'text-muted-foreground'}`}>{p.modo === 'avaliacao' && p.nota !== null ? p.nota : p.status === 'anulado' ? '×' : '•'}</span>
                <span className="min-w-0"><span className="block text-sm font-medium truncate">{p.caso || (p.status === 'sem_fala' ? t('pitch.semFala') : t('pitch.pitchPadrao'))}</span>
                  <span className="block text-xs text-muted-foreground">{p.modo === 'treino' ? t('pitch.treino') : p.modo === 'teste' ? t('pitch.teste') : p.status === 'anulado' ? t('pitch.tentativaAnulada') : t('pitch.avaliacao')} · {new Date(p.iniciadoEm).toLocaleString(localeAtual(), { dateStyle: 'short', timeStyle: 'short' })} · {mmss(p.duracao)}</span></span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
