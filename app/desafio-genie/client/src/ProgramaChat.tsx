import { useEffect, useRef, useState } from 'react';
import { Alert, AlertDescription, Button, GenieChatMessageList, Textarea, useGenieChat } from '@databricks/appkit-ui/react';
import { post } from './api';
import { useMe } from './lib/me';
import { CustoPergunta } from './components/CustoPergunta';
import { BoasPraticas, DicasPergunta } from './components/BoasPerguntas';
import { useIdioma } from './i18n';

interface Props {
  email: string;
  sugestoes: string[];
  onRespondida: (r: { registrouAgora?: boolean }) => void;
}

const TERMINAIS = new Set(['COMPLETED', 'FAILED', 'CANCELLED', 'QUERY_RESULT_EXPIRED']);

/** Campo de pergunta do programa (o GenieChatInput do AppKit tem o botão fixo em inglês). */
function EntradaPergunta({ texto, setTexto, onSend, disabled }: { texto: string; setTexto: (t: string) => void; onSend: (t: string) => void; disabled: boolean }) {
  const { t } = useIdioma();
  const { me } = useMe();
  const enviar = () => { const v = texto.trim(); if (!v || disabled) return; onSend(v); setTexto(''); };
  return (
    <div className="border-t">
    <DicasPergunta texto={texto} />
    <div className="flex items-end gap-2 p-3">
      <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={1} disabled={disabled}
        placeholder={t('chat.placeholder', { rotulo: me?.operacao.rotulo ?? t('chat.usinaFicticia') })} className="min-h-10 max-h-32 resize-none"
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } }} />
      <Button onClick={enviar} disabled={disabled || !texto.trim()}>{t('chat.enviar')}</Button>
    </div>
    </div>
  );
}

/** Chat com o Genie do programa. Cada pergunta respondida é registrada para o placar. */
export function ProgramaChat({ email, sugestoes, onRespondida }: Props) {
  const { t } = useIdioma();
  const { messages, status, error, sendMessage, reset, conversationId } = useGenieChat({ alias: 'programa', persistInUrl: false });
  // Other parts of the page can ask a question here (the quiz hint button): window event 'missoes:perguntar'.
  useEffect(() => {
    const ouvir = (e: Event) => { const v = (e as CustomEvent<string>).detail; if (typeof v === 'string' && v.trim() && status !== 'streaming') sendMessage(v.trim()); };
    window.addEventListener('missoes:perguntar', ouvir);
    return () => window.removeEventListener('missoes:perguntar', ouvir);
  }, [sendMessage, status]);
  const enviados = useRef(new Set<string>());
  const [falha, setFalha] = useState<null | (() => void)>(null);
  // Cost strip for the latest answer registered on the server (it measures the cost right after).
  const [ultimaRespondida, setUltimaRespondida] = useState<{ id: string; pergunta: string } | null>(null);
  const [texto, setTexto] = useState('');

  useEffect(() => {
    messages.forEach((m, i) => {
      if (m.role !== 'assistant' || !TERMINAIS.has(m.status) || m.status !== 'COMPLETED' || enviados.current.has(m.id)) return;
      const pergunta = [...messages.slice(0, i)].reverse().find((x) => x.role === 'user')?.content ?? '';
      enviados.current.add(m.id);
      const statementIds = (m.attachments ?? []).map((a) => a.query?.statementId).filter((x): x is string => Boolean(x));
      const corpo = { pergunta: pergunta || '(pergunta)', conversationId: conversationId ?? undefined, messageId: m.id, statementIds };
      void post('/api/pergunta', corpo).then((r) => {
        if (r.ok) { setUltimaRespondida({ id: m.id, pergunta }); onRespondida(r); return; }
        setFalha(() => () => { void post('/api/pergunta', corpo).then((r2) => { if (r2.ok) { setFalha(null); onRespondida(r2); } }); });
      });
    });
  }, [messages, conversationId, onRespondida]);

  return (
    <div className="flex flex-col border rounded-lg overflow-hidden bg-card h-[min(560px,70vh)]">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-[var(--brand-soft)]"><img src="/brand/genie.svg" alt="" width={18} height={18} /></span>
          <span className="font-medium whitespace-nowrap" title={t('chat.rodaLogin', { email })}>{t('chat.genieDoPrograma')}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <BoasPraticas onUsar={(v) => { if (status !== 'streaming') sendMessage(v); }} />
          {messages.length > 0 && (
            <Button variant="ghost" size="sm" onClick={reset}>{t('chat.novaConversa')}</Button>
          )}
        </div>
      </div>
      {messages.length === 0 && (
        <div className="px-3 pt-3 flex flex-wrap gap-2">
          {sugestoes.map((s) => (
            <Button key={s} variant="outline" size="sm" className="h-auto whitespace-normal text-left py-1.5" onClick={() => sendMessage(s)} disabled={status === 'streaming'}>{s}</Button>
          ))}
        </div>
      )}
      {messages.length > 0 ? (
        <GenieChatMessageList messages={messages} status={status} className="flex-1" />
      ) : (
        <div className="flex-1 flex items-center justify-center px-6 text-center text-sm text-muted-foreground">
          {t('chat.vazio')}
        </div>
      )}
      {ultimaRespondida && messages.length > 0 && status !== 'streaming' && <CustoPergunta messageId={ultimaRespondida.id} pergunta={ultimaRespondida.pergunta} onMelhorar={setTexto} />}
      {status === 'streaming' && <p className="px-3 text-xs text-muted-foreground">{t('chat.consultando')}</p>}
      {(status === 'error' || error) && (
        <Alert variant="destructive" className="mx-3 mb-2"><AlertDescription>
          {error ?? t('chat.erroGenie')} {t('chat.erroMuitos')}
        </AlertDescription></Alert>
      )}
      {falha && (
        <Alert variant="destructive" className="mx-3 mb-2"><AlertDescription className="flex flex-wrap items-center gap-2">
          {t('chat.falhaRegistro')}
          <Button size="sm" variant="outline" className="h-7" onClick={falha}>{t('chat.registrarDeNovo')}</Button>
        </AlertDescription></Alert>
      )}
      <EntradaPergunta texto={texto} setTexto={setTexto} onSend={sendMessage} disabled={status === 'streaming' || status === 'loading-history'} />
      <p className="px-3 pb-2.5 text-[11px] leading-snug text-muted-foreground">
        {t('chat.aviso')}
      </p>
    </div>
  );
}
