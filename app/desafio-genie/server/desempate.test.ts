import express, { type Application } from 'express';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Tie-break of both rankings: same points (or score), whoever reached them first goes ahead; full tie by e-mail.
vi.mock('./custoPergunta', () => ({ medirConsultas: vi.fn(() => Promise.resolve(null)) }));

const d = (iso: string) => new Date(iso);
const PARTICIPANTES = [
  { email: 'ana@x.com', nome: 'Ana', area: 'TI', registrado_em: d('2026-12-01T10:00:00Z') },
  { email: 'bia@x.com', nome: 'Bia', area: 'TI', registrado_em: d('2026-12-01T09:00:00Z') },
  // Same instant as Bia: the e-mail decides (the name "Aaa" would put Edu first if the name counted).
  { email: 'edu@x.com', nome: 'Aaa Edu', area: 'TI', registrado_em: d('2026-12-01T09:00:00Z') },
  { email: 'duda@x.com', nome: 'Duda', area: 'TI', registrado_em: d('2026-12-01T09:00:00Z') },
  // Caio and Gil: registration + M2 + scheduled task. Caio's task has no event (old row): it counts from the M2 completion.
  { email: 'caio@x.com', nome: 'Caio', area: 'RH', registrado_em: d('2026-12-01T08:00:00Z') },
  { email: 'gil@x.com', nome: 'Gil', area: 'RH', registrado_em: d('2026-12-01T08:00:00Z') },
];
const STATUS = [
  { email: 'caio@x.com', missao: 'M2', concluida_em: d('2026-12-05T15:00:00Z'), tarefa: true, quiz_ok: false, genie_one: false },
  { email: 'gil@x.com', missao: 'M2', concluida_em: d('2026-12-04T15:00:00Z'), tarefa: true, quiz_ok: false, genie_one: false },
];
const EVENTOS = [{ email: 'gil@x.com', tipo: 'tarefa_agendada', missao: 'M2', em: d('2026-12-06T12:00:00Z') }];
// Best evaluation per person (the query already keeps the first one with the best score); people outside the points board.
const PITCH = [
  { email: 'p1@x.com', nota: 80, concluido_em: d('2027-01-10T12:00:00Z') },
  { email: 'p2@x.com', nota: 80, concluido_em: d('2027-01-09T12:00:00Z') },
  { email: 'p3@x.com', nota: 80, concluido_em: null },
  { email: 'p0@x.com', nota: 90, concluido_em: d('2027-01-11T12:00:00Z') },
  { email: 'p4@x.com', nota: 80, concluido_em: d('2027-01-09T12:00:00Z') },
];

let porta = 0; let fechar = () => {};
beforeAll(async () => {
  vi.stubEnv('JORNADA', 'dados');
  const { setupMissoes } = await import('./missoes');
  const app = express(); app.use(express.json());
  const kit = {
    lakebase: {
      query: (sql: string) => {
        const r = (rows: Record<string, unknown>[]) => Promise.resolve({ rows });
        if (/SELECT email, nome, area, registrado_em FROM \w+\.participante$/.test(sql)) return r(PARTICIPANTES);
        if (/SELECT email, nome, area FROM \w+\.participante$/.test(sql)) return r(PARTICIPANTES);
        if (/SELECT \* FROM \w+\.missao_status$/.test(sql)) return r(STATUS);
        if (/MIN\(criado_em\) AS em FROM \w+\.evento/.test(sql)) return r(EVENTOS);
        if (/SELECT DISTINCT ON \(email\) email, nota, concluido_em FROM \w+\.pitch/.test(sql)) return r(PITCH);
        return r([]);
      },
    },
    server: { extend: (fn: (a: Application) => void) => fn(app) },
  };
  await setupMissoes(kit);
  const srv = app.listen(0); porta = (srv.address() as AddressInfo).port; fechar = () => srv.close();
});
afterAll(() => { fechar(); vi.unstubAllEnvs(); });

type Pessoa = { posicao: number; nome: string; pontos: number; nota: number; alcancadoEm: string | null };
type Resposta = { pessoas: Pessoa[]; eu: Pessoa | null; participante: Pessoa | null };
const get = async (rota: string, email = 'ana@x.com') =>
  (await fetch(`http://127.0.0.1:${porta}${rota}`, { headers: { 'x-forwarded-email': email } })).json() as Promise<Resposta>;

describe('points board tie-break', () => {
  it('puts whoever reached the same points first ahead, then the e-mail, never the name', async () => {
    const p = await get('/api/placar');
    expect(p.pessoas.map((x) => x.nome)).toEqual(['Caio', 'Gil', 'Bia', 'Duda', 'Aaa Edu', 'Ana']);
    expect(p.pessoas[0].pontos).toBe(p.pessoas[1].pontos);
    expect(p.pessoas[2]).toMatchObject({ posicao: 3, pontos: 50, alcancadoEm: '2026-12-01T09:00:00.000Z' });
    expect(p.eu).toMatchObject({ posicao: 6, alcancadoEm: '2026-12-01T10:00:00.000Z' });
  });
  it('dates the points by the last event that gave points, falling back to the mission when the source has no time', async () => {
    const p = await get('/api/placar');
    const por = (n: string) => p.pessoas.find((x) => x.nome === n);
    expect(por('Caio')?.alcancadoEm).toBe('2026-12-05T15:00:00.000Z'); // task without event: the M2 completion
    expect(por('Gil')?.alcancadoEm).toBe('2026-12-06T12:00:00.000Z'); // the task event came after the M2 completion
  });
  it('gives /api/me the same position as the board', async () => {
    const me = await get('/api/me', 'duda@x.com');
    expect(me.participante).toMatchObject({ posicao: 4, alcancadoEm: '2026-12-01T09:00:00.000Z' });
  });
});

describe('Genie Pitch ranking tie-break', () => {
  it('puts whoever reached the best score first ahead, a score without time last, a full tie by e-mail', async () => {
    const r = await get('/api/jornada/ranking');
    expect(r.pessoas.map((x) => [x.nota, x.alcancadoEm])).toEqual([
      [90, '2027-01-11T12:00:00.000Z'], [80, '2027-01-09T12:00:00.000Z'], [80, '2027-01-09T12:00:00.000Z'], [80, '2027-01-10T12:00:00.000Z'], [80, null],
    ]);
    expect(r.pessoas.map((x) => x.posicao)).toEqual([1, 2, 3, 4, 5]);
  });
});
