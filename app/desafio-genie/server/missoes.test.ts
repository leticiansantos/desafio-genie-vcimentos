import express, { type Application } from 'express';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('./custoPergunta', () => ({ medirConsultas: vi.fn(() => Promise.resolve(null)) }));

const resp = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
const real = globalThis.fetch;
let genie: () => Response = () => resp(404, {});
const consultas: { sql: string; params: unknown[] }[] = [];
let porta = 0; let fechar = () => {};

beforeAll(async () => {
  vi.stubEnv('DATABRICKS_GENIE_SPACE_ID', 'sp-prog');
  vi.stubEnv('DATABRICKS_HOST', 'https://ws.example');
  globalThis.fetch = ((u: string | URL | Request, i?: RequestInit) => {
    const url = typeof u === 'string' ? u : u instanceof URL ? u.href : u.url;
    return url.startsWith('https://ws.example') ? Promise.resolve(genie()) : real(u, i);
  }) as typeof fetch;
  const { setupMissoes } = await import('./missoes');
  const app = express(); app.use(express.json());
  const kit = {
    lakebase: {
      query: (sql: string, params: unknown[] = []) => {
        consultas.push({ sql, params });
        if (/SELECT registrado_em FROM \w+\.participante/.test(sql)) return Promise.resolve({ rows: [{ registrado_em: new Date() }] });
        if (/INSERT INTO \w+\.evento .*RETURNING id/s.test(sql)) return Promise.resolve({ rows: [{ id: 1 }] });
        if (/SELECT \* FROM \w+\.missao_status WHERE/.test(sql)) return Promise.resolve({ rows: [{ pergunta_ok: false, quiz_ok: false, concluida_em: null }] });
        return Promise.resolve({ rows: [] });
      },
    },
    server: { extend: (fn: (a: Application) => void) => fn(app) },
  };
  await setupMissoes(kit);
  const srv = app.listen(0); porta = (srv.address() as AddressInfo).port; fechar = () => srv.close();
});
afterAll(() => { fechar(); globalThis.fetch = real; vi.unstubAllEnvs(); });

const perguntar = (corpo: unknown) => real(`http://127.0.0.1:${porta}/api/pergunta`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-email': 'ana@x.com', 'x-forwarded-access-token': 'tok' }, body: JSON.stringify(corpo),
});
const eventos = () => consultas.filter((c) => /INSERT INTO \w+\.evento .*'pergunta'/s.test(c.sql));
const custos = () => consultas.filter((c) => /INSERT INTO \w+\.pergunta_custo/.test(c.sql));

describe('POST /api/pergunta', () => {
  it('does not credit a message the program Genie does not know', async () => {
    genie = () => resp(404, { error_code: 'NOT_FOUND' });
    const r = await perguntar({ pergunta: 'forjada', conversationId: 'c1', messageId: 'inventado', statementIds: ['01ef-aaaa-bbbb'] });
    expect(r.status).toBe(404);
    expect(eventos()).toHaveLength(0);
  });
  it('refuses a body without the conversation', async () => {
    const r = await perguntar({ pergunta: 'x', messageId: 'm1' });
    expect(r.status).toBe(400);
  });
  it('credits a completed message with the Genie question and its own statement ids', async () => {
    genie = () => resp(200, { id: 'm1', conversation_id: 'c1', status: 'COMPLETED', content: 'Qual linha produziu mais?',
      attachments: [{ query: { statement_id: '01ef-1111-2222' } }, { query: { statement_id: '01ef-1111-2222' } }] });
    const r = await perguntar({ pergunta: 'texto forjado', conversationId: 'c1', messageId: 'm1', statementIds: ['01ef-dead-beef'] });
    expect(r.status).toBe(200);
    expect(eventos()).toHaveLength(1);
    expect(eventos()[0].params[2]).toBe('Qual linha produziu mais?');
    await vi.waitFor(() => expect(custos()).toHaveLength(1));
    expect(custos()[0].params[2]).toEqual(['01ef-1111-2222']);
  });
});
