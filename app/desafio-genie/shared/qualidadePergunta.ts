/**
 * Quality of a question to Genie, by simple rules (no AI, no cost), shared by the browser (tips while typing) and the
 * server (score stored with the question). Four criteria: period, metric, breakdown and focus (one specific question).
 * The words of the three languages of the app (Portuguese, English, Spanish) are recognized together, because a person
 * may write in any of them; tips and the summary come in the language of the screen.
 */

export type Criterio = 'periodo' | 'metrica' | 'recorte' | 'foco';
export type IdiomaNota = 'pt' | 'en' | 'es';
export interface Avaliacao { aplicavel: boolean; nota: number; criterios: Record<Criterio, boolean>; dicas: { criterio: Criterio; texto: string }[] }

const sem = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// "may" and "mar" are left out of the short months: in English they are common words.
const MESES = [
  'janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|abr|mai|jun|jul|ago|set|out|nov|dez',
  'january|february|march|april|june|july|august|september|october|november|december|feb|apr|aug|sep|sept|oct|dec',
  'enero|febrero|marzo|mayo|junio|julio|septiembre|setiembre|octubre|noviembre|diciembre|ene',
].join('|');
const PERIODO = new RegExp(
  `\\b(${MESES})\\b|\\b(20\\d\\d)\\b|\\d{1,2}/\\d{1,2}`
  + '|\\b(hoje|ontem|semana|semanal|mes|mensal|ano|anual|trimestre|semestre|dia|diari[oa]|turno de hoje'
  + '|today|yesterday|week|weekly|month|monthly|year|yearly|quarter|daily'
  + '|hoy|ayer|mensual|diario|semestral)\\b'
  + '|ultim[oa]s?\\s+\\d*\\s*(dias|semanas|meses|horas)|\\blast\\s+\\d*\\s*(days?|weeks?|months?|hours?|quarters?|years?)\\b'
  + '|\\b(desde|since)\\b|\\b(ate|hasta|until)\\s+(o|a|el|la)?\\s*\\d',
);
const METRICA = new RegExp(
  '\\b(quant[oa]s?|total|soma|media|medio|percentual|porcentagem|taxa|indice|volume|tonelad\\w*|custo\\w*|valor\\w*|receita|margem|produ[cz]\\w*|trafego|veiculos|rendimento|disponibilidade|entregas?|ocorrencias?|desvios?|acidentes?|paradas?|consumo|estoque|vendas?|pedidos?|horas|tempo|prazo|numero|inscrit\\w*|pontos|participantes|pessoas|mais|menos|maior|menor|melhor|pior|ranking|top\\s?\\d+'
  + '|how\\s+(many|much)|sum|average|avg|mean|percent\\w*|rate|tons?|tonnes?|cost\\w*|value|revenue|margin|output|traffic|vehicles|yield|availability|deliver\\w*|incidents?|deviations?|defects?|accidents?|stops?|downtime|consumption|stock|inventory|sales|orders?|hours|time|deadline|number|count|most|least|highest|lowest|best|worst'
  + '|cuant[oa]s?|suma|promedio|porcentaje|toneladas|costos?|ingresos|produccion|vehiculos|entregas|incidencias|desvios|ventas|tiempo|plazo|mas|mayor|menor|mejor|peor)\\b|%',
);
const DIMENSOES = [
  'linhas?|pracas?|areas?|clientes?|segmentos?|turnos?|produtos?|fornecedores?|rodovias?|tipos?|fornos?|moinhos?|minas?|unidades?|equipes?|regioes|regiao|plantas?|usinas?|missoes|missao|setores?|categorias?|servicos?',
  'lines?|plazas?|customers?|clients?|segments?|shifts?|products?|suppliers?|roads?|types?|furnaces?|kilns?|mills?|mines?|units?|teams?|regions?|plants?|sites?|sectors?|categories|category|services?',
  'lineas?|productos?|proveedores?|carreteras?|hornos?|molinos?|equipos?|regiones|region|sectores?|servicios?',
].join('|');
const RECORTE = new RegExp(
  `\\b(por|by|per)\\s+(${DIMENSOES}|dia|semana|mes|day|week|month)\\b|\\b(cada|each|every)\\b`
  + `|\\b(qua(l|is)|cual(es)?|que|which|what)\\s+(a\\s+|o\\s+|as\\s+|os\\s+|el\\s+|la\\s+|los\\s+|las\\s+|the\\s+)?([a-z]+\\s+)?(${DIMENSOES})\\b`
  + '|\\bcompar\\w*|\\bversus\\b|\\bvs\\.?\\b|\\b(entre|between)\\b.+\\b(e|y|and)\\b|\\btop\\s?\\d+|\\branking\\b',
);
const VAGA = new RegExp(
  '^(me\\s+)?(mostr\\w*|trag\\w*|list\\w*|fal\\w*|d[aeê]\\w*)\\s+(tudo|os dados|todos os dados|um resumo)\\b|\\b(tudo sobre|qualquer coisa|me ajud\\w*)\\b'
  + '|^(show|give|tell)\\s+me\\s+(everything|all|all the data|anything|a summary)\\b|\\b(help me|anything about|everything about)\\b'
  + '|^(muestra\\w*|dame|dime)\\s+(todo|todos los datos|un resumen)\\b|\\b(todo sobre|cualquier cosa|ayuda\\w*)\\b',
);
const VARIAS = /;\s*\w|\b(e tambem|alem disso|and also|also,|as well as|y tambien|ademas)\b/;

// Questions about the program itself (tips, missions, points) are onboarding, not data analysis: they are not scored.
const PROGRAMA = new RegExp(
  '\\b(dica|programa|missao|missoes|pontos|pontuacao|ranking|placar|regulamento|premios?|pitch|embaixador\\w*|cadastr\\w*|badges?|quiz'
  + '|tip|program|missions?|points|leaderboard|rules|prizes?|ambassadors?|sign\\s?up|registration'
  + '|consejo|mision|misiones|puntos|reglamento|embajador\\w*|registro|insignias?)\\b',
);

const DICAS: Record<IdiomaNota, Record<Criterio, string>> = {
  pt: {
    periodo: 'Inclua um período: "em novembro", "nos últimos 30 dias".',
    metrica: 'Diga o que medir: toneladas, custo, prazo, ocorrências.',
    recorte: 'Diga por onde quebrar ou comparar: por linha, por área, contra o mês anterior.',
    foco: 'Faça uma pergunta específica por vez; aprofunde depois com "e por quê?".',
  },
  en: {
    periodo: 'Add a period: "in November", "in the last 30 days".',
    metrica: 'Say what to measure: tons, cost, lead time, incidents.',
    recorte: 'Say how to break it down or compare: by line, by area, against the previous month.',
    foco: 'Ask one specific question at a time; then go deeper with "and why?".',
  },
  es: {
    periodo: 'Incluya un período: "en noviembre", "en los últimos 30 días".',
    metrica: 'Diga qué medir: toneladas, costo, plazo, incidencias.',
    recorte: 'Diga cómo desglosar o comparar: por línea, por área, contra el mes anterior.',
    foco: 'Haga una pregunta específica a la vez; luego profundice con "¿y por qué?".',
  },
};

/** Scores a question from 0 to 4. Short texts (under 3 words) are not scored yet: no tips while the person starts typing. */
export function avaliarPergunta(texto: string, idioma: IdiomaNota = 'pt'): Avaliacao {
  const t = sem(texto.trim());
  const palavras = t.split(/\s+/).filter(Boolean).length;
  const multipla = (t.match(/\?/g)?.length ?? 0) > 1 || VARIAS.test(t);
  const criterios: Record<Criterio, boolean> = {
    periodo: PERIODO.test(t),
    metrica: METRICA.test(t),
    recorte: RECORTE.test(t),
    foco: palavras >= 4 && !VAGA.test(t) && !multipla,
  };
  const nota = Object.values(criterios).filter(Boolean).length;
  const dicas = (Object.keys(criterios) as Criterio[]).filter((c) => !criterios[c]).map((c) => ({ criterio: c, texto: DICAS[idioma][c] }));
  // Greetings and one or two loose words ("oi", "thanks") are not questions about the data: no score.
  return { aplicavel: palavras >= 3 && !PROGRAMA.test(t), nota, criterios, dicas };
}

const RESUMO: Record<IdiomaNota, { nomes: Record<Criterio, string>; e: string; completa: string; faltou: (f: string) => string; tinha: (t: string, f: string) => string }> = {
  pt: { nomes: { periodo: 'período', metrica: 'métrica', recorte: 'recorte', foco: 'foco' }, e: 'e', completa: 'Pergunta completa: período, métrica, recorte e foco.',
    faltou: (f) => `Faltou ${f}.`, tinha: (t, f) => `Tinha ${t}; faltou ${f}.` },
  en: { nomes: { periodo: 'period', metrica: 'metric', recorte: 'breakdown', foco: 'focus' }, e: 'and', completa: 'Complete question: period, metric, breakdown and focus.',
    faltou: (f) => `Missing ${f}.`, tinha: (t, f) => `Had ${t}; missing ${f}.` },
  es: { nomes: { periodo: 'período', metrica: 'métrica', recorte: 'desglose', foco: 'foco' }, e: 'y', completa: 'Pregunta completa: período, métrica, desglose y foco.',
    faltou: (f) => `Faltó ${f}.`, tinha: (t, f) => `Tenía ${t}; faltó ${f}.` },
};

/** One-line feedback for a scored question, in the language of the screen. */
export function resumoAvaliacao(a: Avaliacao, idioma: IdiomaNota = 'pt'): string {
  const r = RESUMO[idioma];
  const tem = (Object.keys(a.criterios) as Criterio[]).filter((c) => a.criterios[c]).map((c) => r.nomes[c]);
  const falta = (Object.keys(a.criterios) as Criterio[]).filter((c) => !a.criterios[c]).map((c) => r.nomes[c]);
  const lista = (l: string[]) => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} ${r.e} ${l[l.length - 1]}`);
  if (!falta.length) return r.completa;
  if (!tem.length) return r.faltou(lista(falta));
  return r.tinha(lista(tem), lista(falta));
}
