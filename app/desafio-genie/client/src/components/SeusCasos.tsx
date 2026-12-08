import { useCallback, useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription, Badge, Button, Card, CardContent, Input, Skeleton, Textarea } from '@databricks/appkit-ui/react';
import { CheckCircle2, Download, Lightbulb, MessageSquareText, PencilLine, Plus } from 'lucide-react';
import { getJson, post } from '../api';
import { localeAtual, useIdioma } from '../i18n';

const CasoSchema = z.object({
  id: z.string(), workshop: z.string(), area: z.string(), titulo: z.string(), problema: z.string(), proposta: z.string(), proximoPasso: z.string(),
  perguntas: z.array(z.string()), consumo: z.enum(['baixo', 'médio', 'alto']), origem: z.enum(['apresentado', 'sugerido', 'proprio']), nota: z.string(),
});
const CasosSchema = z.object({
  ativo: z.boolean(),
  workshops: z.array(z.object({ id: z.string(), data: z.string(), nome: z.string(), areas: z.array(z.string()) })).default([]),
  casos: z.array(CasoSchema).default([]),
  meus: z.array(z.object({ id: z.string(), titulo: z.string(), area: z.string(), problema: z.string(), proposta: z.string(), base: z.string().nullable() })).default([]),
  respondidas: z.array(z.string()).default([]),
  jaPerguntou: z.boolean().default(false),
  embaixador: z.boolean().default(false),
});
type Casos = z.infer<typeof CasosSchema>;
type Caso = z.infer<typeof CasoSchema>;

const dataCurta = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(localeAtual(), { day: '2-digit', month: 'short' });

/** Three habits that keep Genie useful and cheap: what the program teaches about usage and cost. */
export function UsoConsciente({ semTitulo = false }: { semTitulo?: boolean }) {
  const { t } = useIdioma();
  return (
    <Card className="shadow-none border-dashed py-0 gap-0"><CardContent className="px-4 py-3 space-y-1.5 text-sm">
      {!semTitulo && <div className="flex items-center gap-2 font-medium"><Lightbulb className="size-4 text-[var(--brand)]" />{t('dados.casos.consciente.titulo')}</div>}
      <ul className="list-disc pl-5 space-y-0.5 text-muted-foreground">
        <li>{t('dados.casos.consciente.r1')}</li>
        <li>{t('dados.casos.consciente.r2')}</li>
        <li>{t('dados.casos.consciente.r3')}</li>
      </ul>
    </CardContent></Card>
  );
}

/** "Como seu caso evoluiu": six short answers; the server only accepts it after one question to the data. */
function Pesquisa({ caso, jaPerguntou, onPerguntar, onFeito }: { caso: { id: string; perguntas: string[] }; jaPerguntou: boolean; onPerguntar: (q: string) => void; onFeito: () => void }) {
  const { t } = useIdioma();
  const [usou, setUsou] = useState<'sim' | 'ainda_nao' | 'nao' | ''>('');
  const [tempo, setTempo] = useState<'nada' | 'ate_1h' | '1_5h' | 'mais_5h' | ''>('');
  const [nota, setNota] = useState<number | null>(null);
  const [mudou, setMudou] = useState(''); const [proximo, setProximo] = useState(''); const [autoriza, setAutoriza] = useState(false);
  const [erro, setErro] = useState<string | null>(null); const [enviando, setEnviando] = useState(false);
  const pronto = Boolean(usou && tempo && nota !== null);
  const enviar = async () => {
    setEnviando(true); setErro(null);
    const r = await post('/api/dados/pesquisa', { casoId: caso.id, usou, tempo, nota, mudou, proximo, autoriza });
    setEnviando(false);
    if (r.ok) onFeito(); else setErro(r.error ?? t('dados.casos.pesquisa.erro'));
  };
  const opc = <T extends string>(v: T, atual: T | '', set: (x: T) => void, rotulo: string) => (
    <Button key={v} type="button" size="sm" variant={atual === v ? 'default' : 'outline'} className="h-7 text-xs" onClick={() => set(v)}>{rotulo}</Button>
  );
  return (
    <div className="mt-3 space-y-3 rounded-md border bg-background p-3 text-sm">
      {!jaPerguntou && (
        <Alert><AlertDescription className="space-y-2">
          <div>{t('dados.casos.pesquisa.antes')}</div>
          {caso.perguntas[0] && <Button size="sm" variant="outline" className="h-auto whitespace-normal text-left py-1" onClick={() => onPerguntar(caso.perguntas[0])}>{caso.perguntas[0]}</Button>}
        </AlertDescription></Alert>
      )}
      <div className="space-y-1"><div className="font-medium">{t('dados.casos.pesquisa.usou')}</div>
        <div className="flex flex-wrap gap-1.5">{opc('sim', usou, setUsou, t('dados.casos.pesquisa.sim'))}{opc('ainda_nao', usou, setUsou, t('dados.casos.pesquisa.aindaNao'))}{opc('nao', usou, setUsou, t('dados.casos.pesquisa.nao'))}</div></div>
      <div className="space-y-1"><div className="font-medium">{t('dados.casos.pesquisa.mudou')}</div>
        <Textarea rows={2} value={mudou} onChange={(e) => setMudou(e.target.value)} placeholder={t('dados.casos.pesquisa.mudouDica')} /></div>
      <div className="space-y-1"><div className="font-medium">{t('dados.casos.pesquisa.tempo')}</div>
        <div className="flex flex-wrap gap-1.5">{opc('nada', tempo, setTempo, t('dados.casos.pesquisa.t0'))}{opc('ate_1h', tempo, setTempo, t('dados.casos.pesquisa.t1'))}{opc('1_5h', tempo, setTempo, t('dados.casos.pesquisa.t2'))}{opc('mais_5h', tempo, setTempo, t('dados.casos.pesquisa.t3'))}</div></div>
      <div className="space-y-1"><div className="font-medium">{t('dados.casos.pesquisa.proximo')}</div>
        <Textarea rows={2} value={proximo} onChange={(e) => setProximo(e.target.value)} placeholder={t('dados.casos.pesquisa.proximoDica')} /></div>
      <div className="space-y-1"><div className="font-medium">{t('dados.casos.pesquisa.nota')}</div>
        <div className="flex flex-wrap gap-1">{Array.from({ length: 11 }, (_, n) => (
          <Button key={n} type="button" size="sm" variant={nota === n ? 'default' : 'outline'} className="h-7 w-8 px-0 text-xs tnum" onClick={() => setNota(n)}>{n}</Button>
        ))}</div></div>
      <label className="flex items-start gap-2 text-xs text-muted-foreground"><input type="checkbox" className="mt-0.5" checked={autoriza} onChange={(e) => setAutoriza(e.target.checked)} />{t('dados.casos.pesquisa.autoriza')}</label>
      {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
      <Button onClick={() => void enviar()} disabled={!pronto || enviando || !jaPerguntou}>{t('dados.casos.pesquisa.enviar')}</Button>
    </div>
  );
}

/** Case of your own: for areas without a recorded case, new areas and Peru, or to adjust a suggested case. */
export function CadastroCaso({ base, onFeito, onCancelar }: { base: Caso | null; onFeito: () => void; onCancelar: () => void }) {
  const { t } = useIdioma();
  const [titulo, setTitulo] = useState(base?.titulo ?? ''); const [area, setArea] = useState(base?.area ?? '');
  const [problema, setProblema] = useState(base?.problema ?? ''); const [proposta, setProposta] = useState(base?.proposta ?? '');
  const [erro, setErro] = useState<string | null>(null); const [enviando, setEnviando] = useState(false);
  const enviar = async () => {
    if (enviando) return;
    setEnviando(true); setErro(null);
    const r = await post('/api/dados/caso', { titulo, area, problema, proposta, ...(base ? { base: base.id } : {}) });
    setEnviando(false);
    if (r.ok) onFeito(); else setErro(r.error || t('dados.casos.cadastro.erro'));
  };
  return (
    <Card className="py-0 gap-0"><CardContent className="px-4 py-4 space-y-3 text-sm">
      <div className="font-medium">{base ? t('dados.casos.cadastro.ajustar') : t('dados.casos.cadastro.titulo')}</div>
      <div className="grid gap-2 md:grid-cols-2">
        <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder={t('dados.casos.cadastro.nome')} />
        <Input value={area} onChange={(e) => setArea(e.target.value)} placeholder={t('dados.casos.cadastro.area')} />
      </div>
      <Textarea rows={3} value={problema} onChange={(e) => setProblema(e.target.value)} placeholder={t('dados.casos.cadastro.problema')} />
      <Textarea rows={2} value={proposta} onChange={(e) => setProposta(e.target.value)} placeholder={t('dados.casos.cadastro.proposta')} />
      {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
      <div className="flex gap-2"><Button disabled={enviando} onClick={() => void enviar()}>{t('dados.casos.cadastro.salvar')}</Button><Button variant="ghost" onClick={onCancelar}>{t('dados.casos.cadastro.cancelar')}</Button></div>
    </CardContent></Card>
  );
}

function CasoCard({ caso, workshop, respondida, jaPerguntou, onPerguntar, onAjustar, onRespondida }: {
  caso: Caso; workshop?: { data: string; nome: string }; respondida: boolean; jaPerguntou: boolean;
  onPerguntar: (q: string, casoId: string) => void; onAjustar: (c: Caso) => void; onRespondida: () => void;
}) {
  const { t } = useIdioma();
  const [aberta, setAberta] = useState(false);
  return (
    <Card className="shadow-none py-0 gap-0"><CardContent className="px-4 py-4 space-y-2 text-sm">
      <div className="flex items-start gap-2 text-xs">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <Badge variant={caso.origem === 'apresentado' ? 'secondary' : 'outline'} className="font-normal">{t(`dados.casos.${caso.origem}`)}</Badge>
          <span className="text-muted-foreground">{caso.area}{workshop ? ` · ${workshop.nome} · ${dataCurta(workshop.data)}` : ''}</span>
        </div>
        {caso.origem !== 'proprio' && <span className="shrink-0 whitespace-nowrap text-muted-foreground" title={t('dados.casos.consumoDica')}>{t('dados.casos.consumo')}: <b className="font-medium text-foreground">{t(`dados.casos.nivel.${caso.consumo === 'médio' ? 'medio' : caso.consumo}`)}</b></span>}
      </div>
      <div className="font-display text-base leading-snug">{caso.titulo}</div>
      <p className="text-muted-foreground leading-snug"><span className="font-medium text-foreground">{t('dados.casos.problema')}:</span> {caso.problema}</p>
      {caso.proposta && <p className="text-muted-foreground leading-snug"><span className="font-medium text-foreground">{t('dados.casos.proposta')}:</span> {caso.proposta}</p>}
      {caso.proximoPasso && <p className="text-muted-foreground leading-snug"><span className="font-medium text-foreground">{t('dados.casos.proximo')}:</span> {caso.proximoPasso}</p>}
      {caso.nota && <p className="text-xs italic text-muted-foreground">{caso.nota}</p>}
      <div className="flex flex-wrap gap-1.5 pt-1">
        {caso.perguntas.map((q) => (
          <Button key={q} size="sm" variant="outline" className="h-auto whitespace-normal text-left py-1 text-xs gap-1.5" onClick={() => onPerguntar(q, caso.id)}>
            <MessageSquareText className="size-3.5 shrink-0" />{q}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        {respondida
          ? <span className="inline-flex items-center gap-1 text-xs text-[var(--ok)]"><CheckCircle2 className="size-4" />{t('dados.casos.respondida')}</span>
          : <Button size="sm" onClick={() => setAberta((v) => !v)}>{t('dados.casos.responder')}</Button>}
        {caso.origem === 'sugerido' && <Button size="sm" variant="ghost" className="gap-1" onClick={() => onAjustar(caso)}><PencilLine className="size-3.5" />{t('dados.casos.meuCaso')}</Button>}
      </div>
      {aberta && !respondida && <Pesquisa caso={caso} jaPerguntou={jaPerguntou} onPerguntar={(q) => onPerguntar(q, caso.id)} onFeito={() => { setAberta(false); onRespondida(); }} />}
    </CardContent></Card>
  );
}

/** Tab "Seus casos": the cases of each workshop, a question to the data, the survey and cases of your own. */
export function SeusCasos({ ativa, onPerguntar }: { ativa: boolean; onPerguntar: (q: string, casoId: string) => void }) {
  const { t, idioma } = useIdioma();
  const [d, setD] = useState<Casos | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<string>('todos');
  const [cadastro, setCadastro] = useState<Caso | 'novo' | null>(null);
  const carregar = useCallback(() => { getJson('/api/dados/casos', CasosSchema).then((x) => { setD(x); setErro(null); }).catch((e: Error) => setErro(e.message)); }, []);
  useEffect(() => { if (ativa) carregar(); }, [ativa, carregar, idioma]);
  const ws = useMemo(() => new Map((d?.workshops ?? []).map((w) => [w.id, w])), [d]);
  if (erro) return <Alert variant="destructive"><AlertDescription>{t('dados.erro', { error: erro })}</AlertDescription></Alert>;
  if (!d) return <Skeleton className="h-80 w-full" />;
  const casos = d.casos.filter((c) => filtro === 'todos' || c.workshop === filtro);
  const respondidas = new Set(d.respondidas);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t('dados.casos.intro')}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant={filtro === 'todos' ? 'default' : 'outline'} className="h-7 text-xs" onClick={() => setFiltro('todos')}>{t('dados.casos.todos')} ({d.casos.length})</Button>
        {d.workshops.map((w) => (
          <Button key={w.id} size="sm" variant={filtro === w.id ? 'default' : 'outline'} className="h-7 text-xs" onClick={() => setFiltro(w.id)}>
            {w.nome} ({d.casos.filter((c) => c.workshop === w.id).length})
          </Button>
        ))}
        <div className="ml-auto flex gap-1.5">
          {d.embaixador && <a href="/api/dados/pesquisa.csv" className="inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-xs hover:bg-muted"><Download className="size-3.5" />{t('dados.casos.csv')}</a>}
          <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setCadastro('novo')}><Plus className="size-3.5" />{t('dados.casos.cadastrar')}</Button>
        </div>
      </div>
      <UsoConsciente />
      {cadastro && <CadastroCaso key={cadastro === 'novo' ? 'novo' : cadastro.id} base={cadastro === 'novo' ? null : cadastro} onCancelar={() => setCadastro(null)} onFeito={() => { setCadastro(null); carregar(); }} />}
      {d.meus.length > 0 && (
        <div className="space-y-2">
          <div className="text-sm font-medium">{t('dados.casos.meus')}</div>
          <div className="grid gap-3 md:grid-cols-2">
            {d.meus.map((m) => (
              <CasoCard key={m.id} respondida={respondidas.has(m.id)} jaPerguntou={d.jaPerguntou} onPerguntar={onPerguntar} onAjustar={() => {}} onRespondida={carregar}
                caso={{ id: m.id, workshop: '', area: m.area, titulo: m.titulo, problema: m.problema, proposta: m.proposta, proximoPasso: '', perguntas: [t('dados.casos.perguntaProprio', { titulo: m.titulo })], consumo: 'baixo', origem: 'proprio', nota: '' }} />
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {casos.map((c) => (
          <CasoCard key={c.id} caso={c} workshop={ws.get(c.workshop)} respondida={respondidas.has(c.id)} jaPerguntou={d.jaPerguntou}
            onPerguntar={onPerguntar} onAjustar={(x) => setCadastro(x)} onRespondida={carregar} />
        ))}
      </div>
    </div>
  );
}
