import { describe, expect, it } from 'vitest';
import { ecoDoVocabulario } from './modelos';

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
