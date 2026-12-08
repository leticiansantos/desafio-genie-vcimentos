import type { Application } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.useRealTimers(); });

describe('setupMissoes', () => {
  it('tries the database again in the background instead of staying at 503 until a restart', async () => {
    vi.useFakeTimers();
    const { bancoPronto, setupMissoes } = await import('./missoes');
    let falhas = 2; // the first two starts fail (Lakebase waking up)
    const kit = {
      lakebase: {
        query: (sql: string) => {
          if (/^CREATE SCHEMA/.test(sql) && falhas > 0) { falhas -= 1; return Promise.reject(new Error('connection refused')); }
          return Promise.resolve({ rows: [] as Record<string, unknown>[] });
        },
      },
      server: { extend: (_fn: (a: Application) => void) => {} },
    };
    await setupMissoes(kit);
    expect(bancoPronto()).toBe(false);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(bancoPronto()).toBe(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(bancoPronto()).toBe(true);
  });
});
