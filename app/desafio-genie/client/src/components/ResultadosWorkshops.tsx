import { useCallback, useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription, Button, Card, CardContent, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Progress,
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, Skeleton, Textarea } from '@databricks/appkit-ui/react';
import { BadgeCheck, CheckCircle2, Gauge, Lightbulb, MessageSquareText, Presentation, Quote, Rocket, Sparkles, Users } from 'lucide-react';
import { getJson, post } from '../api';
import { localeAtual, useIdioma } from '../i18n';
import { useMe } from '../lib/me';
import { CadastroCaso, UsoConsciente } from './SeusCasos';
import { LoadError } from './ui';

const CasoSchema = z.object({
  id: z.string(), workshop: z.string(), area: z.string(), titulo: z.string(), problema: z.string(), proposta: z.string(), proximoPasso: z.string(),
  perguntas: z.array(z.string()), consumo: z.enum(['baixo', 'médio', 'alto']), origem: z.enum(['apresentado', 'sugerido']), nota: z.string(), beneficio: z.string().default(''), selo: z.string().default(''),
});
const DadosSchema = z.object({
  ativo: z.boolean(),
  resumo: z.object({ pessoas: z.number(), participacoes: z.number() }).nullable().default(null),
  workshops: z.array(z.object({ id: z.string(), data: z.string(), nome: z.string(), areas: z.array(z.string()), participantes: z.number().nullable().default(null), destaque: z.string().default('') })).default([]),
  casos: z.array(CasoSchema).default([]),
  meus: z.array(z.object({ id: z.string(), titulo: z.string(), area: z.string(), problema: z.string(), proposta: z.string(), base: z.string().nullable() })).default([]),
  respondidas: z.array(z.string()).default([]), jaPerguntou: z.boolean().default(false), embaixador: z.boolean().default(false),
});
const ResultadosSchema = z.object({ total: z.number(), minimo: z.number().default(3), workshops: z.array(z.object({ id: z.string(), respostas: z.number(), usam: z.number().nullable(),
  horasSemana: z.number().nullable(), citacoes: z.array(z.object({ area: z.string(), caso: z.string(), texto: z.string() })) })) });
type Dados = z.infer<typeof DadosSchema>;
type Caso = z.infer<typeof CasoSchema>;
type Resultados = z.infer<typeof ResultadosSchema>;

const dataCurta = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(localeAtual(), { day: '2-digit', month: 'short' });
const nivelChave = (c: Caso['consumo']) => (c === 'médio' ? 'medio' : c);

function SeloOrigem({ origem }: { origem: Caso['origem'] }) {
  const { t } = useIdioma();
  return origem === 'apresentado'
    ? <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand)] px-2 py-0.5 text-xs font-medium text-white"><Presentation className="size-3" />{t('jornada.vitrine.apresentado')}</span>
    : <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-[var(--brand)]/70 px-2 py-0.5 text-xs font-medium text-[var(--brand)]" title={t('jornada.vitrine.sugeridoDica')}><Lightbulb className="size-3" />{t('jornada.vitrine.sugerido')}</span>;
}

/** "Como o seu caso evoluiu?" in 3 short screens: use and time saved; result and next step; score and permission to quote. */
function PesquisaDialog({ caso, jaPerguntou, onFechar, onFeito, onPerguntar }: { caso: Caso | null; jaPerguntou: boolean; onFechar: () => void; onFeito: () => void; onPerguntar: (q: string, id: string) => void }) {
  const { t } = useIdioma();
  const [passo, setPasso] = useState(1);
  const [usou, setUsou] = useState(''); const [tempo, setTempo] = useState('');
  const [resultado, setResultado] = useState(''); const [proximo, setProximo] = useState('');
  const [nota, setNota] = useState<number | null>(null); const [autoriza, setAutoriza] = useState(false);
  const [erro, setErro] = useState<string | null>(null); const [enviando, setEnviando] = useState(false); const [feito, setFeito] = useState(false);
  if (!caso) return null;
  const opc = (v: string, atual: string, set: (x: string) => void, rotulo: string) => (
    <Button key={v} type="button" size="sm" variant={atual === v ? 'default' : 'outline'} className="h-10 sm:h-8" onClick={() => set(v)}>{rotulo}</Button>
  );
  const pode = passo === 1 ? Boolean(usou && tempo) : passo === 2 ? true : nota !== null;
  const enviar = async () => {
    setEnviando(true); setErro(null);
    const r = await post('/api/dados/pesquisa', { casoId: caso.id, usou, tempo, resultado, proximo, nota, autoriza, mudou: '' });
    setEnviando(false);
    if (r.ok) { setFeito(true); onFeito(); } else setErro(r.error ?? t('dados.casos.pesquisa.erro'));
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onFechar(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('jornada.pesquisa.titulo')}</DialogTitle>
          <DialogDescription>{caso.titulo}</DialogDescription>
        </DialogHeader>
        {feito ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center"><CheckCircle2 className="size-10 text-[var(--ok)]" /><p className="font-medium">{t('jornada.pesquisa.obrigado')}</p>
            <Button onClick={onFechar}>OK</Button></div>
        ) : (
          <div className="space-y-4 text-sm">
            <div className="space-y-1"><div className="text-xs text-muted-foreground">{t('jornada.pesquisa.passo', { n: passo })}</div><Progress value={(passo / 3) * 100} /></div>
            {!jaPerguntou && (
              <Alert><AlertDescription className="space-y-2">
                <div>{t('jornada.pesquisa.antes')}</div>
                {caso.perguntas[0] && <Button size="sm" variant="outline" className="h-auto whitespace-normal text-left py-1" onClick={() => onPerguntar(caso.perguntas[0], caso.id)}>{caso.perguntas[0]}</Button>}
              </AlertDescription></Alert>
            )}
            {passo === 1 && (<>
              <div className="space-y-1.5"><div className="font-medium">{t('dados.casos.pesquisa.usou')}</div>
                <div className="flex flex-wrap gap-1.5">{opc('sim', usou, setUsou, t('dados.casos.pesquisa.sim'))}{opc('ainda_nao', usou, setUsou, t('dados.casos.pesquisa.aindaNao'))}{opc('nao', usou, setUsou, t('dados.casos.pesquisa.nao'))}</div></div>
              <div className="space-y-1.5"><div className="font-medium">{t('dados.casos.pesquisa.tempo')}</div>
                <div className="flex flex-wrap gap-1.5">{opc('nada', tempo, setTempo, t('dados.casos.pesquisa.t0'))}{opc('ate_1h', tempo, setTempo, t('dados.casos.pesquisa.t1'))}{opc('1_5h', tempo, setTempo, t('dados.casos.pesquisa.t2'))}{opc('mais_5h', tempo, setTempo, t('dados.casos.pesquisa.t3'))}</div></div>
            </>)}
            {passo === 2 && (<>
              <div className="space-y-1.5"><div className="font-medium">{t('jornada.pesquisa.resultado')}</div>
                <Textarea rows={3} value={resultado} maxLength={1000} onChange={(e) => setResultado(e.target.value)} placeholder={t('jornada.pesquisa.resultadoDica')} /></div>
              <div className="space-y-1.5"><div className="font-medium">{t('dados.casos.pesquisa.proximo')}</div>
                <Textarea rows={2} value={proximo} maxLength={1000} onChange={(e) => setProximo(e.target.value)} placeholder={t('dados.casos.pesquisa.proximoDica')} /></div>
            </>)}
            {passo === 3 && (<>
              <div className="space-y-1.5"><div className="font-medium">{t('dados.casos.pesquisa.nota')}</div>
                <div className="flex flex-wrap gap-1">{Array.from({ length: 11 }, (_, n) => (
                  <Button key={n} type="button" size="sm" variant={nota === n ? 'default' : 'outline'} className="h-10 w-10 sm:h-8 sm:w-9 px-0 tnum" onClick={() => setNota(n)}>{n}</Button>
                ))}</div></div>
              <label className="flex items-start gap-2 text-xs text-muted-foreground"><input type="checkbox" className="mt-0.5" checked={autoriza} onChange={(e) => setAutoriza(e.target.checked)} />{t('dados.casos.pesquisa.autoriza')}</label>
            </>)}
            {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
            {!pode && <p role="status" className="text-xs text-muted-foreground">{t('jornada.pesquisa.falta')}</p>}
            {pode && passo === 3 && !jaPerguntou && <p role="status" className="text-xs text-muted-foreground">{t('jornada.pesquisa.faltaPergunta')}</p>}
            <div className="flex justify-between gap-2">
              <Button variant="ghost" disabled={passo === 1} onClick={() => setPasso((p) => p - 1)}>{t('jornada.pesquisa.voltar')}</Button>
              {passo < 3
                ? <Button disabled={!pode} onClick={() => setPasso((p) => p + 1)}>{t('jornada.pesquisa.avancar')}</Button>
                : <Button disabled={!pode || enviando || !jaPerguntou} onClick={() => void enviar()}>{t('jornada.pesquisa.enviar')}</Button>}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** "Levar meu caso para a próxima rodada": interest in the next workshops, for the ambassadors to plan the schedule. */
function InteresseDialog({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const { t } = useIdioma();
  const { me } = useMe();
  const [area, setArea] = useState(me?.participante?.area ?? ''); const [caso, setCaso] = useState(''); const [dados, setDados] = useState(''); const [periodo, setPeriodo] = useState('');
  const [erro, setErro] = useState<string | null>(null); const [ok, setOk] = useState(false); const [enviando, setEnviando] = useState(false);
  const enviar = async () => {
    if (enviando) return;
    setEnviando(true); setErro(null);
    const r = await post('/api/dados/interesse', { area, caso, dados, periodo });
    setEnviando(false);
    if (r.ok) setOk(true); else setErro(r.error || t('jornada.interesse.erro'));
  };
  const per = ['p1', 'p2', 'p3', 'p4'].map((k) => t(`jornada.interesse.${k}`));
  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o) { onFechar(); setOk(false); } }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{t('jornada.interesse.titulo')}</DialogTitle><DialogDescription>{t('jornada.interesse.texto')}</DialogDescription></DialogHeader>
        {ok ? <div className="flex flex-col items-center gap-3 py-6 text-center"><Rocket className="size-10 text-[var(--brand)]" /><p className="font-medium">{t('jornada.interesse.obrigado')}</p><Button onClick={() => { onFechar(); setOk(false); }}>OK</Button></div> : (
          <div className="space-y-3 text-sm">
            <div className="space-y-1"><label htmlFor="interesse-area" className="text-xs font-medium text-muted-foreground">{t('jornada.interesse.area')}</label><Input id="interesse-area" value={area} maxLength={80} onChange={(e) => setArea(e.target.value)} /></div>
            <div className="space-y-1"><label htmlFor="interesse-caso" className="text-xs font-medium text-muted-foreground">{t('jornada.interesse.caso')}</label><Textarea id="interesse-caso" rows={3} value={caso} maxLength={600} onChange={(e) => setCaso(e.target.value)} /></div>
            <div className="space-y-1"><label htmlFor="interesse-dados" className="text-xs font-medium text-muted-foreground">{t('jornada.interesse.dados')}</label><Input id="interesse-dados" value={dados} maxLength={300} onChange={(e) => setDados(e.target.value)} /></div>
            <div className="space-y-1.5"><div className="text-xs font-medium text-muted-foreground">{t('jornada.interesse.periodo')}</div>
              <div className="flex flex-wrap gap-1.5">{per.map((p) => <Button key={p} size="sm" variant={periodo === p ? 'default' : 'outline'} onClick={() => setPeriodo(p)}>{p}</Button>)}</div></div>
            {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
            {(area.trim().length < 2 || caso.trim().length < 5) && <p role="status" className="text-xs text-muted-foreground">{t('jornada.interesse.falta')}</p>}
            <Button disabled={enviando || area.trim().length < 2 || caso.trim().length < 5} onClick={() => void enviar()}>{t('jornada.interesse.enviar')}</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CasoCard({ caso, ws, contado, destacar, onPerguntar, onContar, onDetalhes }: {
  caso: Caso; ws?: { nome: string; data: string }; contado: boolean; destacar: boolean;
  onPerguntar: (q: string, id: string) => void; onContar: () => void; onDetalhes: () => void;
}) {
  const { t } = useIdioma();
  return (
    <Card className={`group py-0 gap-0 shadow-none transition-shadow hover:shadow-md ${caso.origem === 'sugerido' ? 'border-dashed' : ''}`}>
      <CardContent className="flex h-full flex-col gap-3 px-4 py-4 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="flex flex-wrap items-center gap-1.5"><SeloOrigem origem={caso.origem} />{caso.selo && <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-accent,#96E637)] px-2 py-0.5 text-xs font-semibold text-[var(--brand-ink,#14224A)]"><BadgeCheck className="size-3" />{caso.selo}</span>}</span>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" title={t('dados.casos.consumoDica')}><Gauge className="size-3.5" />{t('jornada.vitrine.consumo', { nivel: t(`dados.casos.nivel.${nivelChave(caso.consumo)}`) })}</span>
        </div>
        <div>
          <div className="font-display text-[15px] leading-snug">{caso.titulo}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">{(caso.area.split('·').slice(1).join('·').trim() || caso.area)}{ws ? ` · ${ws.nome}, ${dataCurta(ws.data)}` : ''}</div>
        </div>
        {caso.beneficio && (
          <div className="flex items-start gap-2 rounded-md bg-[var(--brand-soft)]/50 px-2.5 py-2 text-[13px] leading-snug">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-[var(--brand)]" /><span><span className="font-medium">{t('jornada.vitrine.beneficio')}:</span> {caso.beneficio}</span>
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          {caso.perguntas.slice(0, 2).map((q) => (
            <button key={q} type="button" onClick={() => onPerguntar(q, caso.id)} title={t('jornada.vitrine.perguntar')}
              className="flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs leading-snug hover:border-[var(--brand)]/60 hover:bg-[var(--brand-soft)]/40">
              <MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-[var(--brand)]" />{q}
            </button>
          ))}
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          {contado
            ? <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ok)]"><CheckCircle2 className="size-4" />{t('jornada.vitrine.contado')}</span>
            : <Button size="sm" variant={destacar ? 'default' : 'secondary'} className={destacar ? 'animate-pulse' : ''} onClick={onContar}>{t('jornada.vitrine.contar')}</Button>}
          <Button size="sm" variant="ghost" onClick={onDetalhes}>{t('jornada.vitrine.detalhes')}</Button>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Meus dados → "Resultados dos workshops": the showcase of the workshops run with the business areas (numbers, timeline, the
 * cases presented and suggested with their business benefit), the invitation to talk to the data again and to tell the result
 * (stored in pesquisa_caso), anonymous social proof by workshop and the interest in the next round of workshops.
 */
export function ResultadosWorkshops({ ativa, onPerguntar }: { ativa: boolean; onPerguntar: (q: string, casoId: string) => void }) {
  const { t, idioma } = useIdioma();
  const [d, setD] = useState<Dados | null>(null);
  const [res, setRes] = useState<Resultados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ws, setWs] = useState<string | null>(() => new URLSearchParams(window.location.search).get('ws'));
  const [origem, setOrigem] = useState<'todos' | 'apresentado' | 'sugerido'>('todos');
  const [contar, setContar] = useState<Caso | null>(null);
  const [detalhe, setDetalhe] = useState<Caso | null>(null);
  const [cadastro, setCadastro] = useState<Caso | 'novo' | null>(null);
  const [interesse, setInteresse] = useState(false);
  const [banner] = useState(() => new URLSearchParams(window.location.search).get('contar') === '1');
  const carregar = useCallback(() => {
    getJson('/api/dados/casos', DadosSchema).then((x) => { setD(x); setErro(null); }).catch((e: Error) => setErro(e.message));
    getJson('/api/dados/resultados', ResultadosSchema).then(setRes).catch(() => setRes(null));
  }, []);
  useEffect(() => { if (ativa) carregar(); }, [ativa, carregar, idioma]);
  const wsMap = useMemo(() => new Map((d?.workshops ?? []).map((w) => [w.id, w])), [d]);
  const resMap = useMemo(() => new Map((res?.workshops ?? []).map((w) => [w.id, w])), [res]);
  if (erro && !d) return <LoadError what={t('dados.erro', { error: erro })} onRetry={carregar} />;
  if (!d) return <Skeleton className="h-96 w-full" />;
  const respondidas = new Set(d.respondidas);
  const pessoas = d.resumo?.pessoas ?? d.workshops.reduce((n, w) => n + (w.participantes ?? 0), 0);
  const areas = new Set(d.casos.map((c) => c.area.split(/[·/,]/)[0].trim().toLowerCase())).size;
  const lista = d.casos.filter((c) => (!ws || c.workshop === ws) && (origem === 'todos' || c.origem === origem));
  const rSel = ws ? resMap.get(ws) : null;
  const citacoes = ws ? (rSel?.citacoes ?? []) : (res?.workshops ?? []).flatMap((w) => w.citacoes).slice(-3);
  return (
    <div className="space-y-6">
      {/* Hero */}
      <Card className="overflow-hidden py-0 gap-0 border-[var(--brand)]/30">
        <CardContent className="relative px-5 py-6 md:px-8 md:py-8 bg-gradient-to-br from-[var(--brand-soft)] via-card to-card">
          <div className="eyebrow text-[var(--brand)]">{t('jornada.vitrine.eyebrow')}</div>
          <h2 className="mt-1 font-display text-2xl md:text-3xl leading-tight max-w-3xl">{t('jornada.vitrine.titulo', { w: d.workshops.length, p: pessoas, c: d.casos.length })}</h2>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground leading-relaxed">{t('jornada.vitrine.texto')}</p>
          <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            {[[pessoas, 'kPessoas', Users], [d.casos.length, 'kCasos', Lightbulb], [areas, 'kAreas', Presentation], [res?.total ?? 0, 'kResultados', CheckCircle2]].map(([n, k, Icone]) => {
              const I = Icone as typeof Users;
              return (
                <div key={String(k)} className="rounded-lg border bg-card/80 px-4 py-3">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><I className="size-3.5 text-[var(--brand)]" />{t(`jornada.vitrine.${String(k)}`)}</div>
                  <div className="mt-1 text-3xl font-semibold tnum leading-none">{Number(n).toLocaleString(localeAtual())}</div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Timeline */}
      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-display text-lg">{t('jornada.vitrine.linhaTempo')}</h3>
          {ws && <button type="button" className="text-xs text-[var(--brand)] hover:underline" onClick={() => setWs(null)}>{t('jornada.vitrine.verTodos')}</button>}
        </div>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {d.workshops.map((w, i) => {
            const cs = d.casos.filter((c) => c.workshop === w.id);
            const ap = cs.filter((c) => c.origem === 'apresentado').length;
            const r = resMap.get(w.id);
            const sel = ws === w.id;
            return (
              <li key={w.id} className="relative">
                {i < d.workshops.length - 1 && <span aria-hidden className="absolute left-[calc(100%-0.25rem)] top-6 hidden h-px w-4 bg-[var(--brand)]/40 lg:block" />}
                <button type="button" onClick={() => setWs(sel ? null : w.id)} aria-pressed={sel}
                  className={`flex h-full w-full flex-col gap-1.5 rounded-lg border bg-card p-3 text-left transition-colors hover:border-[var(--brand)]/60 ${sel ? 'border-[var(--brand)] ring-2 ring-[var(--brand)]/20' : ''}`}>
                  <div className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-[var(--brand)]" /><span className="text-xs font-medium text-[var(--brand)] tnum">{dataCurta(w.data)}</span></div>
                  <div className="font-medium leading-snug">{w.nome}</div>
                  <div className="text-xs text-muted-foreground">{w.participantes ? `${t('jornada.vitrine.participantes', { n: w.participantes })} · ` : ''}{ap ? t('jornada.vitrine.apresentados', { n: ap }) : t('jornada.vitrine.sugeridos', { n: cs.length - ap })}</div>
                  {w.destaque && <p className="line-clamp-3 text-xs leading-snug text-muted-foreground">{w.destaque}</p>}
                  <div className="mt-auto pt-1 text-xs font-medium text-[var(--ok)]">
                    {r && r.usam !== null ? `${t('jornada.vitrine.contados', { n: r.respostas })} · ${t('jornada.vitrine.horas', { h: r.horasSemana ?? 0 })}`
                      : r && r.respostas > 0 ? (r.respostas === 1 ? t('jornada.vitrine.contado1') : t('jornada.vitrine.contados', { n: r.respostas }))
                      : <span className="text-muted-foreground font-normal">{t('jornada.vitrine.poucos')}</span>}
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Voices */}
      {citacoes.length > 0 && (
        <section className="space-y-2">
          <h3 className="font-display text-lg">{t('jornada.vitrine.vozes')}</h3>
          <div className="grid gap-3 md:grid-cols-3">{citacoes.map((c) => (
            <Card key={c.texto} className="py-0 gap-0 shadow-none"><CardContent className="px-4 py-4 space-y-2 text-sm">
              <Quote className="size-4 text-[var(--brand)]" /><p className="leading-snug">{c.texto}</p>
              <div className="text-xs text-muted-foreground">{t('jornada.vitrine.voz', { area: c.area || '-', caso: c.caso })}</div>
            </CardContent></Card>
          ))}</div>
        </section>
      )}

      {/* Filters and actions */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(['todos', 'apresentado', 'sugerido'] as const).map((o) => (
          <Button key={o} size="sm" variant={origem === o ? 'default' : 'outline'} className="h-10 sm:h-8" onClick={() => setOrigem(o)}>
            {t(`jornada.vitrine.filtro${o === 'todos' ? 'Todos' : o === 'apresentado' ? 'Apresentado' : 'Sugerido'}`)}
          </Button>
        ))}
        <div className="ml-auto flex flex-wrap gap-1.5">
          <Button size="sm" variant="outline" className="h-10 sm:h-8 gap-1.5" onClick={() => setCadastro('novo')}><Lightbulb className="size-3.5" />{t('jornada.vitrine.cadastrar')}</Button>
          <Button size="sm" className="h-10 sm:h-8 gap-1.5" onClick={() => setInteresse(true)}><Rocket className="size-3.5" />{t('jornada.vitrine.proxima')}</Button>
        </div>
      </div>
      {banner && <Alert className="border-[var(--brand)]/40"><AlertDescription>{t('jornada.vitrine.contarBanner')}</AlertDescription></Alert>}
      {cadastro && <CadastroCaso key={cadastro === 'novo' ? 'novo' : cadastro.id} base={cadastro === 'novo' ? null : { ...cadastro, origem: 'sugerido' }} onCancelar={() => setCadastro(null)} onFeito={() => { setCadastro(null); carregar(); }} />}

      {/* Cases */}
      {lista.length === 0 ? <p className="text-sm text-muted-foreground">{t('jornada.vitrine.semCasos')}</p> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {lista.map((c) => <CasoCard key={c.id} caso={c} ws={wsMap.get(c.workshop)} contado={respondidas.has(c.id)} destacar={banner && !respondidas.has(c.id) && c.workshop === ws}
            onPerguntar={onPerguntar} onContar={() => setContar(c)} onDetalhes={() => setDetalhe(c)} />)}
        </div>
      )}

      <details className="rounded-lg border border-dashed px-4 py-3 text-sm">
        <summary className="cursor-pointer font-medium">{t('jornada.vitrine.consciente')}</summary>
        <div className="pt-2"><UsoConsciente semTitulo /></div>
      </details>

      <Sheet open={Boolean(detalhe)} onOpenChange={(o) => { if (!o) setDetalhe(null); }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {detalhe && (<>
            <SheetHeader>
              <div className="flex flex-wrap items-center gap-1.5"><SeloOrigem origem={detalhe.origem} />{detalhe.selo && <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-accent,#96E637)] px-2 py-0.5 text-xs font-semibold text-[var(--brand-ink,#14224A)]"><BadgeCheck className="size-3" />{detalhe.selo}</span>}</div>
              <SheetTitle className="font-display text-xl leading-snug">{detalhe.titulo}</SheetTitle>
              <SheetDescription>{detalhe.area}{wsMap.get(detalhe.workshop) ? ` · ${wsMap.get(detalhe.workshop)!.nome} · ${dataCurta(wsMap.get(detalhe.workshop)!.data)}` : ''}</SheetDescription>
            </SheetHeader>
            <div className="space-y-4 px-4 pb-6 text-sm">
              {detalhe.beneficio && <div className="flex items-start gap-2 rounded-md bg-[var(--brand-soft)]/50 px-3 py-2.5"><Sparkles className="mt-0.5 size-4 shrink-0 text-[var(--brand)]" />{detalhe.beneficio}</div>}
              {([['problema', detalhe.problema], ['proposta', detalhe.proposta], ['proximo', detalhe.proximoPasso]] as const).filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="space-y-1"><div className="eyebrow text-muted-foreground">{t(`jornada.vitrine.${k === 'proximo' && detalhe.origem === 'sugerido' ? 'proximoSugerido' : k}`)}</div><p className="leading-relaxed">{v}</p></div>
              ))}
              {detalhe.nota && <p className="text-xs italic text-muted-foreground">{detalhe.nota}</p>}
              <div className="space-y-1.5"><div className="eyebrow text-muted-foreground">{t('jornada.vitrine.perguntas')}</div>
                {detalhe.perguntas.map((q) => <button key={q} type="button" onClick={() => onPerguntar(q, detalhe.id)} className="flex w-full items-start gap-2 rounded-md border px-2.5 py-2 text-left text-[13px] hover:bg-[var(--brand-soft)]/40"><MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-[var(--brand)]" />{q}</button>)}
              </div>
              <div className="text-xs text-muted-foreground inline-flex items-center gap-1"><Gauge className="size-3.5" />{t('jornada.vitrine.consumo', { nivel: t(`dados.casos.nivel.${nivelChave(detalhe.consumo)}`) })}</div>
              <div className="flex flex-wrap gap-2 pt-2">
                {!respondidas.has(detalhe.id) && <Button onClick={() => { setContar(detalhe); setDetalhe(null); }}>{t('jornada.vitrine.contar')}</Button>}
                {detalhe.origem === 'sugerido' && <Button variant="outline" onClick={() => { setCadastro(detalhe); setDetalhe(null); }}>{t('jornada.vitrine.ajustar')}</Button>}
              </div>
            </div>
          </>)}
        </SheetContent>
      </Sheet>
      <PesquisaDialog key={contar?.id ?? 'nenhum'} caso={contar} jaPerguntou={d.jaPerguntou} onFechar={() => setContar(null)} onFeito={carregar} onPerguntar={onPerguntar} />
      <InteresseDialog aberto={interesse} onFechar={() => setInteresse(false)} />
    </div>
  );
}
