import { describe, expect, it } from 'vitest';
import { ordenarPeriodos, rotuloSeguro, citarNumerado, fontesDaResposta, grafoAcumulado, planoGrafico, grafoDaResposta, limparResposta, paraStatement, passosDoTexto, tabelasDoSql } from './ontologia';

const H = 'https://fevm-process-discovery.cloud.databricks.com';
// Trimmed from a real genie_poll_response final_answer (synthetic test ontology).
const RESPOSTA = `## OTIF de Novembro/2026 por Segmento

Dos 6 segmentos, **3 ficaram abaixo da meta de 90%**. [[TESTE] Entrega no prazo, OTIF (Cimentos Exemplo)](${H}/one/discover/pages/8c762d15-845a-47f9-a22d-bb558a8602e5?isDbOne=true&utm_source=one-chat&o=7474659535953565) [Query Result](${H}/one/chat/threads/600aea6d?o=7474659535953565#embed-query_c470c5)

Fonte: [process_discovery_catalog.ontologia_cimento.gold_otif_cliente](${H}/explore/data/process_discovery_catalog/ontologia_cimento/gold_otif_cliente?isDbOne=true&o=7474659535953565) [Análise entregas novembro](${H}/one/chat/threads/339bcf2e?o=7474659535953565)

[Explore in Databricks](${H}/one/chat/threads/600aea6d?o=7474659535953565&utm_source=genie_chat_mcp)`;

const SQL = `WITH base AS (SELECT * FROM \`process_discovery_catalog\`.\`ontologia_cimento\`.\`gold_otif_cliente\` WHERE x = 'FROM a.b.c')
SELECT b.segmento FROM base b
JOIN process_discovery_catalog.ontologia_cimento.dim_cliente c ON c.cliente = b.cliente -- FROM x.y.z
LEFT JOIN (SELECT 1 FROM process_discovery_catalog.ontologia_cimento.entregas_clientes) e ON true`;

describe('fontesDaResposta', () => {
  it('finds Pages, tables and other threads, not query results nor this thread', () => {
    const f = fontesDaResposta(RESPOSTA, '600aea6d');
    expect(f.map((x) => [x.tipo, x.id])).toEqual([
      ['page', '8c762d15-845a-47f9-a22d-bb558a8602e5'],
      ['tabela', 'process_discovery_catalog.ontologia_cimento.gold_otif_cliente'],
      ['conversa', '339bcf2e'],
    ]);
    expect(f[0].nome).toBe('[TESTE] Entrega no prazo, OTIF (Cimentos Exemplo)');
    expect(f[0].url).toBe(`${H}/one/discover/pages/8c762d15-845a-47f9-a22d-bb558a8602e5?o=7474659535953565`);
  });
});

describe('tabelasDoSql', () => {
  it('ignores metadata tables (information_schema, system)', () => {
    expect(tabelasDoSql('SELECT * FROM c.information_schema.tables t JOIN system.billing.usage u ON 1=1 JOIN c.ws.vendas v ON 1=1')).toEqual(['c.ws.vendas']);
  });
  it('reads FROM and JOIN, skips CTEs, strings and comments', () => {
    expect(tabelasDoSql(SQL).sort()).toEqual([
      'process_discovery_catalog.ontologia_cimento.dim_cliente',
      'process_discovery_catalog.ontologia_cimento.entregas_clientes',
      'process_discovery_catalog.ontologia_cimento.gold_otif_cliente',
    ]);
  });
});

describe('limparResposta and passosDoTexto', () => {
  const texto = '<!-- agent: note -->\n\n**Status:** completed\n\n<details><summary>Genie\'s reasoning</summary>\n\nI\'ll start by fetching **the glossary** page. Then more.\n\n</details>\n\n## Resposta\n\nok';
  it('keeps only the answer', () => { expect(limparResposta(texto)).toBe('## Resposta\n\nok'); });
  it('extracts the first sentence of each reasoning block', () => { expect(passosDoTexto(texto)).toEqual(["I'll start by fetching the glossary page."]); });
});

describe('grafos', () => {
  const fontes = fontesDaResposta(RESPOSTA, '600aea6d');
  const tabelas = tabelasDoSql(SQL);
  it('builds the graph of one answer', () => {
    const g = grafoDaResposta('Qual o OTIF de novembro por segmento?', fontes, tabelas);
    expect(g.nos).toHaveLength(1 + 3 + 2); // question, 3 cited sources, 2 tables only in the SQL
    expect(g.arestas.find((a) => a.para === 'tabela:process_discovery_catalog.ontologia_cimento.gold_otif_cliente')?.tipo).toBe('usa');
    expect(g.arestas.filter((a) => a.tipo === 'junto')).toHaveLength(3); // the Page with each of the 3 tables
  });
  it('accumulates weights across answers and drops threads', () => {
    const r = { pergunta: 'p', fontes, tabelas };
    const g = grafoAcumulado([r, r, { pergunta: 'q', fontes: [], tabelas: [tabelas[0]] }]);
    expect(g.nos.some((n) => n.tipo === 'conversa')).toBe(false);
    expect(g.nos.filter((n) => n.tipo === 'pergunta').map((n) => n.peso).sort()).toEqual([1, 2]); // the same question twice is one node
    expect(g.nos.find((n) => n.id === `tabela:${tabelas[0]}`)?.peso).toBe(3);
    expect(g.nos.find((n) => n.tipo === 'page')?.peso).toBe(2);
    expect(Math.max(...g.arestas.map((a) => a.peso))).toBe(2);
  });
});

describe('paraStatement', () => {
  it('maps MCP columns and rows to the AppKit chart shape', () => {
    const s = paraStatement({ columns: [{ name: 'segmento', type_text: 'STRING' }, { name: 'otif', type_text: 'DECIMAL(26,1)' }], rows: [['A', '93.8'], ['B', null]] });
    expect(s.manifest.schema.columns.map((c) => c.type_name)).toEqual(['STRING', 'DECIMAL']);
    expect(s.result.data_array).toEqual([['A', '93.8'], ['B', null]]);
  });
});

describe('citarNumerado', () => {
  it('numbers the sources and drops query result links and this thread', () => {
    const md = citarNumerado(RESPOSTA, '600aea6d');
    expect(md).not.toContain('Query Result');
    expect(md).not.toContain('Explore in Databricks');
    expect(md).toContain('title="[TESTE] Entrega no prazo, OTIF (Cimentos Exemplo)" target="_blank" rel="noreferrer">1</a></sup>');
    expect(md).toContain('>2</a></sup>');
    expect(md).toContain('>3</a></sup>');
  });
});

describe('ordem de períodos', () => {
  it('sorts quarters, months and dates in calendar order', () => {
    expect(ordenarPeriodos(['1T26', '3T25', '1T25', '4T25'], (x) => x)).toEqual(['1T25', '3T25', '4T25', '1T26']);
    expect(ordenarPeriodos(['2026-11', '2026-02', '2025-12'], (x) => x)).toEqual(['2025-12', '2026-02', '2026-11']);
    expect(ordenarPeriodos(['nov/26', 'jan/27', 'out/26'], (x) => x)).toEqual(['out/26', 'nov/26', 'jan/27']);
    expect(ordenarPeriodos(['Brasil', '1T25'], (x) => x)).toEqual(['Brasil', '1T25']);
    expect(rotuloSeguro('Mineração')).toBe('Mineracao');
  });
});

describe('planoGrafico', () => {
  const c = (name: string, type_name: string) => ({ name, type_name });
  it('skips helper columns, keeps periods in order and turns a repeated period into series', () => {
    const cols = [c('trimestre', 'STRING'), c('ordem', 'BIGINT'), c('segmento', 'STRING'), c('valor', 'DOUBLE')];
    const linhas = [['1T25', '1', 'Smelting', '31'], ['1T25', '1', 'Mineração', '94'], ['3T25', '3', 'Smelting', '23'], ['3T25', '3', 'Mineração', '164']];
    expect(planoGrafico(cols, 4, linhas)).toMatchObject({ tipo: 'barra', x: 'trimestre', metricas: ['valor'], metrica: 'valor', serie: 'segmento', sequencial: true });
    expect(planoGrafico([c('t', 'STRING'), c('ordem', 'INT'), c('producao_kt', 'DOUBLE')], 2, [['1T25', '1', '67'], ['3T25', '3', '84']])).toMatchObject({ x: 't', metrica: 'producao_kt', serie: null, sequencial: true });
  });
  
  it('bars with the percentage as default measure', () => {
    expect(planoGrafico([c('segmento', 'STRING'), c('total_entregas', 'BIGINT'), c('otif_pct', 'DECIMAL')], 6))
      .toEqual({ tipo: 'barra', x: 'segmento', metricas: ['total_entregas', 'otif_pct'], metrica: 'otif_pct', serie: null, sequencial: false, xNumerico: false, totais: [] });
  });
  it('line for time, table for a single row or no measure', () => {
    expect(planoGrafico([c('mes', 'TIMESTAMP'), c('toneladas', 'DOUBLE')], 3).tipo).toBe('linha');
    expect(planoGrafico([c('segmento', 'STRING'), c('otif', 'DOUBLE')], 1).tipo).toBe('tabela');
    expect(planoGrafico([c('campo', 'STRING'), c('detalhe', 'STRING')], 5).tipo).toBe('tabela');
  });
  it('report tables: parameters stay a table, totals leave the chart, a numeric column replaces a repeated axis', () => {
    expect(planoGrafico([c('parametro', 'STRING'), c('valor', 'DOUBLE')], 3, [['Tabelas', '10'], ['Câmbio', '5.8'], ['Piso', '6000']]).tipo).toBe('tabela');
    const comp = [c('componente_de_custo_mensal', 'STRING'), c('tradicional_usd', 'DOUBLE'), c('variacao_pct', 'DOUBLE')];
    const p = planoGrafico(comp, 4, [['Licença', '1200', '4.1'], ['ETL', '648', '-0.5'], ['TOTAL MENSAL (USD)', '4823', '0.7'], ['Subtotal Databricks', '1500', '-0.1']]);
    expect(p).toMatchObject({ tipo: 'barra', metrica: 'tradicional_usd', totais: [2, 3] });
    const esc = [c('qtd_tabelas', 'INT'), c('total_trad_usd_mes', 'DOUBLE'), c('melhor_opcao', 'STRING')];
    expect(planoGrafico(esc, 4, [['1', '1171', 'Tradicional'], ['5', '2499', 'Tradicional'], ['35', '12457', 'SAP BDC'], ['50', '17436', 'SAP BDC']]))
      .toMatchObject({ tipo: 'linha', x: 'qtd_tabelas', xNumerico: true, metrica: 'total_trad_usd_mes' });
  });
});
describe('arredondarTabelas', () => {
  it('rounds raw floats only in table rows', () => {
    expect(limparResposta('Total 1171.9310344827586\n| a | b |\n|---|---|\n| 1171.9310344827586 | 1.2207479999999998E7 |'))
      .toBe('Total 1171.9310344827586\n| a | b |\n|---|---|\n| 1171.93 | 12207480 |');
  });
});

import { datasLegiveis } from './ontologia';
describe('datasLegiveis', () => {
  it('formats midnight timestamps and months, leaves other text alone', () => {
    expect(datasLegiveis(['2026-09-01T00:00:00.000Z', '2026-10-01T00:00:00.000Z'])).toEqual(['09/2026', '10/2026']);
    expect(datasLegiveis(['2026-09-15', null])).toEqual(['15/09/2026', null]);
    expect(datasLegiveis(['2026-09-15', 'abc'])).toEqual(['2026-09-15', 'abc']);
  });
});

import { limparTabelasMd } from './ontologia';
describe('limparTabelasMd', () => {
  it('cleans floats, .0 and ISO midnight dates in table rows only', () => {
    expect(limparTabelasMd('| 1.20000000000000002 | 125.0 | 2026-09-01T00:00:00.000Z | 2026-09-15T00:00:00Z |\nTexto 125.0')).toBe('| 1.2 | 125 | 09/2026 | 15/09/2026 |\nTexto 125.0');
  });
});

describe('planoGrafico unidades e escalas', () => {
  const c = (name: string, type_name: string) => ({ name, type_name });
  it('mixed units compare only in percent, or fall back to a table', () => {
    const cols = [c('indicador', 'STRING'), c('unidade_medida', 'STRING'), c('v_3t25', 'DOUBLE'), c('var_pct', 'DOUBLE')];
    const l = [['Cimento de cobre', 'kt', '2', '60'], ['Prata', 'koz', '434', '22.6'], ['Ácido', 'kt', '177', '0.6']];
    expect(planoGrafico(cols, 3, l)).toMatchObject({ tipo: 'barra', metrica: 'var_pct', metricas: ['var_pct'], unidades: ['kt', 'koz'] });
    expect(planoGrafico(cols.slice(0, 3), 3, l.map((r) => r.slice(0, 3))).tipo).toBe('tabela');
  });
  it('drops a ratio series next to millions', () => {
    const cols = [c('trimestre', 'STRING'), c('indicador', 'STRING'), c('valor', 'DOUBLE')];
    const l = [['3T26', 'Divida liquida / EBITDA', '1.2'], ['3T26', 'EBITDA consolidado', '301'], ['3T26', 'EBITDA mineracao', '236']];
    expect(planoGrafico(cols, 3, l).foraDeEscala).toEqual(['Divida liquida / EBITDA']);
  });
});

describe('datas simples nas tabelas', () => {
  it('formats plain ISO dates in table rows', () => {
    expect(limparTabelasMd('| FT1 | 2026-12-05 | 10 |')).toBe('| FT1 | 05/12/2026 | 10 |');
  });
});
