import type { Idioma } from '../i18n';

/**
 * Ready-made ideas for the Genie Ideia sign-up, for people who do not know what to present: one for the person's area and
 * one generic. They only use data the participants can already query in the VC workspace (logistics, forklifts, public
 * data and VC em números) or a spreadsheet the person uploads.
 */
export interface IdeiaSugerida { tema: string; problema: string }
type Texto = Record<Idioma, IdeiaSugerida>;

const GENERICA: Texto = {
  pt: { tema: 'Diesel × custo de frete', problema: 'Mostrar como a variação do diesel afetou o custo de frete por tonelada nos últimos meses e em quais rotas pesou mais.' },
  en: { tema: 'Diesel × freight cost', problema: 'Show how the diesel price change affected the freight cost per tonne in recent months and on which routes it weighed most.' },
  es: { tema: 'Diésel × costo de flete', problema: 'Mostrar cómo la variación del diésel afectó el costo de flete por tonelada en los últimos meses y en qué rutas pesó más.' },
};

const OTIF: Texto = {
  pt: { tema: 'Meus clientes estão sendo bem atendidos?', problema: 'Ver o OTIF e o tempo de atendimento dos principais clientes da região e onde estão os pedidos fora do prazo.' },
  en: { tema: 'Are my customers well served?', problema: 'See the OTIF and service time of the main customers in the region and where the late orders are.' },
  es: { tema: '¿Mis clientes están bien atendidos?', problema: 'Ver el OTIF y el tiempo de atención de los principales clientes de la región y dónde están los pedidos fuera de plazo.' },
};

const PLANILHA: Texto = {
  pt: { tema: 'O relatório que eu monto toda semana', problema: 'Subir a planilha que uso toda semana e mostrar o Genie respondendo, em segundos, a pergunta que hoje eu respondo à mão.' },
  en: { tema: 'The report I build every week', problema: 'Upload the spreadsheet I use every week and show Genie answering, in seconds, the question I answer by hand today.' },
  es: { tema: 'El informe que armo cada semana', problema: 'Subir la planilla que uso cada semana y mostrar a Genie respondiendo, en segundos, la pregunta que hoy respondo a mano.' },
};

/** Keyword of the area name (lower case, no accents) to its idea. */
const POR_AREA: [RegExp, Texto][] = [
  [/eficiencia logistica|torre de controle/, {
    pt: { tema: 'Fila na portaria', problema: 'Descobrir em quais fábricas e horários os caminhões esperam mais na portaria e no pátio (TMAC) e como isso mudou no mês.' },
    en: { tema: 'Queue at the gate', problema: 'Find in which plants and hours trucks wait the most at the gate and yard (TMAC) and how it changed this month.' },
    es: { tema: 'Fila en la portería', problema: 'Descubrir en qué fábricas y horarios los camiones esperan más en la portería y el patio (TMAC) y cómo cambió en el mes.' },
  }],
  [/logistica/, {
    pt: { tema: 'As rotas que mais pesam no frete', problema: 'Mostrar as 10 rotas e transportadoras com maior custo de frete por tonelada e o que mudou em relação ao mês anterior.' },
    en: { tema: 'The routes that weigh most on freight', problema: 'Show the 10 routes and carriers with the highest freight cost per tonne and what changed from the previous month.' },
    es: { tema: 'Las rutas que más pesan en el flete', problema: 'Mostrar las 10 rutas y transportistas con mayor costo de flete por tonelada y qué cambió respecto al mes anterior.' },
  }],
  [/industrial|manutencao/, {
    pt: { tema: 'Empilhadeiras paradas', problema: 'Ver as unidades com menor disponibilidade de empilhadeiras e as ocorrências mais comuns, para agir antes de parar a operação.' },
    en: { tema: 'Forklifts out of service', problema: 'See the units with the lowest forklift availability and the most common incidents, to act before operations stop.' },
    es: { tema: 'Montacargas parados', problema: 'Ver las unidades con menor disponibilidad de montacargas y las ocurrencias más comunes, para actuar antes de que pare la operación.' },
  }],
  [/comercial|mercado/, OTIF],
  [/suprimentos/, {
    pt: { tema: 'Transportadoras no prazo', problema: 'Comparar as transportadoras por volume, custo de frete e entregas no prazo para apoiar a próxima negociação.' },
    en: { tema: 'Carriers on time', problema: 'Compare carriers by volume, freight cost and on-time deliveries to support the next negotiation.' },
    es: { tema: 'Transportistas a tiempo', problema: 'Comparar las transportistas por volumen, costo de flete y entregas a tiempo para apoyar la próxima negociación.' },
  }],
  [/financas|controladoria|planejamento/, {
    pt: { tema: 'Câmbio, Selic e o nosso resultado', problema: 'Cruzar dólar, Selic e inflação com os indicadores trimestrais da VC em números para explicar a variação do resultado.' },
    en: { tema: 'FX, Selic and our results', problema: 'Cross the dollar, Selic and inflation with the quarterly figures in VC em números to explain the change in results.' },
    es: { tema: 'Cambio, Selic y nuestro resultado', problema: 'Cruzar dólar, Selic e inflación con los indicadores trimestrales de VC em números para explicar la variación del resultado.' },
  }],
  [/esg|sustentabilidade/, {
    pt: { tema: 'Onde estamos nas metas de 2030', problema: 'Mostrar, com os números públicos da VC, o resultado de 2025 contra as metas ESG de 2030 e o que falta para cada uma.' },
    en: { tema: 'Where we stand on the 2030 goals', problema: 'Show, with VC public figures, the 2025 result against the 2030 ESG goals and what is left for each one.' },
    es: { tema: 'Dónde estamos en las metas 2030', problema: 'Mostrar, con los números públicos de VC, el resultado de 2025 frente a las metas ESG 2030 y lo que falta para cada una.' },
  }],
  [/vcna|vcea|vclatam|america|europa|asia/, OTIF],
  [/pessoas|rh|ti e business|dados e analytics/, PLANILHA],
];

const semAcento = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** One idea for the area (or the spreadsheet one when the area has no data yet) and the generic one. */
export function ideiasSugeridas(area: string | null, idioma: Idioma): IdeiaSugerida[] {
  const a = semAcento(area ?? '');
  const daArea = POR_AREA.find(([re]) => re.test(a))?.[1] ?? PLANILHA;
  return [daArea[idioma], GENERICA[idioma]];
}
