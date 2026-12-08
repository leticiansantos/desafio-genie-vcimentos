import express, { type Request as ExReq, type Response as ExRes } from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErroMensagem, validarMensagem } from './genieMensagem';
import { rotasJornada } from './jornada';

const ff = (fn: () => Response) => (() => Promise.resolve(fn())) as unknown as typeof fetch;
const resp = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
const completa = {
  id: 'm1', conversation_id: 'c1', status: 'COMPLETED', content: 'Quanto vendemos em 2025?',
  attachments: [{ text: { content: 'Vendemos 10 t.' } }, { query: { statement_id: '01ef-aaaa-bbbb' } }, { query: { statement_id: '01ef-aaaa-bbbb' } }],
};

describe('validarMensagem', () => {
  it('returns the question, answer and unique statement ids from the Genie', async () => {
    const f = vi.fn(() => Promise.resolve(resp(200, completa)));
    const m = await validarMensagem('tok', 'sp1', 'c1', 'm1', f as unknown as typeof fetch);
    expect(m).toEqual({ pergunta: 'Quanto vendemos em 2025?', resposta: 'Vendemos 10 t.', statementIds: ['01ef-aaaa-bbbb'] });
    expect(String((f.mock.calls[0] as unknown[])[0])).toContain('/api/2.0/genie/spaces/sp1/conversations/c1/messages/m1');
  });
  it('maps not found, not completed, no token and Genie down to 404, 409 and 503', async () => {
    const st = (p: Promise<unknown>) => p.then(() => 200, (e: unknown) => (e instanceof ErroMensagem ? e.status : 500));
    expect(await st(validarMensagem('tok', 'sp1', 'c1', 'm1', ff(() => resp(404, {}))))).toBe(404);
    expect(await st(validarMensagem('tok', 'sp1', 'c1', 'm1', ff(() => resp(200, { ...completa, status: 'EXECUTING_QUERY' }))))).toBe(409);
    expect(await st(validarMensagem('', 'sp1', 'c1', 'm1', ff(() => resp(200, completa))))).toBe(503);
    expect(await st(validarMensagem('tok', 'sp1', 'c1', 'm1', ff(() => resp(403, {}))))).toBe(503);
    expect(await st(validarMensagem('tok', 'sp1', 'c1', 'm1', (() => Promise.reject(new Error('ECONNRESET'))) as unknown as typeof fetch))).toBe(503);
    // The Genie answered about another message: never credit it.
    expect(await st(validarMensagem('tok', 'sp1', 'c1', 'm1', ff(() => resp(200, { ...completa, id: 'm2' }))))).toBe(404);
  });
});

describe('POST /api/jornada/pergunta-geral', () => {
  const real = globalThis.fetch;
  afterEach(() => { globalThis.fetch = real; vi.unstubAllEnvs(); });

  async function chamar(genie: () => Response, corpo: unknown) {
    vi.stubEnv('GENIE_GERAL_SPACE_ID', 'sp1');
    vi.stubEnv('DATABRICKS_HOST', 'https://ws.example');
    const q = vi.fn(() => Promise.resolve({ rows: [] as Record<string, unknown>[] }));
    const app = express(); app.use(express.json());
    const wrap = (fn: (req: ExReq, res: ExRes) => Promise<void>) => async (req: ExReq, res: ExRes) => { try { await fn(req, res); } catch { res.status(500).json({ error: 'Erro interno' }); } };
    rotasJornada(app, { q, S: 's', userOf: () => 'ana@x.com', hoje: () => '2026-12-10', isEmbaixador: () => false, wrap });
    const srv = app.listen(0); const porta = (srv.address() as AddressInfo).port;
    // The route calls the Genie through the global fetch; the test talks to the app with the real one.
    globalThis.fetch = ((u: string | URL | globalThis.Request, i?: RequestInit) => {
      const url = typeof u === 'string' ? u : u instanceof URL ? u.href : u.url;
      return url.startsWith('https://ws.example') ? Promise.resolve(genie()) : real(u, i);
    }) as typeof fetch;
    try {
      const r = await real(`http://127.0.0.1:${porta}/api/jornada/pergunta-geral`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-access-token': 'tok' }, body: JSON.stringify(corpo) });
      const insert = q.mock.calls.find((c) => String((c as unknown[])[0]).includes('INSERT INTO s.dados_resposta')) as unknown[] | undefined;
      return { status: r.status, insert };
    } finally { srv.close(); }
  }

  it('does not credit a made-up message id (the Genie says not found)', async () => {
    const r = await chamar(() => resp(404, { error_code: 'NOT_FOUND' }), { messageId: 'inventado', conversationId: 'c1', pergunta: 'oi', resposta: 'x' });
    expect(r.status).toBe(404);
    expect(r.insert).toBeUndefined();
  });
  it('credits a completed message and stores the Genie text, not the body', async () => {
    const r = await chamar(() => resp(200, completa), { messageId: 'm1', conversationId: 'c1', pergunta: 'texto forjado', resposta: 'forjado' });
    expect(r.status).toBe(200);
    expect(r.insert?.[1]).toEqual(['geral-m1', 'ana@x.com', 'c1', 'Quanto vendemos em 2025?', 'Vendemos 10 t.']);
  });
  it('answers 409 while the answer is not complete', async () => {
    const r = await chamar(() => resp(200, { ...completa, status: 'EXECUTING_QUERY' }), { messageId: 'm1', conversationId: 'c1' });
    expect(r.status).toBe(409);
    expect(r.insert).toBeUndefined();
  });
});
