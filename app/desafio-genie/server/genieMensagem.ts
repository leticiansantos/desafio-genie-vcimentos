import type { Request } from 'express';
import { host, tokenDe } from './genieOne';

/**
 * Checks, with the person's own token, that a Genie message exists, is theirs and is complete, before any step or point is
 * credited. The Conversation API answers "not found" for an id made up or of someone else, so ids sent by the browser are
 * never trusted. The question, the answer and the statement ids come from the API, not from the request body.
 */
export interface MensagemGenie { pergunta: string; resposta: string; statementIds: string[] }

export class ErroMensagem extends Error {
  constructor(public status: 404 | 409 | 503, msg: string) { super(msg); }
}

interface Anexo { text?: { content?: string }; query?: { statement_id?: string } }
interface Mensagem { id?: string; message_id?: string; conversation_id?: string; status?: string; content?: string; attachments?: Anexo[] }

const ID = /^[\w-]{1,100}$/;
const FORA = 'Não consegui confirmar a pergunta no Genie agora. Tente de novo em instantes.';

export async function validarMensagem(token: string, space: string, conversa: string, mensagem: string, f: typeof fetch = fetch): Promise<MensagemGenie> {
  if (!token || !space) throw new ErroMensagem(503, FORA);
  if (!ID.test(space) || !ID.test(conversa) || !ID.test(mensagem)) throw new ErroMensagem(404, 'Pergunta não encontrada no Genie.');
  let r: Response;
  try {
    r = await f(`${host()}/api/2.0/genie/spaces/${space}/conversations/${conversa}/messages/${mensagem}`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) });
  } catch (e) { console.warn('[genie] validar mensagem:', (e as Error).message); throw new ErroMensagem(503, FORA); }
  if (r.status === 404 || r.status === 400) throw new ErroMensagem(404, 'Pergunta não encontrada no Genie.');
  if (!r.ok) {
    console.warn('[genie] validar mensagem:', r.status, (await r.text().catch(() => '')).slice(0, 200));
    throw new ErroMensagem(503, FORA);
  }
  const m = (await r.json().catch(() => ({}))) as Mensagem;
  // A different conversation or message in the answer means the ids do not match: never credit it.
  if ((m.conversation_id && m.conversation_id !== conversa) || ((m.message_id ?? m.id) && (m.message_id ?? m.id) !== mensagem)) {
    throw new ErroMensagem(404, 'Pergunta não encontrada no Genie.');
  }
  if (m.status !== 'COMPLETED') throw new ErroMensagem(409, 'A resposta do Genie ainda não terminou.');
  const anexos = Array.isArray(m.attachments) ? m.attachments : [];
  return {
    pergunta: typeof m.content === 'string' ? m.content : '',
    resposta: anexos.map((a) => a.text?.content ?? '').filter(Boolean).join('\n'),
    statementIds: [...new Set(anexos.map((a) => a.query?.statement_id ?? '').filter((s) => /^[0-9a-f-]{8,64}$/i.test(s)))],
  };
}

/** The person's token, or '' when the Apps proxy did not forward one (the check then answers 503, never credits). */
export const tokenOuVazio = (req: Request): string => { try { return tokenDe(req); } catch { return ''; } };
