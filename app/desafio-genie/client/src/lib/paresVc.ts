/** "Before -> after" questions for the "Seus dados" journey: VC topics (freight, TMAC, OTIF, forklifts, results by region). */
type Par = { ruim: string; bom: string; porque: string };
export const PARES_VC: Record<'pt' | 'en' | 'es', Par[]> = {
  pt: [
    { ruim: 'Como está o frete?', bom: 'Quais 5 rotas tiveram o maior frete por tonelada em novembro, e quanto ficaram acima do piso mínimo?', porque: 'Um ranking curto, uma unidade comparável (por tonelada) e uma referência (o piso) levam direto à ação.' },
    { ruim: 'E o TMAC?', bom: 'Como evoluiu o TMAC médio por fábrica nos últimos 6 meses, e quais fábricas passaram de 2h15?', porque: 'Tem métrica, período, recorte e uma meta: a resposta já mostra onde agir primeiro.' },
    { ruim: 'OTIF', bom: 'Qual o OTIF por regional no último trimestre e quais as 3 principais causas de atraso?', porque: 'Uma palavra solta não diz o que medir; a versão boa traz o recorte e o porquê.' },
    { ruim: 'Empilhadeiras paradas?', bom: 'Quais empilhadeiras ficaram abaixo de 96% de disponibilidade em outubro, e qual a multa estimada por locadora?', porque: 'Liga o número a um limite do contrato, o que transforma a resposta numa cobrança.' },
    { ruim: 'Como foi o trimestre?', bom: 'Qual foi a receita e o EBITDA ajustado por região no 3T26, comparados com o 3T25?', porque: 'Pede o recorte e a comparação: dá para ver qual região puxou o resultado.' },
  ],
  en: [
    { ruim: 'How is freight?', bom: 'Which 5 routes had the highest freight per tonne in November, and how far above the minimum floor were they?', porque: 'A short ranking, a comparable unit (per tonne) and a reference (the floor) lead straight to action.' },
    { ruim: 'What about TMAC?', bom: 'How has the average truck turnaround time (TMAC) by plant evolved over the last 6 months, and which plants went above 2h15?', porque: 'It has a metric, a period, a breakdown and a goal: the answer already shows where to act first.' },
    { ruim: 'OTIF', bom: 'What was OTIF by region last quarter and what are the top 3 delay causes?', porque: 'A single word does not say what to measure; the good version brings the breakdown and the why.' },
    { ruim: 'Forklifts down?', bom: 'Which forklifts were below 96% availability in October, and what is the estimated penalty by rental company?', porque: 'It ties the number to a contract threshold, which turns the answer into a claim.' },
    { ruim: 'How was the quarter?', bom: 'What were revenue and adjusted EBITDA by region in 3Q26, compared with 3Q25?', porque: 'It asks for the breakdown and the comparison: you can see which region drove the result.' },
  ],
  es: [
    { ruim: '¿Cómo va el flete?', bom: '¿Qué 5 rutas tuvieron el mayor flete por tonelada en noviembre, y cuánto quedaron por encima del piso mínimo?', porque: 'Un ranking corto, una unidad comparable (por tonelada) y una referencia (el piso) llevan directo a la acción.' },
    { ruim: '¿Y el TMAC?', bom: '¿Cómo evolucionó el TMAC promedio por fábrica en los últimos 6 meses, y qué fábricas superaron 2h15?', porque: 'Tiene métrica, período, desglose y una meta: la respuesta ya muestra dónde actuar primero.' },
    { ruim: 'OTIF', bom: '¿Cuál fue el OTIF por regional el último trimestre y cuáles son las 3 principales causas de atraso?', porque: 'Una palabra suelta no dice qué medir; la versión buena trae el desglose y el porqué.' },
    { ruim: '¿Montacargas parados?', bom: '¿Qué montacargas quedaron por debajo del 96% de disponibilidad en octubre, y cuál es la multa estimada por empresa de alquiler?', porque: 'Liga el número a un límite del contrato, lo que convierte la respuesta en un reclamo.' },
    { ruim: '¿Cómo fue el trimestre?', bom: '¿Cuáles fueron los ingresos y el EBITDA ajustado por región en el 3T26, comparados con el 3T25?', porque: 'Pide el desglose y la comparación: se ve qué región impulsó el resultado.' },
  ],
};
