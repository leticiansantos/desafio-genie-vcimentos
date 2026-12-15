import { z } from 'zod';
import { localeAtual } from '../i18n';

const Resumo = {
  perguntas: z.number(), sobreDados: z.number(), notaMedia: z.number().nullable(), completas: z.number(),
};

export const MinhasPerguntasSchema = z.object({
  mes: z.string(), ...Resumo,
  lista: z.array(z.object({
    id: z.string(), pergunta: z.string(), em: z.string(), nota: z.number().nullable(), criterios: z.record(z.string(), z.boolean()).nullable(),
  })),
});
export type MinhasPerguntas = z.infer<typeof MinhasPerguntasSchema>;

export const PerguntasAppSchema = z.object({
  mes: z.string(), ...Resumo,
  areas: z.array(z.object({ area: z.string(), ...Resumo })),
});
export type PerguntasApp = z.infer<typeof PerguntasAppSchema>;

/** Month name and year in the current language, from a YYYY-MM string. */
export const nomeMes = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).toLocaleDateString(localeAtual(), { month: 'long', year: 'numeric' });
/** The month of the given day and the two before it (YYYY-MM). */
export function ultimosMeses(dia: string, n = 3): string[] {
  const [a, m] = [Number(dia.slice(0, 4)), Number(dia.slice(5, 7))];
  return Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(a, m - 1 - i, 1)); return d.toISOString().slice(0, 7); });
}
export const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
