import type { Application, Request, Response } from 'express';
import { z } from 'zod';
import { lerSse, reduzirAgente, tabelasDoTurno, turnoVazio } from '../shared/agente';
import { ErroDados, host, tokenDe } from './genieOne';

/**
 * Agent mode of the general Genie Agent ("VC em números"): the app relays the SSE stream of
 * POST /api/2.0/genie/agents/{id}/responses with the person's own token (OBO, scope genie), so every question is the person's
 * (counts for the SPIF). When the answer completes, it is stored as step 2 of phase 1 (response_id "geral-<id>").
 */
export const AGENTE_ID = process.env.GENIE_GERAL_SPACE_ID ?? '';
const Pergunta = z.object({ pergunta: z.string().trim().min(3).max(2000), conversationId: z.string().regex(/^[\w-]{1,80}$/).optional() });
const Cancelar = z.object({ conversationId: z.string().regex(/^[\w-]{1,80}$/), responseId: z.string().regex(/^[\w-]{1,80}$/) });

interface Ctx { q: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>; S: string; userOf: (req: Request) => string }

export function rotasAgente(app: Application, { q, S, userOf }: Ctx): void {
  if (!AGENTE_ID) return;
  const url = (p: string) => `${host()}/api/2.0/genie/agents/${AGENTE_ID}${p}`;

  app.post('/api/agente/perguntar', async (req: Request, res: Response) => {
    const b = Pergunta.safeParse(req.body);
    if (!b.success) { res.status(400).json({ error: 'Escreva uma pergunta.' }); return; }
    let tok: string;
    try { tok = tokenDe(req); } catch (e) { res.status((e as ErroDados).status ?? 401).json({ error: (e as Error).message }); return; }
    const corpo = { input: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: b.data.pergunta }] }], enable_viz: true,
      ...(b.data.conversationId ? { conversation_id: b.data.conversationId } : {}) };
    // If the person closes the tab, the answer is still read to the end (up to 6 min) and saved, so the step still counts;
    // it is only no longer relayed. Cancelling is explicit (/api/agente/cancelar).
    const fim = { signal: AbortSignal.timeout(6 * 60_000) };
    let fechado = false;
    res.on('close', () => { fechado = true; });
    let up: globalThis.Response;
    try {
      up = await fetch(url('/responses'), { method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify(corpo), signal: fim.signal });
    } catch (e) { console.error('[agente]', (e as Error).message); if (!res.headersSent) res.status(502).json({ error: 'Não foi possível falar com o agente agora. Tente de novo em instantes.' }); return; }
    if (!up.ok || !up.body) {
      const txt = await up.text().catch(() => '');
      const msg = up.status === 403 ? 'Você ainda não tem acesso a este agente. Peça aos embaixadores.' : up.status === 404 ? 'O modo agente não está disponível neste workspace.' : `O agente respondeu ${up.status}.`;
      console.error('[agente]', up.status, txt.slice(0, 300));
      res.status(up.status === 403 || up.status === 404 ? up.status : 502).json({ error: msg }); return;
    }
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    let turno = turnoVazio(); let resto = '';
    const dec = new TextDecoder();
    try {
      for await (const pedaco of up.body as unknown as AsyncIterable<Uint8Array>) {
        const txt = dec.decode(pedaco, { stream: true });
        if (!fechado) res.write(txt);
        const l = lerSse(resto + txt); resto = l.resto;
        for (const e of l.eventos) turno = reduzirAgente(turno, e);
      }
    } catch (e) { if (!fim.signal.aborted) console.error('[agente] stream', (e as Error).message); }
    if (!fechado) res.end();
    if (turno.status === 'completed' && turno.responseId) {
      await q(`INSERT INTO ${S}.dados_resposta (response_id, email, conversation_id, pergunta, tabelas, fontes, caso_id, resposta, modo) VALUES ($1, $2, $3, $4, $5, '[]', 'empresa_geral', $6, 'agente')
        ON CONFLICT (response_id) DO NOTHING`, [`geral-${turno.responseId}`, userOf(req), turno.conversationId ?? '', b.data.pergunta, tabelasDoTurno(turno), turno.resposta.slice(0, 20000)])
        .catch((e: Error) => console.error('[agente] gravar', e.message));
    }
  });

  app.post('/api/agente/cancelar', async (req: Request, res: Response) => {
    const b = Cancelar.safeParse(req.body);
    if (!b.success) { res.status(400).json({ error: 'Pedido inválido' }); return; }
    try {
      const r = await fetch(url(`/conversations/${b.data.conversationId}/responses/${b.data.responseId}/cancel`), { method: 'POST', headers: { Authorization: `Bearer ${tokenDe(req)}` } });
      res.status(r.ok ? 200 : 502).json({ ok: r.ok });
    } catch (e) { console.error('[agente] cancelar:', (e as Error).message); res.status(500).json({ error: 'Não foi possível cancelar agora. Tente de novo.' }); }
  });
}
