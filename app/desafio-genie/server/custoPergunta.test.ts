import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ authenticate: vi.fn(() => Promise.resolve(undefined)) }));
vi.mock('@databricks/sdk-experimental', () => ({
  WorkspaceClient: class { config = { authenticate: h.authenticate, getHost: () => Promise.resolve(new URL('https://h.example')) }; },
}));
vi.mock('./usoGenie', () => ({ sqlSp: vi.fn(() => Promise.resolve([['0.5']])) }));

import { medirConsultas } from './custoPergunta';

const resp = (status: number, body: unknown) => ({ ok: status < 400, status, text: () => Promise.resolve('err'), json: () => Promise.resolve(body) }) as unknown as Response;
const hist = { res: [{ status: 'FINISHED', warehouse_id: 'w1', metrics: { total_time_ms: 1000 } }] };
const wh = { cluster_size: 'Small' };
const fetchMock = vi.fn();

beforeEach(() => { vi.useFakeTimers(); fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('medirConsultas (B15d)', () => {
  it('retries after a 503 instead of aborting', async () => {
    fetchMock.mockResolvedValueOnce(resp(503, null)).mockResolvedValueOnce(resp(200, hist)).mockResolvedValue(resp(200, wh));
    const p = medirConsultas(['a']);
    await vi.advanceTimersByTimeAsync(2000);
    const m = await p;
    expect(m?.tempoMs).toBe(1000);
    expect(m?.warehouse).toBe('w1');
  });
  it('measures with a duplicated statement id', async () => {
    fetchMock.mockResolvedValueOnce(resp(200, hist)).mockResolvedValue(resp(200, wh));
    const m = await medirConsultas(['a', 'a']);
    expect(m?.tempoMs).toBe(1000);
    expect(String(fetchMock.mock.calls[0][0])).toContain('max_results=1');
  });
  it('returns null when every attempt fails and rethrows auth errors', async () => {
    fetchMock.mockResolvedValue(resp(503, null));
    const p = medirConsultas(['a']);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(await p).toBeNull();
    fetchMock.mockReset().mockResolvedValue(resp(403, null));
    await expect(medirConsultas(['a'])).rejects.toThrow(/^403 /);
  });
});
