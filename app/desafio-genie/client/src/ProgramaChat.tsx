import { useEffect, useRef, useState } from 'react';
import { Alert, AlertDescription, Button, GenieChatMessageList, Textarea, useGenieChat } from '@databricks/appkit-ui/react';
import { post } from './api';
import { useMe } from './lib/me';

interface Props {
  email: string;
  sugestoes: string[];
  onRespondida: (r: { registrouAgora?: boolean }) => void;
}

const TERMINAIS = new Set(['COMPLETED', 'FAILED', 'CANCELLED', 'QUERY_RESULT_EXPIRED']);

/** Campo de pergunta em português (o GenieChatInput do AppKit tem o botão fixo em inglês). */
function EntradaPergunta({ onSend, disabled }: { onSend: (t: string) => void; disabled: boolean }) {
  const [texto, setTexto] = useState('');
  const { me } = useMe();
  const enviar = () => { const t = texto.trim(); if (!t || disabled) return; onSend(t); setTexto(''); };
  return (
    <div className="flex items-end gap-2 border-t p-3">
      <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={1} disabled={disabled}
        placeholder={`Pergunte ao Genie sobre o programa ou a ${me?.operacao.rotulo ?? 'usina fictícia'}…`} className="min-h-10 max-h-32 resize-none"
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } }} />
      <Button onClick={enviar} disabled={disabled || !texto.trim()}>Enviar</Button>
    </div>
  );
}

/** Chat com o Genie do programa. Cada pergunta respondida é registrada para o placar. */
export function ProgramaChat({ email, sugestoes, onRespondida }: Props) {
  const { messages, status, error, sendMessage, reset, conversationId } = useGenieChat({ alias: 'programa', persistInUrl: false });
  // Other parts of the page can ask a question here (the quiz hint button): window event 'missoes:perguntar'.
  useEffect(() => {
    const ouvir = (e: Event) => { const t = (e as CustomEvent<string>).detail; if (typeof t === 'string' && t.trim() && status !== 'streaming') sendMessage(t.trim()); };
    window.addEventListener('missoes:perguntar', ouvir);
    return () => window.removeEventListener('missoes:perguntar', ouvir);
  }, [sendMessage, status]);
  const enviados = useRef(new Set<string>());
  const [falha, setFalha] = useState<null | (() => void)>(null);

  useEffect(() => {
    messages.forEach((m, i) => {
      if (m.role !== 'assistant' || !TERMINAIS.has(m.status) || m.status !== 'COMPLETED' || enviados.current.has(m.id)) return;
      const pergunta = [...messages.slice(0, i)].reverse().find((x) => x.role === 'user')?.content ?? '';
      enviados.current.add(m.id);
      const corpo = { pergunta: pergunta || '(pergunta)', conversationId: conversationId ?? undefined, messageId: m.id };
      void post('/api/pergunta', corpo).then((r) => {
        if (r.ok) { onRespondida(r); return; }
        setFalha(() => () => { void post('/api/pergunta', corpo).then((r2) => { if (r2.ok) { setFalha(null); onRespondida(r2); } }); });
      });
    });
  }, [messages, conversationId, onRespondida]);

  return (
    <div className="flex flex-col border rounded-lg overflow-hidden bg-card h-[min(560px,70vh)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
        <div className="flex items-center gap-2 text-sm">
          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-[var(--brand-soft)]"><img src="/brand/genie.svg" alt="" width={18} height={18} /></span>
          <span className="font-medium">Genie do programa</span>
          <span className="hidden sm:inline text-xs text-muted-foreground truncate max-w-[40vw]" title={email}>· roda com o seu login</span>
        </div>
        {messages.length > 0 && (
          <Button variant="ghost" size="sm" onClick={reset}>Nova conversa</Button>
        )}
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
          Escolha uma sugestão acima ou digite a sua pergunta abaixo. Enter envia; Shift+Enter quebra a linha.
        </div>
      )}
      {status === 'streaming' && <p className="px-3 text-xs text-muted-foreground">O Genie está consultando os dados…</p>}
      {(status === 'error' || error) && (
        <Alert variant="destructive" className="mx-3 mb-2"><AlertDescription>
          {error ?? 'O Genie não conseguiu responder.'} Se houver muita gente perguntando ao mesmo tempo, espere alguns segundos e tente de novo.
        </AlertDescription></Alert>
      )}
      {falha && (
        <Alert variant="destructive" className="mx-3 mb-2"><AlertDescription className="flex flex-wrap items-center gap-2">
          A resposta chegou, mas não conseguimos registrar o ponto da pergunta.
          <Button size="sm" variant="outline" className="h-7" onClick={falha}>Registrar de novo</Button>
        </AlertDescription></Alert>
      )}
      <EntradaPergunta onSend={sendMessage} disabled={status === 'streaming' || status === 'loading-history'} />
      <p className="px-3 pb-2.5 text-[11px] leading-snug text-muted-foreground">
        Resposta gerada por IA a partir de dados sintéticos. Confira a consulta SQL na resposta. O Genie roda com o seu login e as suas permissões.
      </p>
    </div>
  );
}
