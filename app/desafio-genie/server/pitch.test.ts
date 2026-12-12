import express, { type Request, type Response } from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ordemValida, rotasPitch, statusSemTexto, wavValido } from './pitch';

describe('statusSemTexto', () => {
  it('keeps silence final but makes a short transcript with a failed chunk retryable', () => {
    expect(statusSemTexto(3, false)).toBe('sem_fala');
    expect(statusSemTexto(3, true)).toBe('erro');
    expect(statusSemTexto(15, true)).toBeNull();
    expect(statusSemTexto(40, false)).toBeNull();
  });
});

function wav(byteRate: number, dados: number): Buffer {
  const b = Buffer.alloc(44 + dados);
  b.write('RIFF', 0); b.write('WAVE', 8); b.writeUInt32LE(byteRate, 28);
  return b;
}

describe('wavValido', () => {
  it('trusts only the 16 kHz mono 16-bit byte rate and derives the seconds from the size', () => {
    expect(wavValido(wav(32000, 64000))).toBe(2);
    expect(wavValido(wav(1, 64000))).toBeNull(); // forged tiny rate would inflate the duration
    expect(wavValido(wav(48000, 64000))).toBeNull();
    expect(wavValido(wav(32000, 10_000_000))).toBe(90);
    expect(wavValido(Buffer.alloc(2000))).toBeNull();
  });
});

describe('ordemValida', () => {
  it('accepts every chunk of a DURACAO_MAX pitch and nothing beyond', () => {
    for (let o = 0; o <= 5; o++) expect(ordemValida(o)).toBe(true);
    expect(ordemValida(6)).toBe(false);
    expect(ordemValida(-1)).toBe(false);
    expect(ordemValida(1.5)).toBe(false);
    expect(ordemValida(NaN)).toBe(false);
  });
});

describe('POST /api/pitch in the "Seus dados" journey', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  // Route against a fake database: the person is signed up, the phase 2 opens on 05/01 and today is 10/12.
  async function treinar(email: string, modo: string) {
    vi.stubEnv('JORNADA', 'dados');
    const app = express(); app.use(express.json());
    const wrap = (fn: (req: Request, res: Response) => Promise<void>) => async (req: Request, res: Response) => { try { await fn(req, res); } catch { res.status(500).json({ error: 'Erro interno' }); } };
    const kit = { lakebase: { query: vi.fn(() => Promise.resolve({ rows: [{ n: 0, 1: 1 }] as Record<string, unknown>[] })) } };
    rotasPitch(app, {
      kit, S: 's', userOf: () => email, hoje: () => '2026-12-10', hojeVer: () => '2026-12-10',
      janela: () => ({ abre: '2027-01-05', fecha: '2027-01-27' }), isEmbaixador: (e: string) => e === 'embaixadora@x.com',
      guard: () => true, wrap, aoConcluir: () => Promise.resolve(), exemplo: () => '', ranking: () => Promise.resolve([]),
    } as unknown as Parameters<typeof rotasPitch>[1]);
    const srv = app.listen(0); const porta = (srv.address() as AddressInfo).port;
    try {
      const r = await fetch(`http://127.0.0.1:${porta}/api/pitch`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modo }) });
      return { status: r.status, corpo: (await r.json()) as { error?: string } };
    } finally { srv.close(); }
  }

  it('refuses practice to participants before the phase 2 opens, with the date', async () => {
    const r = await treinar('ana@x.com', 'treino');
    expect(r.status).toBe(400);
    expect(r.corpo.error).toBe('O Genie Pitch abre em 05/01');
  });

  it('lets an ambassador practise before the phase 2 opens (gets past the date check)', async () => {
    const r = await treinar('embaixadora@x.com', 'treino');
    expect(r.corpo.error).not.toContain('abre em');
  });
});
