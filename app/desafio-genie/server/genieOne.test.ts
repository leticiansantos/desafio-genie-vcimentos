import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rotasDados } from './genieOne';

const real = globalThis.fetch;
type Chamada = { metodo: string; sessao: string | null; id: unknown };
let chamadas: Chamada[] = [];
let servidorMcp: (c: Chamada) => Response = () => new Response('{}');
let falharBanco = false;
let porta = 0; let fechar = () => {};

const json = (corpo: unknown, extra: Record<string, string> = {}, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json', ...extra } });

beforeAll(() => {
  vi.stubEnv('DATABRICKS_HOST', 'https://ws.example');
  globalThis.fetch = ((u: string | URL | Request, i?: RequestInit) => {
    const url = typeof u === 'string' ? u : u instanceof URL ? u.href : u.url;
    if (!url.startsWith('https://ws.example')) return real(u, i);
    const corpo = JSON.parse(typeof i?.body === 'string' ? i.body : '{}') as { method: string; id?: unknown };
    const h = new Headers(i?.headers);
    const c = { metodo: corpo.method, sessao: h.get('mcp-session-id'), id: corpo.id };
    chamadas.push(c);
    return Promise.resolve(servidorMcp(c));
  }) as typeof fetch;
  const app = express(); app.use(express.json());
  const q = () => (falharBanco ? Promise.reject(new Error('connection terminated')) : Promise.resolve({ rows: [] as Record<string, unknown>[] }));
  rotasDados(app, { q, S: 's', userOf: () => 'ana@x.com', idiomaDe: () => 'pt', isEmbaixador: () => false });
  const srv = app.listen(0); porta = (srv.address() as AddressInfo).port; fechar = () => srv.close();
});
afterAll(() => { fechar(); globalThis.fetch = real; vi.unstubAllEnvs(); });

const api = (p: string, init?: RequestInit) => real(`http://127.0.0.1:${porta}${p}`, { headers: { 'Content-Type': 'application/json', 'x-forwarded-access-token': 'tok' }, ...init });
const ok = { jsonrpc: '2.0', id: 1, result: { structuredContent: { conversation_id: 'c1', response_id: 'r1', status: 'in_progress' } } };

describe('Genie One MCP session', () => {
  it('starts a new session when the server answers 404 for the one kept (expired)', async () => {
    let atual = 's1';
    servidorMcp = (c) => {
      if (c.metodo === 'initialize') return json({ jsonrpc: '2.0', id: c.id, result: {} }, { 'mcp-session-id': atual });
      if (c.metodo.startsWith('notifications/')) return new Response(null, { status: 202 });
      if (!c.sessao) return json({ jsonrpc: '2.0', id: c.id, error: { code: -32000, message: 'Session required: initialize first' } });
      if (c.sessao !== atual) return new Response('session not found', { status: 404 });
      return json(ok);
    };
    const r1 = await api('/api/dados/perguntar', { method: 'POST', body: JSON.stringify({ pergunta: 'Quanto vendemos?' }) });
    expect(r1.status).toBe(200);
    atual = 's2'; chamadas = []; // the server forgot s1
    const r2 = await api('/api/dados/perguntar', { method: 'POST', body: JSON.stringify({ pergunta: 'Quanto vendemos?' }) });
    expect(r2.status).toBe(200);
    expect(chamadas.map((c) => `${c.metodo}:${c.sessao ?? '-'}`)).toEqual(['tools/call:s1', 'initialize:-', 'notifications/initialized:s2', 'tools/call:s2']);
    // A JSON-RPC notification has no id.
    expect(chamadas.find((c) => c.metodo === 'notifications/initialized')?.id).toBeUndefined();
  });
});

describe('Genie One answer', () => {
  it('still returns a completed answer when saving the history fails', async () => {
    servidorMcp = () => json({ jsonrpc: '2.0', id: 1, result: { structuredContent: { status: 'completed', final_answer: 'Vendemos 10 mil toneladas.' } } });
    falharBanco = true;
    const r = await api('/api/dados/resposta/c1/r1?pergunta=Quanto%20vendemos%3F');
    falharBanco = false;
    expect(r.status).toBe(200);
    const b = (await r.json()) as { status: string; resposta: string };
    expect(b.status).toBe('completed');
    expect(b.resposta).toContain('10 mil toneladas');
  });
});
