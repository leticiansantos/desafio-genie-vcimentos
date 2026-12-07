/**
 * "Pergunte aos seus dados" (CHAT_DADOS): reads what a Genie One answer (MCP genie_poll_response) used and turns it into
 * graphs. Genie One cites its sources as markdown links inside final_answer; the SQL comes in query_items[].sql.
 * Pure functions, shared by the server (stores the metadata) and the client (draws the graphs).
 */

export type TipoFonte = 'page' | 'tabela' | 'painel' | 'agente' | 'conversa' | 'dominio' | 'link';
export interface Fonte { tipo: TipoFonte; id: string; nome: string; url: string }

export type TipoNo = 'pergunta' | TipoFonte;
export interface No { id: string; rotulo: string; tipo: TipoNo; url?: string; peso: number; detalhe?: string }
export type TipoAresta = 'usa' | 'cita' | 'junto' | 'fk' | 'linhagem';
export interface Aresta { de: string; para: string; tipo: TipoAresta; peso: number; coluna?: string }
export interface Grafo { nos: No[]; arestas: Aresta[] }

/** Classifies one link of the answer by its path. Query results (#embed-query_) are not sources: null. */
export function classificarLink(nome: string, url: string): Fonte | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.hash.startsWith('#embed-')) return null;
  const p = u.pathname;
  const m = (re: RegExp) => re.exec(p)?.[1];
  const limpo = `${u.origin}${u.pathname}${u.searchParams.get('o') ? `?o=${u.searchParams.get('o')}` : ''}`;
  let id: string | undefined;
  if ((id = m(/\/discover\/pages\/([\w-]+)/))) return { tipo: 'page', id, nome, url: limpo };
  if ((id = m(/\/discover\/domains\/([\w-]+)/))) return { tipo: 'dominio', id, nome, url: limpo };
  const dados = /\/explore\/data\/([^/]+)\/([^/]+)\/([^/?#]+)/.exec(p);
  if (dados) { const fq = dados.slice(1, 4).map(decodeURIComponent).join('.').toLowerCase(); return { tipo: 'tabela', id: fq, nome: fq, url: limpo }; }
  if ((id = m(/\/(?:dashboardsv3|dashboards)\/([\w-]+)/))) return { tipo: 'painel', id, nome, url: limpo };
  if ((id = m(/\/genie\/rooms\/([\w-]+)/) ?? m(/\/genie\/spaces\/([\w-]+)/))) return { tipo: 'agente', id, nome, url: limpo };
  if ((id = m(/\/chat\/threads\/([\w-]+)/))) return { tipo: 'conversa', id, nome, url: limpo };
  return null;
}

/** Sources cited in the answer (markdown links), without repeats; the "Explore in Databricks" link of this same thread is left out. */
export function fontesDaResposta(md: string, conversa?: string): Fonte[] {
  const vistas = new Map<string, Fonte>();
  for (const [, nome, url] of md.matchAll(/\[((?:[^[\]]|\[[^\]]*\])+)\]\((https?:\/\/[^)\s]+)\)/g)) {
    const f = classificarLink(nome.trim(), url);
    if (!f || (f.tipo === 'conversa' && f.id === conversa)) continue;
    const k = `${f.tipo}:${f.id}`;
    if (!vistas.has(k)) vistas.set(k, f);
  }
  return [...vistas.values()];
}

/** Fully qualified tables (catalog.schema.table) read by a SQL statement: FROM and JOIN, without the CTE names. */
export function tabelasDoSql(sql: string): string[] {
  const s = sql.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/'(?:[^']|'')*'/g, "''");
  const ctes = new Set([...s.matchAll(/(?:\bWITH\b|,)\s*`?(\w+)`?\s+AS\s*\(/gi)].map((x) => x[1].toLowerCase()));
  const id = '(?:`[^`]+`|[\\w-]+)';
  const re = new RegExp(`\\b(?:FROM|JOIN)\\s+(${id}(?:\\s*\\.\\s*${id}){0,2})`, 'gi');
  const out = new Set<string>();
  for (const [, nome] of s.matchAll(re)) {
    const partes = nome.split(/\s*\.\s*/).map((x) => x.replace(/`/g, '').toLowerCase());
    if (partes.length !== 3 || ctes.has(partes[0]) || partes[1] === 'information_schema' || partes[0] === 'system') continue;
    out.add(partes.join('.'));
  }
  return [...out];
}

/** Answer ready to show: no HTML comments (agent notes) and no reasoning blocks. */
export function limparResposta(md: string): string {
  return arredondarTabelas(md.replace(/<!--[\s\S]*?-->/g, '').replace(/<details>[\s\S]*?<\/details>/g, '').replace(/^\*\*Status:\*\*.*$/m, '').replace(/\n{3,}/g, '\n\n').trim());
}
/**
 * Raw floats in the markdown tables of an answer (1171.9310344827586, 1.2207479999999998E7) rounded to 2 decimals. Only table
 * rows: numbers in the text are left as Genie wrote them.
 */
export function arredondarTabelas(md: string): string {
  const longo = /(?<![\w.,])-?\d+(?:\.\d+)?[eE][+-]?\d+(?![\w.])|(?<![\w.,])-?\d+\.\d{5,}(?![\w.])/g;
  const zero = /(?<![\w.,])(-?\d+)\.0(?![\w.\d])/g;
  const iso = /(?<![\w-])(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.0+)?Z)?(?![\w:-])/g;
  return md.split('\n').map((l) => (/^\s*\|/.test(l)
    ? l.replace(longo, (x) => { const n = Number(x); return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : x; })
      .replace(zero, '$1')
      .replace(iso, (t0: string, a: string, m: string, d: string) => (t0.includes('T') && d === '01' ? `${m}/${a}` : `${d}/${m}/${a}`))
    : l)).join('\n');
}
/** Same clean-up for any answer text (Genie One, Chat, agent mode): only the markdown table rows change. */
export const limparTabelasMd = arredondarTabelas;

/** What Genie said it was doing, from the reasoning blocks of the tool text (first sentence of each, up to 8). */
export function passosDoTexto(texto: string): string[] {
  const out: string[] = [];
  for (const [, corpo] of texto.matchAll(/<details>\s*<summary>[^<]*<\/summary>([\s\S]*?)<\/details>/g)) {
    const frase = corpo.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s/)[0]?.replace(/\*\*/g, '');
    if (frase) out.push(frase.length > 180 ? `${frase.slice(0, 177)}...` : frase);
  }
  return out.slice(0, 8);
}

const curto = (fq: string) => fq.split('.').slice(-1)[0];

/** Graph of one answer: the question in the middle, the sources it cited and the tables its SQL read. */
export function grafoDaResposta(pergunta: string, fontes: Fonte[], tabelasSql: string[]): Grafo {
  const nos = new Map<string, No>();
  const arestas: Aresta[] = [];
  nos.set('q', { id: 'q', rotulo: pergunta.length > 60 ? `${pergunta.slice(0, 57)}...` : pergunta, tipo: 'pergunta', peso: 2, detalhe: pergunta });
  for (const f of fontes) {
    const id = `${f.tipo}:${f.id}`;
    nos.set(id, { id, rotulo: f.tipo === 'tabela' ? curto(f.id) : f.nome, tipo: f.tipo, url: f.url, peso: 1, detalhe: f.tipo === 'tabela' ? f.id : f.nome });
    arestas.push({ de: 'q', para: id, tipo: 'cita', peso: 1 });
  }
  for (const t of tabelasSql) {
    const id = `tabela:${t}`;
    if (!nos.has(id)) { nos.set(id, { id, rotulo: curto(t), tipo: 'tabela', peso: 1, detalhe: t }); arestas.push({ de: 'q', para: id, tipo: 'usa', peso: 1 }); }
    else { const a = arestas.find((x) => x.para === id); if (a) a.tipo = 'usa'; }
  }
  // A Page and a table cited in the same answer: the concept was answered with that table.
  const pages = [...nos.values()].filter((n) => n.tipo === 'page');
  const tabs = [...nos.values()].filter((n) => n.tipo === 'tabela');
  for (const p of pages) for (const t of tabs) arestas.push({ de: p.id, para: t.id, tipo: 'junto', peso: 1 });
  return { nos: [...nos.values()], arestas };
}

export interface RespostaGuardada { pergunta: string; fontes: Fonte[]; tabelas: string[] }

/** Graph of many answers (the month of one person): sources and tables weighted by use, linked when used together. */
export function grafoAcumulado(respostas: RespostaGuardada[], limite = 60): Grafo {
  const nos = new Map<string, No>();
  const arestas = new Map<string, Aresta>();
  // Few answers: the questions are nodes too (also the ones answered from e-mail or calendar, which cite no source).
  const comPerguntas = respostas.length <= 12;
  respostas.forEach((r) => {
    if (!comPerguntas) return;
    // The same question asked again is one node, heavier.
    const id = `pergunta:${r.pergunta.trim().toLowerCase().replace(/[\s?!.]+/g, ' ').trim()}`;
    const ja = nos.get(id);
    if (ja) ja.peso += 1;
    else nos.set(id, { id, rotulo: r.pergunta.length > 40 ? `${r.pergunta.slice(0, 38)}...` : r.pergunta, tipo: 'pergunta', peso: 1, detalhe: r.pergunta });
    const alvos = new Set([...r.fontes.filter((f) => f.tipo !== 'conversa').map((f) => `${f.tipo}:${f.id}`), ...r.tabelas.map((t) => `tabela:${t}`)]);
    for (const a of alvos) { const k = `${id}|${a}`; const e = arestas.get(k); if (e) e.peso += 1; else arestas.set(k, { de: id, para: a, tipo: 'cita', peso: 1 }); }
  });
  for (const r of respostas) {
    const ids = new Set<string>();
    const add = (n: Omit<No, 'peso'>) => { const x = nos.get(n.id); if (x) { if (!ids.has(n.id)) x.peso += 1; if (!x.url && n.url) x.url = n.url; } else nos.set(n.id, { ...n, peso: 1 }); ids.add(n.id); };
    for (const f of r.fontes) if (f.tipo !== 'conversa') add({ id: `${f.tipo}:${f.id}`, rotulo: f.tipo === 'tabela' ? curto(f.id) : f.nome, tipo: f.tipo, url: f.url, detalhe: f.tipo === 'tabela' ? f.id : f.nome });
    for (const t of r.tabelas) add({ id: `tabela:${t}`, rotulo: curto(t), tipo: 'tabela', detalhe: t });
    const lista = [...ids].sort();
    for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) {
      const k = `${lista[i]}|${lista[j]}`;
      const a = arestas.get(k);
      if (a) a.peso += 1; else arestas.set(k, { de: lista[i], para: lista[j], tipo: 'junto', peso: 1 });
    }
  }
  const top = new Set([...nos.values()].sort((a, b) => Number(b.tipo === 'pergunta') - Number(a.tipo === 'pergunta') || b.peso - a.peso).slice(0, limite).map((n) => n.id));
  return { nos: [...nos.values()].filter((n) => top.has(n.id)), arestas: [...arestas.values()].filter((a) => top.has(a.de) && top.has(a.para)) };
}

/** MCP genie_get_query_result (columns with type_text, rows) in the shape the AppKit Genie chart reads (statement_response). */
export function paraStatement(r: { columns?: { name: string; type_text?: string }[]; rows?: unknown[][] }) {
  return {
    manifest: { schema: { columns: (r.columns ?? []).map((c) => ({ name: c.name, type_name: (c.type_text ?? 'STRING').replace(/\(.*$/, '').replace(/<.*$/, '').toUpperCase() })) } },
    result: { data_array: (r.rows ?? []).map((row) => row.map((v) => (v === null || v === undefined ? null : typeof v === 'object' ? JSON.stringify(v) : String(v as string | number | boolean)))) },
  };
}

/**
 * Citations as small numbers: each source link of the answer becomes a superscript number (same order as fontesDaResposta,
 * so the source tags under the answer carry the same numbers) and the "Query Result" links go away (the chart is below).
 */
export function citarNumerado(md: string, conversa?: string): string {
  const numeros = new Map<string, number>();
  fontesDaResposta(md, conversa).forEach((f, i) => numeros.set(`${f.tipo}:${f.id}`, i + 1));
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return md.replace(/\s*\[((?:[^[\]]|\[[^\]]*\])+)\]\((https?:\/\/[^)\s]+)\)/g, (todo, nome: string, url: string) => {
    if (/#embed-/.test(url)) return '';
    const f = classificarLink(nome.trim(), url);
    if (!f) return todo;
    if (f.tipo === 'conversa' && f.id === conversa) return '';
    const n = numeros.get(`${f.tipo}:${f.id}`);
    return n ? `<sup><a href="${esc(f.url)}" title="${esc(nome.trim())}" target="_blank" rel="noreferrer">${n}</a></sup>` : todo;
  });
}

export interface PlanoGrafico {
  tipo: 'barra' | 'linha' | 'tabela'; x: string | null; metricas: string[]; metrica: string | null; serie: string | null; sequencial: boolean;
  /** X is a numeric column (e.g. qtd_tabelas): sort by its value. */
  xNumerico: boolean;
  /** Row indexes left out of the chart (TOTAL, SUBTOTAL, average rows); they stay in the table. */
  totais: number[];
  /** Units found in a unit column (kt, koz...) when there is more than one: absolute values are not comparable. */
  unidades?: string[];
  /** Series values left out of the chart because their scale is far from the others (e.g. a ratio next to US$ millions). */
  foraDeEscala?: string[];
}
const UNIDADE = /^(unidade|unidade_medida|unidade_de_medida|unit|units|uom|um|medida)$/i;
/** Summary rows of a report: they would dwarf the items in a chart. */
const ascii = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const ROTULO_TOTAL = /^\s*(sub\s*-?\s*total|total|custo m[eé]dio|m[eé]dia|average|grand total)\b/i;
/** "Parameter / value" tables: every row has its own unit, so one axis would mislead. */
const CHAVE_VALOR = /^(parametro|parametros|criterio|criterios|premissa|premissas|campo|atributo|variavel|caracteristica|configuracao|item_de_configuracao)(_|$)/i;
/** Percentages that are a variation between two values: the absolute values read better first. */
const VARIACAO = /(var|varia|delta|dif|diff|change)/i;
const NUMERICO = /^(TINYINT|SMALLINT|INT|INTEGER|BIGINT|LONG|SHORT|BYTE|FLOAT|DOUBLE|REAL|DECIMAL|NUMERIC)$/;
const TEMPO = /^(DATE|TIMESTAMP|TIMESTAMP_NTZ)$/;
const PERCENTUAL = /(pct|percent|perc|taxa|rate|ratio|otif|rendimento|yield|share|%)/i;
/** Helper columns that are numbers but not measures (sort order, ids, positions). */
const AUXILIAR = /^(ordem|order|ord|ordenacao|sort|rank|ranking|posicao|position|seq|sequencia|id|.*_id|idx|index|num_linha|row_number)$/i;
/** Period columns (quarter, month, year...) or values like 1T25, 3Q26, 2026-11: keep their order instead of sorting by value. */
const PERIODO_NOME = /(trimestre|quarter|periodo|period|mes|month|ano|year|semana|week|data|date|safra|competencia)/i;
const PERIODO_VALOR = /^([1-4][TQ]\d{2}|\d{4}([-/]\d{2})?|[1-4][TQ]\s?\d{4}|(jan|fev|feb|mar|abr|apr|mai|may|jun|jul|ago|aug|set|sep|out|oct|nov|dez|dec)\w*[\s/-]?\d{0,4})$/i;

/**
 * Picks the chart for a query result: one dimension (time gives a line, text gives bars) and ONE measure at a time,
 * because counts and percentages on the same axis mislead. The default measure is a percentage when there is one; helper
 * columns (ordem, id) are not measures. Periods keep their order. When the dimension repeats and another text column has
 * a few values (e.g. trimestre × segmento), that column becomes the series (grouped bars). Single row or too many rows: table.
 */
const MESES: Record<string, number> = { jan: 1, fev: 2, feb: 2, mar: 3, abr: 4, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, set: 9, sep: 9, out: 10, oct: 10, nov: 11, dez: 12, dec: 12, ene: 1, dic: 12 };
/** Sort key of a period label (1T25, 3Q2026, 2026-11, 2026-11-03, nov/26, 2026): chronological; null when it is not a period. */
export function chavePeriodo(v: string): number | null {
  const s = v.trim().toLowerCase();
  let m = /^([1-4])\s?[tq]\s?(\d{2}|\d{4})$/.exec(s);
  if (m) { const a = Number(m[2].length === 2 ? `20${m[2]}` : m[2]); return a * 10000 + Number(m[1]) * 300; }
  m = /^(\d{4})(?:[-/](\d{1,2}))?(?:[-/](\d{1,2}))?/.exec(s);
  if (m) return Number(m[1]) * 10000 + Number(m[2] ?? 0) * 100 + Number(m[3] ?? 0);
  m = /^([a-zç]{3})[a-zç]*[\s/-]?(\d{2}|\d{4})?$/.exec(s);
  if (m && MESES[m[1]]) { const a = m[2] ? Number(m[2].length === 2 ? `20${m[2]}` : m[2]) : 0; return a * 10000 + MESES[m[1]] * 100; }
  return null;
}
/** Rows in calendar order when every label is a period; otherwise unchanged. */
export function ordenarPeriodos<T>(linhas: T[], rotulo: (x: T) => string): T[] {
  const k = linhas.map((x) => chavePeriodo(rotulo(x)));
  if (k.some((x) => x === null)) return linhas;
  return linhas.map((x, i) => ({ x, k: k[i]! })).sort((a, b) => a.k - b.k).map((o) => o.x);
}
/** A label the chart library can show untouched: it title-cases after any accent ("MineraçãO"), so accents are dropped. */
export const rotuloSeguro = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

export function planoGrafico(colunas: { name: string; type_name: string }[], linhas: number, dados: (string | null)[][] = []): PlanoGrafico {
  const metricasTodas = colunas.filter((c) => NUMERICO.test(c.type_name) && !AUXILIAR.test(c.name)).map((c) => c.name);
  const tempo = colunas.find((c) => TEMPO.test(c.type_name));
  const textos = colunas.filter((c) => !NUMERICO.test(c.type_name) && !TEMPO.test(c.type_name));
  const valores = (nome: string, rows = dados) => { const i = colunas.findIndex((c) => c.name === nome); return rows.map((r) => String(r[i] ?? '')); };
  const periodo = textos.find((c) => PERIODO_NOME.test(c.name) || (dados.length > 1 && valores(c.name).every((v) => PERIODO_VALOR.test(v.trim()))));
  let xCol = tempo ?? periodo ?? textos[0];
  let xNumerico = false;
  // Summary rows (TOTAL...) of the category column are left out of the chart.
  const ix0 = xCol ? colunas.indexOf(xCol) : -1;
  const totais = ix0 < 0 || tempo ? [] : dados.flatMap((r, i) => (ROTULO_TOTAL.test(String(r[ix0] ?? '')) ? [i] : []));
  const itens = dados.filter((_, i) => !totais.includes(i));
  const escolher = (ms: string[]) => (ms.find((m) => PERCENTUAL.test(m) && !VARIACAO.test(m)) ?? ms.find((m) => !PERCENTUAL.test(m)) ?? ms[0] ?? null);
  let metricas = metricasTodas;
  let serie: string | null = null;
  const sequencial0 = Boolean(tempo || periodo);
  const tabela = (): PlanoGrafico => ({ tipo: 'tabela', x: xCol?.name ?? null, metricas, metrica: escolher(metricas), serie: null, sequencial: sequencial0, xNumerico: false, totais: [] });
  if (xCol && !tempo && CHAVE_VALOR.test(ascii(xCol.name))) return tabela();
  if (xCol && itens.length > 1) {
    const vx = valores(xCol.name, itens);
    if (new Set(vx).size < vx.length) {
      const outra = textos.find((c) => c.name !== xCol.name && new Set(valores(c.name, itens)).size <= 8 && new Set(valores(c.name, itens)).size > 1);
      serie = outra?.name ?? null;
      if (!serie && !sequencial0) {
        // Repeated categories and no series: a numeric column with one value per row (e.g. qtd_tabelas) becomes the axis.
        const num = metricasTodas.find((m) => { const v = valores(m, itens); return new Set(v).size === v.length && v.every((x) => x !== '' && !Number.isNaN(Number(x))); });
        if (!num) return tabela();
        xCol = colunas.find((c) => c.name === num)!; xNumerico = true; metricas = metricasTodas.filter((m) => m !== num);
      }
    }
  }
  const x = xCol?.name ?? null;
  // Rows in different units (kt and koz in one column): only percentages compare; without one, a table.
  const colUn = colunas.find((c) => UNIDADE.test(c.name));
  const unidades = colUn ? [...new Set(valores(colUn.name, itens).filter(Boolean))] : [];
  if (unidades.length > 1) {
    const pct = metricas.filter((m) => PERCENTUAL.test(m));
    if (!pct.length) return { ...tabela(), x, unidades };
    metricas = pct;
  }
  const metrica = escolher(metricas);
  const sequencial = sequencial0 || xNumerico;
  if (!x || !metrica || linhas < 2 || (dados.length > 0 && itens.length < 2) || linhas > 200) return { ...tabela(), x };
  // A series far smaller than the rest (a ratio such as net debt / EBITDA next to US$ millions) leaves the chart.
  let foraDeEscala: string[] = [];
  if (serie && metrica) {
    const is = colunas.findIndex((c) => c.name === serie); const im = colunas.findIndex((c) => c.name === metrica);
    const maxPor = new Map<string, number>();
    for (const r of itens) { const k = String(r[is] ?? ''); maxPor.set(k, Math.max(maxPor.get(k) ?? 0, Math.abs(Number(r[im] ?? 0)))); }
    const topo = Math.max(...maxPor.values());
    foraDeEscala = [...maxPor].filter(([k, v]) => topo > 0 && (v * 50 < topo || (/(\/|\bx\b|razao|ratio|multiplo)/i.test(k) && v * 5 < topo))).map(([k]) => k);
    if (foraDeEscala.length >= maxPor.size) foraDeEscala = [];
  }
  return { tipo: tempo || xNumerico ? 'linha' : 'barra', x, metricas, metrica, serie, sequencial, xNumerico, totais: xNumerico ? [] : totais,
    ...(unidades.length > 1 ? { unidades } : {}), ...(foraDeEscala.length ? { foraDeEscala } : {}) };
}

/**
 * Dates of a result column for people: ISO timestamps at midnight become dd/mm/yyyy (or mm/yyyy when every value is the 1st of
 * a month); other values are left as they are.
 */
export function datasLegiveis(valores: (string | null)[], locale = 'pt-BR'): (string | null)[] {
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?)?$/;
  const ms = valores.map((v) => (v === null || v === '' ? null : iso.exec(v.trim())));
  if (!ms.some(Boolean) || valores.some((v, i) => v !== null && v !== '' && !ms[i])) return valores;
  const mensal = ms.every((m) => !m || m[3] === '01');
  return ms.map((m, i) => {
    if (!m) return valores[i];
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return d.toLocaleDateString(locale, mensal ? { month: '2-digit', year: 'numeric', timeZone: 'UTC' } : { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
  });
}
