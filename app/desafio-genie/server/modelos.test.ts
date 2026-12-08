import { afterEach, describe, expect, it, vi } from 'vitest';
import { criarFila, ecoDoVocabulario, FilaCheia } from './modelos';

describe('ecoDoVocabulario', () => {
  it('drops the vocabulary sentence returned on a silent chunk', () => {
    expect(ecoDoVocabulario('Falo do Genie One e do Genie Pitch da Databricks.')).toBe(true);
    expect(ecoDoVocabulario('hablo del genie one y del genie pitch de databricks')).toBe(true);
    expect(ecoDoVocabulario('Genie One')).toBe(true);
  });
  it('keeps real speech', () => {
    expect(ecoDoVocabulario('Com o Genie One eu pergunto qual o TMAC médio por semana em Laranjeiras.')).toBe(false);
    expect(ecoDoVocabulario('')).toBe(false);
  });
});

describe('criarFila', () => {
  afterEach(() => { vi.useRealTimers(); });
  const pendente = () => { let fim!: () => void; const p = new Promise<void>((ok) => { fim = ok; }); return { p, fim }; };

  it('rejects at once when the queue is full', async () => {
    const { naFila, estado } = criarFila(1, 1, 120_000);
    const a = pendente();
    const r1 = naFila(() => a.p);
    const r2 = naFila(() => Promise.resolve('b')); // waits (queue 1/1)
    await expect(naFila(() => Promise.resolve('c'))).rejects.toBeInstanceOf(FilaCheia);
    expect(estado().esperando).toBe(1);
    a.fim(); await r1; await expect(r2).resolves.toBe('b');
  });

  it('times out a waiter after 120 s, removes it and leaks no slot', async () => {
    vi.useFakeTimers();
    const { naFila, estado } = criarFila(1, 20, 120_000);
    const a = pendente();
    const r1 = naFila(() => a.p);
    const espera = naFila(() => Promise.resolve('nunca')).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(119_000);
    expect(estado().esperando).toBe(1);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await espera).toBeInstanceOf(FilaCheia);
    expect(estado()).toEqual({ emUso: 1, esperando: 0 });
    a.fim(); await r1;
    expect(estado()).toEqual({ emUso: 0, esperando: 0 });
    await expect(naFila(() => Promise.resolve('ok'))).resolves.toBe('ok');
  });
});
