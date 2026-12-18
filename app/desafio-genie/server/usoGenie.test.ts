import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  process.env.DATABRICKS_WAREHOUSE_ID = 'wh';
  process.env.UC_SCHEMA_SISTEMA = 'cat.sys';
  delete process.env.UC_SCHEMA;
  return { request: vi.fn() };
});
vi.mock('@databricks/sdk-experimental', () => ({
  WorkspaceClient: class { apiClient = { request: h.request }; },
}));

import { custoMedioMes, filtroCsv, limparTabelaSys, perguntasGenieOne, sysAudit } from './usoGenie';

const ok = { status: { state: 'SUCCEEDED' }, result: { data_array: [] } };
const falha = { status: { state: 'FAILED', error: { message: 'boom' } } };
type Call = { method?: string; payload?: { statement?: string } };
const calls = () => h.request.mock.calls.map((c) => c[0] as Call);
const nProbes = () => calls().filter((c) => String(c.payload?.statement).includes('LIMIT 0')).length;

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-08T12:00:00Z')); h.request.mockReset(); limparTabelaSys(); });
afterEach(() => vi.useRealTimers());

describe('tabelaSys fallback (B5)', () => {
  it('re-probes the filtered view 60 s after a failed probe, not before', async () => {
    h.request.mockResolvedValue(falha);
    expect(await sysAudit()).toBe('system.access.audit');
    expect(nProbes()).toBe(1);
    h.request.mockResolvedValue(ok);
    vi.setSystemTime(Date.now() + 59_000);
    expect(await sysAudit()).toBe('system.access.audit');
    expect(nProbes()).toBe(1);
    vi.setSystemTime(Date.now() + 2_000);
    expect(await sysAudit()).toBe('cat.sys.sys_genie_audit');
    expect(nProbes()).toBe(2);
    vi.setSystemTime(Date.now() + 10 * 3600_000);
    expect(await sysAudit()).toBe('cat.sys.sys_genie_audit');
    expect(nProbes()).toBe(2);
  });
});

describe('custoMedioMes (B13)', () => {
  const nQueries = () => calls().filter((c) => c.method === 'POST').length;
  it('does not query future or pre-program months', async () => {
    h.request.mockResolvedValue(ok);
    expect(await custoMedioMes('2027-01')).toBeNull();
    expect(await custoMedioMes('2026-08')).toBeNull();
    expect(h.request).not.toHaveBeenCalled();
  });
  it('retries a failure after 60 s but caches it before', async () => {
    h.request.mockResolvedValue(falha);
    expect(await custoMedioMes('2026-11')).toBeNull();
    const n = nQueries();
    expect(n).toBeGreaterThan(0);
    await custoMedioMes('2026-11');
    expect(nQueries()).toBe(n);
    vi.setSystemTime(Date.now() + 61_000);
    await custoMedioMes('2026-11');
    expect(nQueries()).toBeGreaterThan(n);
  });
});

describe('filtroCsv (B15c)', () => {
  it('accepts only the closed list', () => {
    expect(filtroCsv('convidar')).toBe('convidar');
    expect(filtroCsv('x"\r\nSet-Cookie: a')).toBe('todos');
    expect(filtroCsv(undefined)).toBe('todos');
    expect(filtroCsv(['ativos'])).toBe('todos');
  });
});

describe('perguntasGenieOne (Genie One questions per person, outside the app too)', () => {
  it('sums per person and month and keeps only the asked months', async () => {
    h.request.mockResolvedValue({ status: { state: 'SUCCEEDED' }, result: { data_array: [
      ['ana@x.com', '2026-12', '3'], ['ana@x.com', '2026-12', '2'], ['bia@x.com', '2027-01', '1'], ['caio@x.com', '2026-11', '9'],
    ] } });
    const mapa = await perguntasGenieOne(['2026-12', '2027-01']);
    expect(mapa?.get('ana@x.com')).toEqual({ '2026-12': 5 });
    expect(mapa?.get('bia@x.com')).toEqual({ '2027-01': 1 });
    expect(mapa?.has('caio@x.com')).toBe(false);
    const q = calls().find((c) => String(c.payload?.statement).includes('createGenieChatResponse'));
    expect(q).toBeDefined();
  });
  it('returns null (not cached) when the audit query fails, so the caller falls back to the app', async () => {
    h.request.mockResolvedValue(falha);
    expect(await perguntasGenieOne(['2025-03'])).toBeNull();
    const n = calls().length;
    expect(await perguntasGenieOne(['2025-03'])).toBeNull();
    expect(calls().length).toBeGreaterThan(n);
  });
  it('rejects malformed months without querying', async () => {
    h.request.mockResolvedValue(ok);
    expect(await perguntasGenieOne(['dez/26'])).toBeNull();
    expect(h.request).not.toHaveBeenCalled();
  });
});
