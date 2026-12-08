import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AlertDescription, Badge, Button, GenieChatMessage, Textarea, useGenieChat } from '@databricks/appkit-ui/react';
import { Brain, CheckCircle2, Database, MessageSquare, Square, Wrench } from 'lucide-react';
import { getJson, post } from '../api';
import { z } from 'zod';
import { useIdioma } from '../i18n';
import { useMe } from '../lib/me';
import { MD } from '../lib/markdown';
import { citarAgente, lerSse, reduzirAgente, tabelaDoMarkdown, tabelasDoTurno, turnoVazio, type TurnoAgente } from '../../../shared/agente';
import { limparTabelasMd, paraStatement } from '../../../shared/ontologia';
import { GraficoResultado } from './GraficoResultado';
import { ComeceAqui, SugestoesResposta } from './SugestoesResposta';
import { CabecalhoChat, PainelGenie } from './PainelGenie';
import { HistoricoPerguntas } from './HistoricoPerguntas';
import { fmtSeg, useSegundos } from '../lib/tempo';

type Modo = 'chat' | 'agente';
const HistSchema = z.object({ itens: z.array(z.object({ responseId: z.string(), pergunta: z.string(), resposta: z.string(), modo: z.string(), criadoEm: z.string() })) });
interface Turno { id: string; pergunta: string; inicio: number; fim: number | null; t: TurnoAgente; erroRede: string | null }

/** Agent mode: POST to the app, which relays the SSE of the Genie Agent with the person's login; each event updates the turn. */
function useAgenteGenie(onRespondida: () => void) {
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const conversa = useRef<string | null>(null);
  const aborto = useRef<AbortController | null>(null);
  const cb = useRef(onRespondida);
  useEffect(() => { cb.current = onRespondida; }, [onRespondida]);
  useEffect(() => () => aborto.current?.abort(), []);
  const mudar = (id: string, f: (x: Turno) => Turno) => setTurnos((ts) => ts.map((x) => (x.id === id ? f(x) : x)));
  const ocupado = turnos.some((x) => !x.fim);
  const perguntar = useCallback(async (pergunta: string) => {
    const id = String(Date.now());
    setTurnos((ts) => [...ts, { id, pergunta, inicio: Date.now(), fim: null, t: turnoVazio(), erroRede: null }]);
    const ac = new AbortController(); aborto.current = ac;
    try {
      const r = await fetch('/api/agente/perguntar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ac.signal,
        body: JSON.stringify({ pergunta, ...(conversa.current ? { conversationId: conversa.current } : {}) }) });
      if (!r.ok || !r.body) { const j = (await r.json().catch(() => ({}))) as { error?: string }; throw new Error(j.error ?? `HTTP ${r.status}`); }
      const leitor = r.body.getReader(); const dec = new TextDecoder(); let resto = '';
      for (;;) {
        const { value, done } = await leitor.read();
        if (done) break;
        const l = lerSse(resto + dec.decode(value, { stream: true })); resto = l.resto;
        if (l.eventos.length) mudar(id, (x) => ({ ...x, t: l.eventos.reduce(reduzirAgente, x.t) }));
      }
      setTurnos((ts) => ts.map((x) => {
        if (x.id !== id) return x;
        if (x.t.conversationId) conversa.current = x.t.conversationId;
        return { ...x, fim: Date.now(), t: x.t.status === 'in_progress' ? { ...x.t, status: 'incomplete' } : x.t };
      }));
      cb.current();
    } catch (e) {
      mudar(id, (x) => ({ ...x, fim: Date.now(), erroRede: ac.signal.aborted ? null : (e as Error).message, t: { ...x.t, status: ac.signal.aborted ? 'incomplete' : 'failed' } }));
    }
  }, []);
  const cancelar = () => {
    const ult = turnos[turnos.length - 1];
    if (ult?.t.conversationId && ult.t.responseId) void post('/api/agente/cancelar', { conversationId: ult.t.conversationId, responseId: ult.t.responseId });
    aborto.current?.abort();
  };
  const nova = () => { aborto.current?.abort(); conversa.current = null; setTurnos([]); };
  return { turnos, ocupado, perguntar, cancelar, nova };
}

type MensagemChat = ReturnType<typeof useGenieChat>['messages'][number];
/**
 * Chat mode in our own layout (the AppKit list shows "You", "AI", "Asking AI..." and "SQL Query" in English only): the question,
 * the answer with citations, each query as our chart/table/SQL card and a live progress line, as in agent mode.
 */
function ChatTurnos({ mensagens, trabalhando, segundos, evitar, onSugestao }: { mensagens: MensagemChat[]; trabalhando: boolean; segundos: number; evitar: string[]; onSugestao: (q: string) => void }) {
  const { t } = useIdioma();
  const ultimaUser = [...mensagens].reverse().find((m) => m.role === 'user');
  const respondeu = ultimaUser ? mensagens.indexOf(ultimaUser) < mensagens.length - 1 && Boolean(mensagens[mensagens.length - 1].content) : false;
  return (
    <div className="space-y-5 p-4">
      {mensagens.filter((m, i) => !(m.role === 'user' && mensagens.slice(i + 1).find((y) => y.role === 'user')?.content === m.content && !(mensagens[i + 1]?.content))).map((m) => m.role === 'user' ? (
        <div key={m.id} className="flex justify-end"><div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground [overflow-wrap:anywhere]">{m.content}</div></div>
      ) : (
        <div key={m.id} className="space-y-3">
          {m.error && <Alert variant="destructive"><AlertDescription>{t('jornada.erros.genie')}</AlertDescription></Alert>}
          {m.content && <GenieChatMessage message={{ ...m, content: citarAgente(limparTabelasMd(m.content)), attachments: [] }} className={MD} />}
          {m.attachments.filter((a) => a.query && a.attachmentId).map((a) => {
            const st = m.queryResults.get(a.attachmentId!);
            if (st && st.result.data_array.length === 0) return null;
            return <GraficoResultado key={a.attachmentId} titulo={a.query?.title || a.query?.description || t('dados.chat.consulta')} sql={a.query?.query ?? ''} statement={st ?? null} total={st?.result.data_array.length ?? 0} truncado={false} />;
          })}
        </div>
      ))}
      {respondeu && !trabalhando && ultimaUser && (() => {
        const ultima = mensagens[mensagens.length - 1];
        const doGenie = ultima.attachments.flatMap((a) => a.suggestedQuestions ?? []);
        return <SugestoesResposta key={ultima.id} pergunta={ultimaUser.content} resposta={ultima.content} prontas={doGenie.length ? doGenie : undefined}
          evitar={[...evitar, ...mensagens.filter((m) => m.role === 'user').map((m) => m.content)]} onPerguntar={onSugestao} />;
      })()}
      {trabalhando && !respondeu && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="size-2 animate-pulse rounded-full bg-[var(--brand)]" /><span className="font-medium text-foreground">{t('jornada.agente.respondendo')}</span><span className="tnum">· {fmtSeg(segundos)} s</span>
          {segundos > 30 && <span>· {t('jornada.agente.demora30')}</span>}
        </div>
      )}
    </div>
  );
}

/** One agent-mode turn: live progress, the answer, the charts, where the data comes from, tools used and the reasoning (closed). */
function TurnoAgenteView({ x }: { x: Turno }) {
  const { t } = useIdioma();
  const vivo = !x.fim;
  const seg = useSegundos(x.inicio, vivo, x.fim);
  const tt = x.t;
  const consultas = tt.etapas.filter((e) => e.tipo === 'consulta');
  const graficos = new Set(tt.etapas.filter((e) => e.tipo === 'grafico' && e.consulta).map((e) => e.consulta!));
  const destaque = consultas.filter((c) => graficos.has(c.id));
  const mostrar = destaque.length ? destaque : consultas.slice(-1);
  const tabelas = useMemo(() => tabelasDoTurno(tt), [tt]);
  const ferramentas = [
    consultas.length ? `${t('jornada.agente.ferSql')} ×${consultas.length}` : null,
    graficos.size ? `${t('jornada.agente.ferGrafico')} ×${graficos.size}` : null,
  ].filter(Boolean) as string[];
  const ultima = [...tt.etapas].reverse().find((e) => e.tipo === 'raciocinio' || e.tipo === 'consulta');
  const msg = tt.resposta ? { id: `${x.id}-a`, role: 'assistant' as const, status: 'COMPLETED', content: citarAgente(limparTabelasMd(tt.resposta)), attachments: [], queryResults: new Map() } : null;
  return (
    <div className="space-y-3">
      <div className="flex justify-end"><div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground [overflow-wrap:anywhere]">{x.pergunta}</div></div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {vivo ? <span className="size-2 animate-pulse rounded-full bg-[var(--brand)]" /> : tt.status === 'completed' ? <CheckCircle2 className="size-3.5 text-[var(--ok)]" /> : null}
        <span className={tt.status === 'completed' && !vivo ? 'text-[var(--ok)] font-medium' : 'font-medium text-foreground'}>
          {vivo ? t('jornada.agente.raciocinando') : tt.status === 'completed' ? t('jornada.agente.respondida') : tt.status === 'failed' ? t('jornada.agente.falhou') : t('jornada.agente.interrompida')}
        </span>
        <span className="tnum">· {fmtSeg(seg)} s</span><span className="tnum">· {tt.eventos === 1 ? t('jornada.agente.evento1') : t('jornada.agente.eventos', { n: tt.eventos })}</span>
      </div>
      {vivo && ultima && <p className="pl-4 text-xs text-muted-foreground">{ultima.titulo}</p>}
      {vivo && seg > 30 && seg <= 120 && <p className="pl-4 text-xs text-muted-foreground">{t('jornada.agente.demora30')}</p>}
      {vivo && seg > 120 && <p className="pl-4 text-xs text-[var(--warn)]">{t('jornada.agente.demorando')}</p>}
      {(x.erroRede || tt.erro) && <Alert variant="destructive"><AlertDescription>{/403|acesso|permiss/i.test(x.erroRede ?? tt.erro ?? '') ? t('jornada.erros.semAcesso') : t('jornada.erros.genie')}</AlertDescription></Alert>}
      {msg && <GenieChatMessage message={msg} className={MD} />}
      {!vivo && mostrar.map((c) => {
        const tb = c.resultado ? tabelaDoMarkdown(c.resultado) : null;
        if (!tb || tb.rows.length === 0) return null;
        return <GraficoResultado key={c.id} titulo={c.titulo} sql={c.sql ?? ''} statement={paraStatement({ columns: tb.columns, rows: tb.rows })} total={tb.rows.length} truncado={false} />;
      })}
      {!vivo && tabelas.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 text-muted-foreground"><Database className="size-3.5" />{t('jornada.agente.origem')}:</span>
          {tabelas.map((tb) => <Badge key={tb} variant="outline" className="font-normal">{tb.split('.').slice(-2).join('.')}</Badge>)}
        </div>
      )}
      {!vivo && ferramentas.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 text-muted-foreground"><Wrench className="size-3.5" />{t('jornada.agente.ferramentas')}:</span>
          {ferramentas.map((f) => <Badge key={f} variant="secondary" className="font-normal">{f}</Badge>)}
        </div>
      )}
      {tt.etapas.length > 0 && (
        <details className="rounded-lg border bg-card text-sm">
          <summary className="cursor-pointer select-none px-3 py-2 text-xs font-medium text-muted-foreground"><Brain className="mr-1 inline size-3.5" />{t('jornada.agente.raciocinio', { n: tt.etapas.length })}</summary>
          <ol className="space-y-3 border-t px-4 py-3">
            {tt.etapas.map((e, i) => (
              <li key={e.id} className="space-y-1.5">
                <div className="flex items-start gap-2 text-[13px]">
                  <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] tnum">{i + 1}</span>
                  <span className={e.tipo === 'raciocinio' ? 'text-muted-foreground' : 'font-medium'}>
                    {e.tipo === 'consulta' ? `${t('jornada.agente.ferSql')}: ` : e.tipo === 'grafico' ? `${t('jornada.agente.ferGrafico')}: ` : ''}{e.titulo}
                  </span>
                </div>
                {e.sql && <pre className="ml-7 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-muted/60 p-2 text-[11px] leading-snug">{e.sql}</pre>}
                {e.resultado && <div className="ml-7 max-h-56 overflow-auto"><GenieChatMessage message={{ id: `${e.id}-r`, role: 'assistant', status: 'COMPLETED', content: e.resultado, attachments: [], queryResults: new Map() }} className={MD} /></div>}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

/**
 * "VC em números": the general Genie Agent with public company data only (Fact Sheets and the area glossary), in Chat mode
 * (one question, one query) or Agent mode (plans, runs several queries and checks). Runs with the person's login; each answer
 * also counts as step 2 of phase 1.
 */
export function ChatGeral({ sugestoes, pergunta, onRespondida }: { sugestoes: string[]; pergunta: string | null; onRespondida: () => void }) {
  const { t, idioma } = useIdioma();
  const { me } = useMe();
  const [modo, setModo] = useState<Modo>('chat');
  const chat = useGenieChat({ alias: 'geral', persistInUrl: false });
  // The last 3 questions (chat and agent mode), read-only, so the person finds them again after leaving the page.
  const [hist, setHist] = useState<z.infer<typeof HistSchema>['itens']>([]);
  const carregarHist = useCallback(() => { getJson('/api/dados/historico?chat=geral', HistSchema).then((x) => setHist(x.itens)).catch(() => setHist([])); }, []);
  useEffect(() => { carregarHist(); }, [carregarHist]);
  const agente = useAgenteGenie(useCallback(() => { onRespondida(); setTimeout(carregarHist, 800); }, [onRespondida, carregarHist]));
  const [texto, setTexto] = useState('');
  const [feitas, setFeitas] = useState<Set<string>>(new Set());
  const enviados = useRef(new Set<string>());
  const esperas = useRef(new Set<number>());
  useEffect(() => { const e = esperas.current; return () => { e.forEach((x) => window.clearTimeout(x)); e.clear(); }; }, []);
  const ultima = useRef<string | null>(null);
  const [inicioChat, setInicioChat] = useState<number | null>(null);
  const segChat = useSegundos(inicioChat, chat.status === 'streaming');
  const ocupado = modo === 'chat' ? chat.status === 'streaming' : agente.ocupado;
  const [ultimaPerg, setUltimaPerg] = useState('');
  const [reenviada, setReenviada] = useState<string | null>(null);
  const enviar = useCallback((v: string, m: Modo = modo) => {
    const q = v.trim(); if (!q) return;
    if (m === 'chat' && chat.status === 'streaming') return;
    setFeitas((f) => new Set(f).add(q));
    if (m === 'chat') { setUltimaPerg(q); setInicioChat(Date.now()); chat.sendMessage(q); } else void agente.perguntar(q);
    setTexto('');
  }, [modo, chat, agente]);
  // A dropped connection right when the previous answer is closing ("network error", 0 bytes) is retried once, by itself.
  const erroRede = modo === 'chat' && /network|fetch|stream|abort/i.test(chat.error ?? '');
  useEffect(() => {
    if (!erroRede || !ultimaPerg || reenviada === ultimaPerg) return;
    const id = setTimeout(() => { setReenviada(ultimaPerg); chat.sendMessage(ultimaPerg); }, 1500);
    return () => clearTimeout(id);
  }, [erroRede, chat, ultimaPerg, reenviada]);
  // A question sent from outside (the no-data notice or a step of phase 1) is asked right away, in Chat mode.
  useEffect(() => {
    if (!pergunta || pergunta === ultima.current || chat.status === 'streaming') return;
    // Marked when it is actually sent: a re-render before the timeout cancels it and the next run must try again.
    const id = setTimeout(() => { ultima.current = pergunta; setModo('chat'); enviar(pergunta, 'chat'); }, 0);
    return () => clearTimeout(id);
  }, [pergunta, chat.status, enviar]);
  useEffect(() => {
    chat.messages.forEach((m, i) => {
      if (m.role !== 'assistant' || m.status !== 'COMPLETED' || enviados.current.has(m.id) || !chat.conversationId) return;
      enviados.current.add(m.id);
      const q = [...chat.messages.slice(0, i)].reverse().find((x) => x.role === 'user')?.content ?? '';
      const corpo = { messageId: m.id, conversationId: chat.conversationId, pergunta: q || '(pergunta)', resposta: (m.content ?? '').slice(0, 20000) };
      // The server checks the message with Genie (409 while it is not COMPLETED, 503 if Genie is down): credit only on ok,
      // retry after 3, 6 and 12 s, then free the id so the next change of messages tries once more.
      const registrar = (tentativa: number): void => {
        void post('/api/jornada/pergunta-geral', corpo).then((r) => {
          if (r.ok) { onRespondida(); carregarHist(); return; }
          if (tentativa >= 3) { enviados.current.delete(m.id); return; }
          const espera = window.setTimeout(() => { esperas.current.delete(espera); registrar(tentativa + 1); }, 3000 * 2 ** tentativa);
          esperas.current.add(espera);
        });
      };
      registrar(0);
    });
  }, [chat.messages, chat.conversationId, onRespondida]);
  const lista = modo === 'agente' && (me?.perguntasAgente.length ?? 0) > 0 ? me!.perguntasAgente : sugestoes;
  const vazio = modo === 'chat' ? chat.messages.length === 0 : agente.turnos.length === 0;
  const topo = (
    <div className="flex flex-wrap items-center gap-3">
      <div className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-sm" role="tablist" aria-label={t('jornada.agente.modo')}>
        {(['chat', 'agente'] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={modo === m} disabled={ocupado} onClick={() => setModo(m)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${modo === m ? 'bg-[var(--brand-soft)] font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
            {m === 'chat' ? <MessageSquare className="size-3.5" /> : <Brain className="size-3.5" />}{t(`jornada.agente.modo_${m}`)}
          </button>
        ))}
      </div>
      <span className="text-xs text-muted-foreground">{t(`jornada.agente.explica_${modo}`)}</span>
    </div>
  );
  return (
    <PainelGenie
      historico={<HistoricoPerguntas itens={hist} ocupado={ocupado} onPerguntar={(q, md) => { const m = md === 'agente' ? 'agente' : 'chat'; setModo(m); enviar(q, m); }} />} sugestoes={lista} feitas={feitas} ocupado={ocupado} onSugestao={(q) => enviar(q)}
      >
      <div className="flex flex-col overflow-hidden rounded-lg border bg-card min-h-[420px] max-h-[min(780px,85vh)]">
        <CabecalhoChat info={{ titulo: t('jornada.agente.titulo'), descricao: t('jornada.agente.descricao'), curta: t('jornada.painel.curtaAgente'), selos: [], url: me?.genieGeralUrl }}
          direita={!vazio && <Button variant="ghost" size="sm" className="h-7" disabled={ocupado} onClick={() => (modo === 'chat' ? chat.reset() : agente.nova())}>{t('dados.chat.novaConversa')}</Button>}
          abaixo={topo} />
        <div className="flex-1 overflow-auto">
          {vazio ? <ComeceAqui texto={t(modo === 'chat' ? 'jornada.geral.vazio' : 'jornada.agente.vazio')} exemplos={lista} ocupado={ocupado} onPerguntar={(q) => enviar(q)} />
            : modo === 'chat' ? <ChatTurnos mensagens={chat.messages} trabalhando={chat.status === 'streaming'} segundos={segChat} evitar={lista} onSugestao={(q) => enviar(q, 'chat')} />
            : <div className="space-y-6 p-4">{agente.turnos.map((x, i) => <div key={x.id} className="space-y-2"><TurnoAgenteView x={x} />{x.fim && (x.erroRede || x.t.status === 'failed') && !agente.ocupado && <Button size="sm" variant="outline" onClick={() => enviar(x.pergunta, 'agente')}>{t('jornada.erros.tentar')}</Button>}
              {i === agente.turnos.length - 1 && x.fim && x.t.status === 'completed' && !agente.ocupado && x.t.resposta && (
                <SugestoesResposta key={x.id} pergunta={x.pergunta} resposta={x.t.resposta} evitar={[...lista, ...agente.turnos.map((y) => y.pergunta)]} onPerguntar={(q) => enviar(q, 'agente')} />
              )}</div>)}</div>}
        </div>
                {modo === 'chat' && (chat.status === 'error' || chat.error) && !(erroRede && reenviada !== ultimaPerg) && (
                  <Alert variant="destructive" className="mx-3 mb-2"><AlertDescription className="flex flex-wrap items-center gap-2">
                    <span>{erroRede ? t('jornada.erros.redeGenie') : t('jornada.erros.genie')}</span>
                    {ultimaPerg && <Button size="sm" variant="outline" onClick={() => { setReenviada(ultimaPerg); enviar(ultimaPerg, 'chat'); }}>{t('jornada.erros.tentar')}</Button>}
                  </AlertDescription></Alert>)}
        <div className="flex items-end gap-2 border-t p-3">
          <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={1} className="min-h-10 max-h-32 resize-none" disabled={ocupado}
            placeholder={t(modo === 'chat' ? 'jornada.geral.placeholder' : 'jornada.agente.placeholder')}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!ocupado) enviar(texto); } }} />
          {modo === 'agente' && agente.ocupado
            ? <Button variant="outline" className="gap-1.5" onClick={agente.cancelar}><Square className="size-3.5" />{t('jornada.agente.parar')}</Button>
            : <Button onClick={() => enviar(texto)} disabled={ocupado || !texto.trim()}>{t('dados.chat.enviar')}</Button>}
        </div>
        <p className="px-3 pb-2.5 text-xs leading-snug text-muted-foreground">{t('jornada.geral.aviso')}{idioma !== 'pt' ? ` ${t('jornada.painel.dicaIdioma')}` : ''}</p>
      </div>
    </PainelGenie>
  );
}
