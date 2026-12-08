import { describe, expect, it } from 'vitest';
import { ordemValida, statusSemTexto, wavValido } from './pitch';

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
