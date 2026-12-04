import { z } from 'zod';
import { localeAtual } from '../i18n';

const Resumo = {
  perguntas: z.number(), sobreDados: z.number(), usd: z.number(), medidas: z.number(), notaMedia: z.number().nullable(), completas: z.number(),
};

export const MinhasPerguntasSchema = z.object({
  mes: z.string(), ...Resumo, mediaMes: z.number().nullable(),
  lista: z.array(z.object({
    id: z.string(), pergunta: z.string(), em: z.string(), estado: z.string(), tempoMs: z.number().nullable(), usd: z.number().nullable(),
    nota: z.number().nullable(), criterios: z.record(z.string(), z.boolean()).nullable(),
  })),
});
export type MinhasPerguntas = z.infer<typeof MinhasPerguntasSchema>;

export const PerguntasCustoSchema = z.object({
  mes: z.string(), ...Resumo,
  distribuicao: z.array(z.object({ faixa: z.string(), perguntas: z.number() })),
  caras: z.array(z.object({ pergunta: z.string(), area: z.string(), usd: z.number(), tempoMs: z.number(), nota: z.number().nullable() })),
  areas: z.array(z.object({ area: z.string(), ...Resumo })),
});
export type PerguntasCusto = z.infer<typeof PerguntasCustoSchema>;

/** Month name and year in the current language, from a YYYY-MM string. */
export const nomeMes = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).toLocaleDateString(localeAtual(), { month: 'long', year: 'numeric' });
/** The month of the given day and the two before it (YYYY-MM). */
export function ultimosMeses(dia: string, n = 3): string[] {
  const [a, m] = [Number(dia.slice(0, 4)), Number(dia.slice(5, 7))];
  return Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(a, m - 1 - i, 1)); return d.toISOString().slice(0, 7); });
}
export const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
