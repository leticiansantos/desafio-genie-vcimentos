import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription, Badge, Button, Card, CardContent, GenieChatMessage, Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
  Skeleton, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from '@databricks/appkit-ui/react';
import { ExternalLink } from 'lucide-react';
import { ERRO_REDE, getJson, postJson } from '../api';
import { PageHeader } from '../components/ui';
import { CabecalhoChat, type InfoAgente } from '../components/PainelGenie';
import { GrafoForca } from '../components/GrafoForca';
import { GrafoResposta } from '../components/GrafoResposta';
import { citarNumerado, grafoDaResposta, type Grafo, type No } from '../../../shared/ontologia';
import { ComeceAqui, SugestoesResposta } from '../components/SugestoesResposta';
import { GraficoResultado } from '../components/GraficoResultado';
import { fmtSeg, useSegundos } from '../lib/tempo';
import { SeusCasos } from '../components/SeusCasos';
import { ResultadosWorkshops } from '../components/ResultadosWorkshops';
import { ArquivoSharepoint, MinhasPlanilhas } from '../components/MinhasPlanilhas';
import { BotaoConectar, useConectores } from '../components/Conectores';
import { useNavigate } from 'react-router';
import { useMe } from '../lib/me';
import { useIdioma } from '../i18n';
import { MD } from '../lib/markdown';

// ---------- API shapes ----------
const FonteSchema = z.object({ tipo: z.enum(['page', 'tabela', 'painel', 'agente', 'conversa', 'dominio', 'link']), id: z.string(), nome: z.string(), url: z.string() });
const NoSchema = z.object({ id: z.string(), rotulo: z.string(), tipo: z.enum(['pergunta', 'page', 'tabela', 'painel', 'agente', 'conversa', 'dominio', 'link']), url: z.string().optional(), peso: z.number(), detalhe: z.string().optional() });
const GrafoSchema = z.object({ nos: z.array(NoSchema), arestas: z.array(z.object({ de: z.string(), para: z.string(), tipo: z.enum(['usa', 'cita', 'junto', 'fk', 'linhagem']), peso: z.number(), coluna: z.string().optional() })) });
const PerguntaSchema = z.object({ conversationId: z.string(), responseId: z.string(), status: z.string() });
const RespostaSchema = z.object({
  status: z.string(), passos: z.array(z.string()).default([]), resposta: z.string().optional(), link: z.string().optional(), conector: z.boolean().default(false),
  consultas: z.array(z.object({ itemId: z.string(), embedId: z.string(), sql: z.string() })).default([]),
  fontes: z.array(FonteSchema).default([]), tabelas: z.array(z.string()).default([]),
});
const ResultadoSchema = z.object({
  statement: z.object({ manifest: z.object({ schema: z.object({ columns: z.array(z.object({ name: z.string(), type_name: z.string() })) }) }), result: z.object({ data_array: z.array(z.array(z.string().nullable())) }) }),
  total: z.number(), truncado: z.boolean(),
});
const OntologiaSchema = z.object({ mes: z.string(), respostas: z.number(), perguntas: z.array(z.string()), grafo: GrafoSchema });
const SchemasSchema = z.object({ schemas: z.array(z.object({ catalogo: z.string(), schema: z.string() })) });
const MapaSchema = z.object({ catalogo: z.string(), schema: z.string(), grafo: GrafoSchema, linhagem: z.enum(['ok', 'sem_acesso']), limite: z.boolean() });
const ColunasSchema = z.object({ colunas: z.array(z.object({ nome: z.string(), tipo: z.string(), comentario: z.string() })) });

type Resposta = z.infer<typeof RespostaSchema>;
type Resultado = z.infer<typeof ResultadoSchema>;
interface Turno { id: string; fim?: number; pergunta: string; conv: string; resp: string; estado: 'trabalhando' | 'completed' | 'incomplete' | 'failed' | 'erro'; dados: Resposta | null; resultados: Map<string, Resultado>; erro?: string }

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
/** Progress lines for people: no raw query results, no "Thinking:" prefix, no repeats, short. */
function passosLegiveis(passos: string[], max = 4): string[] {
  const vistos = new Set<string>(); const out: string[] = [];
  for (const p of passos) {
    if (/^(query result|resultado da consulta)/i.test(p.trim())) continue;
    const x = p.replace(/^(thinking|pensando)\s*:\s*/i, '').replace(/<!--.*?-->/g, '').trim();
    const k = x.toLowerCase().slice(0, 60);
    if (!x || vistos.has(k)) continue;
    vistos.add(k); out.push(x.length > 160 ? `${x.slice(0, 157)}...` : x);
  }
  return out.slice(-max);
}

// ---------- Chat ----------

/** Area context of the "Seus dados" journey: when an answer used none of the area tables, offer the general catalog or a spreadsheet. */
export interface AreaChat { schemas: string[]; temDados: boolean; perguntaGeral: string | null; onPerguntar: (q: string) => void }

function AvisoSemDados({ area }: { area: AreaChat }) {
  const { t } = useIdioma();
  const { d, m365, carregar } = useConectores();
  const navigate = useNavigate();
  const spLigado = Boolean(d?.disponivel && m365?.conectado);
  const usarSp = () => { void navigate('/dados?aba=sharepoint'); };
  return (
    <Alert className="border-border bg-muted/30"><AlertDescription className="space-y-2">
      <div className="font-medium text-foreground">{t(area.temDados ? 'dados.semDados.foraArea' : 'dados.semDados.titulo')}</div>
      <div>{t('dados.semDados.texto2')}</div>
      <div className="flex flex-wrap gap-2">
        {spLigado || !m365 ? <Button size="sm" variant={spLigado ? 'default' : 'outline'} onClick={usarSp}>{t('dados.semDados.sharepoint')}</Button>
          : <BotaoConectar url={m365.urlLogin} id="microsoft_365" nome="Microsoft 365" carregar={carregar} size="sm" rotulo={t('dados.semDados.conectarSp')} />}
        <Button size="sm" variant={spLigado ? 'outline' : 'default'} asChild><a href="/dados?aba=planilha">{t('dados.semDados.planilha')}</a></Button>
        {area.perguntaGeral && <Button size="sm" variant="ghost" className="h-auto whitespace-normal text-left py-1" onClick={() => area.onPerguntar(area.perguntaGeral!)}>{t('dados.semDados.geral')}</Button>}
      </div>
    </AlertDescription></Alert>
  );
}

function TurnoView({ turno, area, aviso = true }: { turno: Turno; area?: AreaChat | null; aviso?: boolean }) {
  const { t } = useIdioma();
  const d = turno.dados;
  const grafo = useMemo(() => (d ? grafoDaResposta(turno.pergunta, d.fontes, d.tabelas) : null), [d, turno.pergunta]);
  const texto = d && turno.estado !== 'trabalhando'
    ? (d.resposta ? citarNumerado(d.resposta, turno.conv) : turno.estado === 'failed' ? t('dados.chat.falhou') : t('dados.chat.incompleta'))
    : '';
  const seg = useSegundos(Number(turno.id), turno.estado === 'trabalhando', turno.fim ?? null);
  const ia = texto ? { id: `${turno.id}-a`, role: 'assistant' as const, status: 'COMPLETED', content: texto, attachments: [], queryResults: new Map() } : null;
  const fontes = d?.fontes ?? [];
  const comFontes = fontes.some((f) => f.tipo !== 'conversa');
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground [overflow-wrap:anywhere]">
          <div className="text-[10px] uppercase tracking-wide opacity-70">{t('dados.chat.voce')}</div>{turno.pergunta}
        </div>
      </div>
      {turno.estado === 'trabalhando' && (
        <Card><CardContent className="py-3 space-y-2 text-sm">
          <div className="flex items-center gap-2"><span className="size-2 animate-pulse rounded-full bg-[var(--brand)]" />{t('dados.chat.trabalhando')}<span className="tnum text-xs text-muted-foreground">· {fmtSeg(seg)} s</span></div>
          {seg > 30 && seg <= 120 && <p className="text-xs text-muted-foreground">{t('jornada.agente.demora30')}</p>}
          {seg > 120 && <p className="text-xs text-[var(--warn)]">{t('jornada.agente.demorando')}</p>}
          {(d?.passos.length ?? 0) > 0 && <><ul className="list-disc pl-5 text-xs text-muted-foreground space-y-0.5">{passosLegiveis(d!.passos).map((p) => <li key={p}>{p}</li>)}</ul><p className="pl-5 text-[11px] text-muted-foreground/80">{t('dados.chat.passosOrigem')}</p></>}
        </CardContent></Card>
      )}
      {turno.estado === 'erro' && <Alert variant="destructive"><AlertDescription>{turno.erro === ERRO_REDE ? turno.erro : /403|acesso|permiss/i.test(turno.erro ?? '') ? t('jornada.erros.semAcesso') : t('jornada.erros.genie')}</AlertDescription></Alert>}
      {ia && d && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <span className="inline-flex size-6 items-center justify-center rounded-md bg-[var(--brand-soft)]"><img src="/brand/genie.svg" alt="" width={14} height={14} /></span>Genie One
            {turno.estado === 'completed' && <span className="font-normal text-[var(--ok)] tnum">· {t('jornada.agente.respondida')} · {fmtSeg(seg)} s</span>}
            {d.link && <a href={d.link} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 font-normal underline">{t('dados.chat.abrirGenieOne')}<ExternalLink className="size-3" /></a>}
          </div>
          <GenieChatMessage message={ia} className={MD} />
          {area && aviso && !d.conector && turno.estado === 'completed' && !d.tabelas.some((tb) => area.schemas.some((sc) => tb.toLowerCase().startsWith(sc.toLowerCase() + '.'))) && <AvisoSemDados area={area} />}
          {d.consultas.map((c, i) => {
            const r = turno.resultados.get(c.itemId);
            if (r && r.total === 0) return null;
            return <GraficoResultado key={c.itemId} titulo={`${t('dados.chat.consulta')} ${i + 1}`} sql={c.sql} statement={r?.statement ?? null} total={r?.total ?? 0} truncado={r?.truncado ?? false} />;
          })}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">{t('dados.chat.fontes')}:</span>
            {fontes.length === 0 && <span className="text-muted-foreground">{t('dados.chat.semFontes')}</span>}
            {fontes.map((f, i) => (
              <a key={`${f.tipo}:${f.id}`} href={f.url} target="_blank" rel="noreferrer">
                <Badge variant="outline" className="gap-1.5 font-normal hover:bg-muted">
                  <span className="rounded bg-[var(--brand-soft)] px-1 text-[10px] font-semibold text-[var(--brand)]">{i + 1}</span>
                  {t(`dados.legenda.${f.tipo}`)} · {f.tipo === 'tabela' ? f.id.split('.').pop() : f.nome}
                </Badge>
              </a>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            {d.passos.length > 0 && (
              <details className="text-xs"><summary className="cursor-pointer text-muted-foreground">{t('dados.chat.passos')} ({d.passos.length}) <span className="opacity-70">· {t('dados.chat.passosOrigem')}</span></summary>
                <ul className="mt-1 list-disc pl-5 text-muted-foreground space-y-0.5">{d.passos.map((p) => <li key={p}>{p}</li>)}</ul></details>
            )}
            {grafo && grafo.nos.length > 1 && (
              <details className="text-xs" open={comFontes}><summary className="cursor-pointer text-muted-foreground">{t('dados.chat.grafo')}</summary>
                <div className="mt-2"><GrafoResposta grafo={grafo} /></div></details>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Genie One chat. In the journey, `onResposta` refreshes the checklist when an answer is done, `aposResposta` shows a card
 * below the last finished answer (e.g. "did you find your data?") and `semAviso` hides the no-data notice while that card is open.
 */
export function Chat({ texto, setTexto, caso, area = null, sugestoes = [], evitar = [], exemplos = [], info = null, onResposta, aposResposta = null, semAviso = false, onPergunta, pedido = null }: {
  texto: string; setTexto: (v: string) => void; caso: string | null; area?: AreaChat | null; sugestoes?: string[]; evitar?: string[]; exemplos?: string[]; info?: InfoAgente | null;
  onResposta?: () => void; aposResposta?: ReactNode; semAviso?: boolean; onPergunta?: (q: string) => void;
  /** A question to send right away (from a case, a step or a suggestion): each new `n` sends `q`. */
  pedido?: { q: string; n: number } | null;
}) {
  const { t } = useIdioma();
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [conversa, setConversa] = useState<string | undefined>();
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  const onRespostaRef = useRef(onResposta);
  useEffect(() => { onRespostaRef.current = onResposta; }, [onResposta]);
  const ocupado = turnos.some((x) => x.estado === 'trabalhando');
  const mudar = (id: string, f: (x: Turno) => Turno) => setTurnos((ts) => ts.map((x) => (x.id === id ? f(x) : x)));

  const acompanhar = useCallback(async (id: string, pergunta: string, conv: string, resp: string, casoDe: string | null) => {
    const ini = Date.now(); const fim = ini + 10 * 60_000;
    let falhas = 0;
    while (vivo.current && Date.now() < fim) {
      // Short waits while most answers arrive, then longer ones: fewer calls to Genie One for slow questions.
      const passou = Date.now() - ini;
      await esperar(passou < 30_000 ? 2500 : passou < 90_000 ? 4000 : 7000);
      let r: Resposta;
      try { r = await getJson(`/api/dados/resposta/${conv}/${resp}?pergunta=${encodeURIComponent(pergunta)}${casoDe ? `&caso=${encodeURIComponent(casoDe)}` : ''}`, RespostaSchema); falhas = 0; }
      catch (e) {
        // One failed check (network blip, cold start) is retried; three in a row end the turn with a retry button.
        if (++falhas < 3) continue;
        mudar(id, (x) => ({ ...x, estado: 'erro', erro: (e as Error).message })); return;
      }
      if (r.status === 'in_progress') { mudar(id, (x) => ({ ...x, dados: r })); continue; }
      const estado = r.status === 'completed' ? 'completed' : r.status === 'failed' ? 'failed' : 'incomplete';
      mudar(id, (x) => ({ ...x, estado, dados: r, fim: Date.now() }));
      onRespostaRef.current?.();
      for (const c of r.consultas.slice(0, 4)) {
        void getJson(`/api/dados/resultado/${conv}/${resp}/${c.itemId}`, ResultadoSchema)
          .then((res) => mudar(id, (x) => ({ ...x, resultados: new Map(x.resultados).set(c.itemId, res) }))).catch(() => {});
      }
      return;
    }
    mudar(id, (x) => (x.estado === 'trabalhando' ? { ...x, estado: 'incomplete' } : x));
  }, []);

  const perguntar = async (q?: string) => {
    const pergunta = (q ?? texto).trim();
    if (pergunta.length < 3 || ocupado) return;
    setTexto(''); onPergunta?.(pergunta);
    const id = String(Date.now());
    setTurnos((ts) => [...ts, { id, pergunta, conv: '', resp: '', estado: 'trabalhando', dados: null, resultados: new Map() }]);
    const r = await postJson('/api/dados/perguntar', { pergunta, conversationId: conversa }, PerguntaSchema);
    if (!r.ok) { mudar(id, (x) => ({ ...x, estado: 'erro', erro: r.error })); return; }
    setConversa(r.data.conversationId);
    mudar(id, (x) => ({ ...x, conv: r.data.conversationId, resp: r.data.responseId }));
    void acompanhar(id, pergunta, r.data.conversationId, r.data.responseId, caso);
  };

  const perguntarRef = useRef(perguntar);
  useEffect(() => { perguntarRef.current = perguntar; });
  const ultimoPedido = useRef(0);
  useEffect(() => {
    if (!pedido || pedido.n === ultimoPedido.current || ocupado) return;
    // Marked when it is actually sent: a re-render before the timeout cancels it and the next run must try again.
    const id = setTimeout(() => { ultimoPedido.current = pedido.n; void perguntarRef.current(pedido.q); }, 0);
    return () => clearTimeout(id);
  }, [pedido, ocupado]);
  const novaConversa = () => { setTurnos([]); setConversa(undefined); };
  const refazer = (x: Turno) => { setTurnos((ts) => ts.filter((y) => y.id !== x.id)); void perguntar(x.pergunta); };
  const ultimo = turnos[turnos.length - 1];
  // The "no data in your area" notice shows once per conversation: on the first finished answer that used none of the person's tables.
  const usouMeus = (x: Turno) => Boolean(x.dados?.conector) || Boolean(area && x.dados?.tabelas.some((tb) => area.schemas.some((sc) => tb.toLowerCase().startsWith(sc.toLowerCase() + '.'))));
  const primeiroAviso = turnos.find((x) => x.estado === 'completed' && x.dados && !usouMeus(x))?.id ?? null;
  const lista = turnos.map((x) => (
    <div key={x.id} className="space-y-2">
      <TurnoView turno={x} area={semAviso ? null : area} aviso={x.id === primeiroAviso} />
      {(x.estado === 'erro' || x.estado === 'failed') && !ocupado && <Button size="sm" variant="outline" onClick={() => refazer(x)}>{t('jornada.erros.tentar')}</Button>}
      {x === ultimo && x.estado === 'completed' && !ocupado && x.dados?.resposta && (
        <SugestoesResposta key={x.resp} pergunta={x.pergunta} resposta={x.dados.resposta} tabelas={x.dados.tabelas} evitar={[...sugestoes, ...evitar, ...turnos.map((y) => y.pergunta)]} onPerguntar={(q) => void perguntar(q)} />
      )}
    </div>
  ));
  const campo = (
    <Textarea id="chat-dados-campo" value={texto} onChange={(e) => setTexto(e.target.value)} rows={area ? 1 : 2} disabled={ocupado} placeholder={t(area ? 'dados.chat.placeholderJornada' : 'dados.chat.placeholder')} className={area ? 'min-h-10 max-h-32 resize-none' : 'min-h-12 max-h-40 resize-none'}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void perguntar(); } }} />
  );
  // "Seus dados" journey: the same framed panel as VC em números (header with New conversation, one-line input).
  if (area) return (
    <div className="flex flex-col overflow-hidden rounded-lg border bg-card min-h-[420px]">
      {info ? <CabecalhoChat info={info} direita={turnos.length > 0 && <Button variant="ghost" size="sm" className="h-7" disabled={ocupado} onClick={novaConversa}>{t('dados.chat.novaConversa')}</Button>} /> : (
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2 text-sm">
        <span className="font-medium">{t('jornada.geral.modo_dados')}</span>
        {turnos.length > 0 && <Button variant="ghost" size="sm" disabled={ocupado} onClick={novaConversa}>{t('dados.chat.novaConversa')}</Button>}
      </div>)}
      <div className="flex-1 space-y-4 p-4">
        {turnos.length === 0 ? <ComeceAqui texto={t('dados.chat.vazio')} exemplos={exemplos} onPerguntar={(q) => void perguntar(q)} /> : lista}
        {aposResposta && turnos.some((x) => x.estado === 'completed') && !ocupado && aposResposta}
      </div>
      <div className="sticky bottom-[calc(var(--bottom-nav-h,0px))] flex items-end gap-2 border-t bg-card p-3">
        {campo}
        <Button onClick={() => void perguntar()} disabled={ocupado || texto.trim().length < 3} title={texto.trim().length < 3 ? t('jornada.erros.escreva') : undefined}>{t('dados.chat.enviar')}</Button>
      </div>
      {texto.trim().length > 0 && texto.trim().length < 3 && <p role="status" className="px-3 pt-1 text-xs text-[var(--warn)]">{t('jornada.erros.minimo')}</p>}
      <p className="px-3 pb-2.5 text-xs leading-snug text-muted-foreground">{t('dados.chat.avisoJornada')}</p>
    </div>
  );
  return (
    <div className="space-y-4">
      {turnos.length === 0
        ? <Card><CardContent className="py-6 text-center text-sm text-muted-foreground space-y-3">
            <div>{t('dados.chat.vazio')}</div>
            {sugestoes.length > 0 && <div className="flex flex-wrap justify-center gap-2">{sugestoes.map((q) => (
              <Button key={q} size="sm" variant="outline" className="h-auto whitespace-normal text-left py-1.5" onClick={() => setTexto(q)}>{q}</Button>
            ))}</div>}
          </CardContent></Card>
        : lista}
      {aposResposta && turnos.some((x) => x.estado === 'completed') && !ocupado && aposResposta}
      <div className="sticky bottom-[calc(var(--bottom-nav-h,0px)+0.5rem)] rounded-lg border bg-card p-3 space-y-2 shadow-sm">
        <div className="flex items-end gap-2">
          {campo}
          <div className="flex flex-col gap-1">
            <Button onClick={() => void perguntar()} disabled={ocupado || texto.trim().length < 3}>{t('dados.chat.enviar')}</Button>
            {turnos.length > 0 && <Button variant="ghost" size="sm" disabled={ocupado} onClick={novaConversa}>{t('dados.chat.novaConversa')}</Button>}
          </div>
        </div>
        <p className="text-[11px] leading-snug text-muted-foreground">{t('dados.chat.aviso')}</p>
      </div>
    </div>
  );
}

// ---------- Ontology used ----------
function OntologiaUsada({ ativa }: { ativa: boolean }) {
  const { t } = useIdioma();
  const [d, setD] = useState<z.infer<typeof OntologiaSchema> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => { if (ativa) getJson('/api/dados/ontologia', OntologiaSchema).then((x) => { setD(x); setErro(null); }).catch((e: Error) => setErro(e.message)); }, [ativa]);
  if (erro) return <Alert variant="destructive"><AlertDescription>{t('dados.erro', { error: erro })}</AlertDescription></Alert>;
  if (!d) return <Skeleton className="h-80 w-full" />;
  if (!d.respostas) return <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">{t('dados.ontologia.vazio')}</CardContent></Card>;
  const top = d.grafo.nos.filter((n) => n.tipo !== 'pergunta').sort((a, b) => b.peso - a.peso).slice(0, 8);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t('dados.ontologia.resumo', { n: d.respostas })}. {t('dados.ontologia.aviso')}</p>
      <GrafoForca grafo={d.grafo} altura={420} />
      <div className="grid gap-4 md:grid-cols-2">
        <Card><CardContent className="py-3 text-sm space-y-1.5">
          <div className="font-medium">{t('dados.ontologia.maisUsados')}</div>
          {top.map((n) => (
            <div key={n.id} className="flex items-center justify-between gap-2">
              <span className="truncate">{n.url ? <a className="underline" href={n.url} target="_blank" rel="noreferrer">{n.rotulo}</a> : n.rotulo} <span className="text-xs text-muted-foreground">· {t(`dados.legenda.${n.tipo}`)}</span></span>
              <span className="tnum text-muted-foreground">{n.peso}</span>
            </div>
          ))}
        </CardContent></Card>
        <Card><CardContent className="py-3 text-sm space-y-1.5">
          <div className="font-medium">{t('dados.ontologia.ultimas')}</div>
          {d.perguntas.map((p, i) => <div key={i} className="truncate text-muted-foreground" title={p}>{p}</div>)}
        </CardContent></Card>
      </div>
    </div>
  );
}

// ---------- Data map ----------
const CHAVE_SCHEMA = 'desafio-genie:mapa-schema';
interface Detalhe { tipo?: string; comentario?: string; dono?: string; pk?: string[]; externa?: boolean }
const lerDetalhe = (n: No): Detalhe => { try { return JSON.parse(n.detalhe ?? '{}') as Detalhe; } catch { return {}; } };

function MapaDados({ ativa, onPerguntar }: { ativa: boolean; onPerguntar: (texto: string) => void }) {
  const { t } = useIdioma();
  const [schemas, setSchemas] = useState<{ catalogo: string; schema: string }[] | null>(null);
  const [escolhido, setEscolhido] = useState<string>(() => { try { return localStorage.getItem(CHAVE_SCHEMA) ?? ''; } catch { return ''; } });
  const [mapa, setMapa] = useState<z.infer<typeof MapaSchema> | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sel, setSel] = useState<No | null>(null);
  const [colunas, setColunas] = useState<z.infer<typeof ColunasSchema>['colunas'] | null>(null);
  // Only the newest request counts: a slow answer for a schema or table already left must not replace the current one.
  const pedidoMapa = useRef(0);
  const pedidoTabela = useRef(0);
  const carregar = useCallback((v: string) => {
    const [c, s] = v.split('.');
    if (!c || !s) return;
    try { localStorage.setItem(CHAVE_SCHEMA, v); } catch { /* private mode */ }
    const n = ++pedidoMapa.current;
    pedidoTabela.current++;
    setCarregando(true); setSel(null); setColunas(null); setErro(null);
    getJson(`/api/dados/mapa?catalogo=${encodeURIComponent(c)}&schema=${encodeURIComponent(s)}`, MapaSchema)
      .then((x) => { if (n === pedidoMapa.current) setMapa(x); })
      .catch((e: Error) => { if (n === pedidoMapa.current) setErro(e.message); })
      .finally(() => { if (n === pedidoMapa.current) setCarregando(false); });
  }, []);
  // First visit to the tab: list the schemas the person can see and reopen the last map chosen on this computer.
  const iniciado = useRef(false);
  useEffect(() => {
    if (!ativa || iniciado.current) return;
    iniciado.current = true;
    getJson('/api/dados/schemas', SchemasSchema).then((x) => {
      setSchemas(x.schemas);
      if (escolhido && x.schemas.some((s) => `${s.catalogo}.${s.schema}` === escolhido)) carregar(escolhido);
    }).catch((e: Error) => { iniciado.current = false; setErro(e.message); }); // the next visit to the tab tries again
  }, [ativa, escolhido, carregar]);
  const escolher = (n: No) => {
    setSel(n); setColunas(null);
    const p = ++pedidoTabela.current;
    if (n.id.split('.').length === 3) getJson(`/api/dados/tabela?fq=${encodeURIComponent(n.id)}`, ColunasSchema).then((x) => { if (p === pedidoTabela.current) setColunas(x.colunas); }).catch(() => { if (p === pedidoTabela.current) setColunas([]); });
  };
  const det = sel ? lerDetalhe(sel) : null;
  const grafo: Grafo | null = mapa?.grafo ?? null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1 max-w-md space-y-1">
          <div className="text-xs text-muted-foreground">{t('dados.mapa.escolher')}</div>
          <Select value={escolhido || undefined} onValueChange={(v) => { setEscolhido(v); carregar(v); }} disabled={!schemas}>
            <SelectTrigger><SelectValue placeholder={t('dados.mapa.escolher')} /></SelectTrigger>
            <SelectContent>{(schemas ?? []).map((s) => { const v = `${s.catalogo}.${s.schema}`; return <SelectItem key={v} value={v}>{v}</SelectItem>; })}</SelectContent>
          </Select>
        </div>
        <p className="text-xs text-muted-foreground pb-2">{t('dados.mapa.identidade')}</p>
      </div>
      {erro && <Alert variant="destructive"><AlertDescription>{t('dados.erro', { error: erro })}</AlertDescription></Alert>}
      {carregando && <Skeleton className="h-96 w-full" />}
      {!carregando && !mapa && !erro && <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">{t('dados.mapa.vazio')}</CardContent></Card>}
      {!carregando && mapa && grafo && (grafo.nos.length === 0
        ? <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">{t('dados.mapa.semTabelas')}</CardContent></Card>
        : (
          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <div className="space-y-2">
              {mapa.linhagem === 'sem_acesso' && <p className="text-xs text-[var(--warn)]">{t('dados.mapa.semLinhagem')}</p>}
              {mapa.limite && <p className="text-xs text-muted-foreground">{t('dados.mapa.limite')}</p>}
              <GrafoForca grafo={grafo} altura={460} direcionado onNo={escolher} selecionado={sel?.id ?? null} />
            </div>
            <Card><CardContent className="py-3 text-sm space-y-2">
              {!sel || !det ? <p className="text-muted-foreground">{t('dados.mapa.cliqueTabela')}</p> : (
                <>
                  <div className="font-medium break-all">{sel.id}</div>
                  {det.externa ? <p className="text-xs text-muted-foreground">{t('dados.mapa.externa')}</p> : (
                    <div className="text-xs leading-snug text-muted-foreground space-y-1 [&_p]:my-0">
                      {det.comentario && <p className="text-sm leading-snug text-foreground">{det.comentario}</p>}
                      <p>{t('dados.mapa.tipo')}: {det.tipo}</p>
                      {det.dono && <p>{t('dados.mapa.dono')}: {det.dono}</p>}
                      {(det.pk?.length ?? 0) > 0 && <p>{t('dados.mapa.chave')}: {det.pk!.join(', ')}</p>}
                    </div>
                  )}
                  <div className="font-medium pt-1">{t('dados.mapa.colunas')}</div>
                  {!colunas ? <Skeleton className="h-24 w-full" /> : (
                    <ul className="max-h-64 overflow-auto text-xs space-y-1">
                      {colunas.map((c) => <li key={c.nome}><span className="font-mono">{c.nome}</span> <span className="text-muted-foreground">{c.tipo}</span>{c.comentario && <div className="text-muted-foreground">{c.comentario}</div>}</li>)}
                    </ul>
                  )}
                  <Button size="sm" className="w-full" onClick={() => onPerguntar(t('dados.mapa.perguntaModelo', { tabela: sel.id }))}>{t('dados.mapa.perguntar')}</Button>
                </>
              )}
            </CardContent></Card>
          </div>
        ))}
    </div>
  );
}

/** "Pergunte aos seus dados": Genie One (MCP) with the person's login, the ontology the answers used and the data map. */
export function DadosPage() {
  const { t } = useIdioma();
  const { me } = useMe();
  // "Seus dados" journey: this page is "Meus dados" (spreadsheet and workshop cases); the chat lives on the home page.
  const jornada = me?.jornada === 'dados';
  const navigate = useNavigate();
  const abas = jornada ? ['casos', 'planilha', 'sharepoint'] : (me?.dadosAbas ?? ['casos', 'chat', 'ontologia', 'mapa']);
  const casosAtivo = Boolean(me?.casos) && abas.includes('casos');
  const tem = (a: string) => abas.includes(a);
  // The tab asked for (?aba=, hash or click); the one shown is worked out on every render, because /api/me (journey, tabs)
  // can arrive after the first render and a tab that does not exist in this journey would leave the page empty.
  const [abaPedida, setAba] = useState<string | null>(() => { const q = new URLSearchParams(window.location.search).get('aba'); return window.location.hash === '#sharepoint' ? 'sharepoint' : q; });
  const visiveis = abas.filter((a) => a !== 'casos' || casosAtivo);
  const aba = abaPedida && visiveis.includes(abaPedida) ? abaPedida : casosAtivo ? 'casos' : jornada ? 'planilha' : (visiveis[0] ?? 'chat');
  const perguntarNoInicio = (q: string, caso?: string) => { void navigate(`/?pergunta=${encodeURIComponent(q)}${caso ? `&caso=${encodeURIComponent(caso)}` : ''}`); };
  const con = useConectores();
  const [texto, setTexto] = useState('');
  // The case a question came from (asked from a case card): stored with the answer for the survey report.
  const [caso, setCaso] = useState<string | null>(null);
  if (me && !me.chatDados) return <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">{t('geral.naoEncontrada.texto')}</CardContent></Card>;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t(jornada ? 'dados.eyebrowJornada' : 'dados.eyebrow')} title={t(jornada ? 'dados.tituloJornada' : 'dados.titulo')} description={jornada ? t('dados.descricaoJornada') : casosAtivo ? t('dados.descricaoCasos') : t('dados.descricao')} />
      <Tabs value={aba} onValueChange={setAba}>
        <TabsList className="h-auto max-w-full flex-wrap justify-start">
          {jornada && casosAtivo && <TabsTrigger value="casos">{t('jornada.vitrine.eyebrow')}</TabsTrigger>}
          {tem('planilha') && <TabsTrigger value="planilha">{t('dados.abas.planilha')}</TabsTrigger>}
          {tem('sharepoint') && <TabsTrigger value="sharepoint" className="gap-1.5">{t('dados.abas.sharepoint')}{con.m365?.conectado && <span aria-hidden className="size-1.5 rounded-full bg-[var(--ok)]" />}</TabsTrigger>}
          {!jornada && casosAtivo && <TabsTrigger value="casos">{t('dados.abas.casos')}</TabsTrigger>}
          {tem('chat') && <TabsTrigger value="chat">{t('dados.abas.chat')}</TabsTrigger>}
          {tem('ontologia') && <TabsTrigger value="ontologia">{t('dados.abas.ontologia')}</TabsTrigger>}
          {tem('mapa') && <TabsTrigger value="mapa">{t('dados.abas.mapa')}</TabsTrigger>}
        </TabsList>
        {tem('planilha') && <TabsContent value="planilha" className="pt-4"><MinhasPlanilhas onPerguntar={perguntarNoInicio} /></TabsContent>}
        {tem('sharepoint') && <TabsContent value="sharepoint" className="pt-4"><ArquivoSharepoint onPerguntar={perguntarNoInicio} /></TabsContent>}
        {casosAtivo && jornada && <TabsContent value="casos" className="pt-4"><ResultadosWorkshops ativa={aba === 'casos'} onPerguntar={(q, c) => perguntarNoInicio(q, c)} /></TabsContent>}
        {casosAtivo && !jornada && <TabsContent value="casos" className="pt-4"><SeusCasos ativa={aba === 'casos'} onPerguntar={(q, c) => { if (jornada) { perguntarNoInicio(q); return; } setTexto(q); setCaso(c); setAba('chat'); }} /></TabsContent>}
        {tem('chat') && <TabsContent value="chat" forceMount className="data-[state=inactive]:hidden pt-4"><Chat texto={texto} setTexto={setTexto} caso={caso} /></TabsContent>}
        {tem('ontologia') && <TabsContent value="ontologia" className="pt-4"><OntologiaUsada ativa={aba === 'ontologia'} /></TabsContent>}
        {tem('mapa') && <TabsContent value="mapa" forceMount className="data-[state=inactive]:hidden pt-4"><MapaDados ativa={aba === 'mapa'} onPerguntar={(v) => { setTexto(v); setCaso(null); setAba('chat'); }} /></TabsContent>}
      </Tabs>
    </div>
  );
}
