import { describe, expect, it } from 'vitest';
import { citarAgente, lerSse, reduzirAgente, tabelaDoMarkdown, tabelasDoTurno, turnoVazio } from './agente';

// Shape recorded from the agent mode of a Genie Agent (06/12/2026), values shortened.
const ev = (o: unknown) => `event:x\ndata:${JSON.stringify(o)}\n\n`;
const SSE = [
  ev({ type: 'response.created', response: { id: 'R1', conversation_id: 'C1', status: 'in_progress', output: [] } }),
  ev({ type: 'response.output_item.done', item: { type: 'reasoning', id: 'm1', status: 'completed', content: [{ type: 'reasoning_text', text: 'Vou consultar os indicadores.' }] } }),
  ev({ type: 'response.output_item.added', item: { type: 'function_call', call_id: 'q1', name: 'execute_sql', status: 'completed', arguments: JSON.stringify({ title: 'EBITDA por segmento', sql: 'SELECT trimestre, valor FROM `cat`.`ws_vc_geral`.`indicadores_trimestrais`' }) } }),
  ev({ type: 'response.output_item.added', item: { type: 'function_call_output', call_id: 'q1', status: 'in_progress', output: '**EBITDA por segmento**' } }),
  ev({ type: 'response.output_item.done', item: { type: 'function_call_output', call_id: 'q1', status: 'completed', output: '**EBITDA por segmento**\n\n| trimestre | valor |\n| --- | --- |\n| 1T26 | 283.0 |\n| 3T26 | 301.0 |' } }),
  ev({ type: 'response.output_item.done', item: { type: 'function_call', call_id: 'v1', name: 'generate_visualization', status: 'completed', arguments: JSON.stringify({ title: 'Gráfico', query_attachment_id: 'q1' }) } }),
  ev({ type: 'response.output_item.done', item: { type: 'message', status: 'completed', content: [{ type: 'output_text', text: 'EBITDA de US$ 301 mi. \\[[1](https://h/genie/rooms/x?gra_focus=q1)\\]' }] } }),
  ev({ type: 'response.completed', response: { id: 'R1', conversation_id: 'C1', status: 'completed' } }),
].join('');

describe('modo agente do Genie Agent', () => {
  it('reads SSE in chunks and keeps the unfinished rest', () => {
    const meio = Math.floor(SSE.length / 2);
    const a = lerSse(SSE.slice(0, meio));
    const b = lerSse(a.resto + SSE.slice(meio));
    expect(a.eventos.length + b.eventos.length).toBe(8);
    expect(b.resto).toBe('');
  });
  it('builds the turn: reasoning, query with result, chart, answer and tables', () => {
    const t = lerSse(SSE).eventos.reduce(reduzirAgente, turnoVazio());
    expect(t).toMatchObject({ responseId: 'R1', conversationId: 'C1', status: 'completed', eventos: 8 });
    expect(t.etapas.map((e) => e.tipo)).toEqual(['raciocinio', 'consulta', 'grafico']);
    expect(t.etapas[1]).toMatchObject({ titulo: 'EBITDA por segmento', feito: true });
    expect(t.etapas[1].resultado).toContain('| 3T26 | 301.0 |');
    expect(t.etapas[2].consulta).toBe('q1');
    expect(tabelasDoTurno(t)).toEqual(['cat.ws_vc_geral.indicadores_trimestrais']);
    expect(citarAgente(t.resposta)).toBe('EBITDA de US$ 301 mi.<sup><a href="https://h/genie/rooms/x?gra_focus=q1" target="_blank" rel="noreferrer">1</a></sup>');
  });
  it('turns a markdown result into typed columns', () => {
    const r = tabelaDoMarkdown('**x**\n\n| trimestre | valor |\n| --- | --- |\n| 1T26 | 283.0 |\n| 3T26 | 301 |');
    expect(r?.columns).toEqual([{ name: 'trimestre', type_text: 'STRING' }, { name: 'valor', type_text: 'DOUBLE' }]);
    expect(r?.rows).toHaveLength(2);
  });
  it('marks a failed response with its error', () => {
    const t = reduzirAgente(turnoVazio(), { type: 'response.failed', response: { id: 'R', status: 'failed', error: { message: 'sem acesso' } } });
    expect(t).toMatchObject({ status: 'failed', erro: 'sem acesso' });
  });
});
