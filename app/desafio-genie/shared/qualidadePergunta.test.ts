import { describe, expect, it } from 'vitest';
import { avaliarPergunta, resumoAvaliacao } from './qualidadePergunta';

const nota = (t: string) => avaliarPergunta(t).nota;

describe('avaliarPergunta', () => {
  it('scores vague questions low', () => {
    const a = avaliarPergunta('Como está a produção?');
    expect(a.nota).toBe(2);
    expect(a.dicas.map((d) => d.criterio)).toEqual(['periodo', 'recorte']);
    expect(nota('Me mostre tudo')).toBe(0);
    expect(nota('Segurança')).toBe(0);
  });
  it('scores complete questions 4', () => {
    expect(nota('Quantas toneladas cada linha produziu em novembro, comparado com outubro?')).toBe(4);
    expect(nota('Qual o percentual de entregas no prazo por segmento em novembro?')).toBe(4);
    expect(nota('Qual praça de pedágio teve mais tráfego em novembro?')).toBe(4);
    expect(nota('Quantos quase acidentes houve por área nos últimos 30 dias?')).toBe(4);
  });
  it('finds what is missing', () => {
    const a = avaliarPergunta('Qual linha produziu mais toneladas?');
    expect(a.criterios).toEqual({ periodo: false, metrica: true, recorte: true, foco: true });
    expect(resumoAvaliacao(a)).toBe('Tinha métrica, recorte e foco; faltou período.');
  });
  it('does not score questions about the program', () => {
    expect(avaliarPergunta('Qual a dica de hoje?').aplicavel).toBe(false);
    expect(avaliarPergunta('Quantos pontos vale a missão 2?').aplicavel).toBe(false);
    expect(avaliarPergunta('Qual linha produziu mais toneladas em novembro?').aplicavel).toBe(true);
    expect(avaliarPergunta('oi').aplicavel).toBe(false);
    expect(avaliarPergunta('obrigado Genie').aplicavel).toBe(false);
  });
  it('scores English and Spanish questions with the same rules', () => {
    expect(nota('How many tons did each line produce in November, compared with October?')).toBe(4);
    expect(nota('Which toll plaza had the most traffic in November?')).toBe(4);
    expect(nota('¿Cuántas toneladas produjo cada línea en noviembre, comparado con octubre?')).toBe(4);
    expect(nota('Show me everything')).toBe(0);
    expect(avaliarPergunta('What is the tip of the day?').aplicavel).toBe(false);
    expect(avaliarPergunta('¿Cuál es el consejo del día?').aplicavel).toBe(false);
  });
  it('writes tips and the summary in the screen language', () => {
    const a = avaliarPergunta('Which line produced the most tons?', 'en');
    expect(a.criterios.periodo).toBe(false);
    expect(a.dicas[0].texto).toMatch(/^Add a period/);
    expect(resumoAvaliacao(a, 'en')).toBe('Had metric, breakdown and focus; missing period.');
    expect(resumoAvaliacao(avaliarPergunta('¿Qué línea produjo más toneladas?', 'es'), 'es')).toBe('Tenía métrica, desglose y foco; faltó período.');
  });
  it('flags several questions in one', () => {
    expect(avaliarPergunta('Qual linha produziu mais em novembro? E qual teve mais desvios?').criterios.foco).toBe(false);
  });
  it('accepts dates and relative periods', () => {
    expect(avaliarPergunta('rendimento médio por linha entre 24/11 e 30/11').criterios.periodo).toBe(true);
    expect(avaliarPergunta('custo por área no último mês').criterios.periodo).toBe(true);
  });
});
