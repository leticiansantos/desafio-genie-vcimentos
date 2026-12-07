"""Gera a configuração do Desafio Genie VCimentos: areas.json e casos.json (cliente, catálogo vc_workshops) e as versões
*-fevm.json (teste interno sobre dados sintéticos em process_discovery_catalog). Uso: python3 -I vc/gerar_config_vc.py

Fontes dos casos: Workshop Design Thinking com BPs de TI (09/04/2026, Analise_Workshop_VCimentos_e_Plano_FUP.md e PDF de
resultados), Workshop de Logística (24/09/2026, gravações do Plaud e e-mail da Lorena de 18/09) e a documentação técnica do
app de empilhadeiras (15/11/2026). Números autodeclarados ficam em numeros_a_validar (o app não mostra esse campo).
"""
import json, os

AQUI = os.path.dirname(os.path.abspath(__file__))
T = lambda pt, en, es: {"pt": pt, "en": en, "es": es}

MARCA = {
    "empresa": "Votorantim Cimentos",
    "agente": T("VC em números", "VC in numbers", "VC en números"),
    "fonte": T("resultados do 3T26 e Relatório Integrado 2025", "3Q26 results and 2025 Integrated Report", "resultados del 3T26 e Informe Integrado 2025"),
    "fonte_curta": T("RI da VC", "VC investor relations", "RI de VC"),
    "temas_agente": T("receita, EBITDA e volume por região (Brasil, VCNA, VCEA e América Latina), capacidade, metas ESG e as áreas do desafio",
                      "revenue, EBITDA and volume by region (Brazil, VCNA, VCEA and Latin America), capacity, ESG goals and the challenge areas",
                      "ingresos, EBITDA y volumen por región (Brasil, VCNA, VCEA y América Latina), capacidad, metas ESG y las áreas del desafío"),
    "programa": {
        "nome": "VC Data Champions · 2026",
        "logo": True,
        "chamada": T("O VC Data Champions foi o primeiro contato de muita gente com a Databricks. O Desafio Genie é a evolução: agora cada área avança com os próprios dados.",
                     "VC Data Champions was many people's first contact with Databricks. The Genie Challenge is the next step: now each area moves forward with its own data.",
                     "VC Data Champions fue el primer contacto de mucha gente con Databricks. El Desafío Genie es la evolución: ahora cada área avanza con sus propios datos."),
        "resumo": T("Entre abril e julho de 2026, o programa da VC Digital levou colaboradores por cerca de 90 dias de trilhas na Databricks Academy (Engenharia, Ciência e Análise de Dados), com mentorias e workshops da BlueShift e da Databricks. Foi uma base importante para conhecer a plataforma. O próximo passo é usar o que foi aprendido no dia a dia da sua área.",
                    "Between April and July 2026, the VC Digital program took employees through about 90 days of tracks at Databricks Academy (Data Engineering, Science and Analytics), with mentoring and workshops by BlueShift and Databricks. It was an important foundation to get to know the platform. The next step is to use what was learned in your area's daily work.",
                    "Entre abril y julio de 2026, el programa de VC Digital llevó a colaboradores por unos 90 días de rutas en Databricks Academy (Ingeniería, Ciencia y Análisis de Datos), con mentorías y talleres de BlueShift y Databricks. Fue una base importante para conocer la plataforma. El próximo paso es usar lo aprendido en el día a día de tu área."),
        "link": None,
        "fonte": T("Números do programa (VC Digital, 2026).", "Program figures (VC Digital, 2026).", "Cifras del programa (VC Digital, 2026)."),
        "numeros": [
            {"valor": "247", "rotulo": T("participantes", "participants", "participantes")},
            {"valor": "151", "rotulo": T("no ranking final", "in the final ranking", "en el ranking final")},
            {"valor": "3", "rotulo": T("trilhas: Engenharia, Ciência e Análise", "tracks: Engineering, Science and Analytics", "rutas: Ingeniería, Ciencia y Análisis")},
            {"valor": "90", "rotulo": T("dias de programa", "days of program", "días de programa")},
        ],
        "itens": [
            {"titulo": T("O que foi", "What it was", "Qué fue"), "texto": T("Trilhas personalizadas na Databricks Academy, comunidade, mentorias e certificação em 3 níveis, com patrocínio executivo e organização da VC Digital.", "Personalized tracks at Databricks Academy, community, mentoring and 3-level certification, with executive sponsorship and organized by VC Digital.", "Rutas personalizadas en Databricks Academy, comunidad, mentorías y certificación en 3 niveles, con patrocinio ejecutivo y organización de VC Digital.")},
            {"titulo": T("O que ficou", "What remained", "Qué quedó"), "texto": T("Pessoas que já conhecem a plataforma em várias áreas da VC: a referência para quem está começando agora.", "People across VC areas who already know the platform: the reference for those starting now.", "Personas que ya conocen la plataforma en varias áreas de VC: la referencia para quien empieza ahora.")},
            {"titulo": T("O que muda agora", "What changes now", "Qué cambia ahora"), "texto": T("No Data Champions o foco foi aprender a plataforma. No Desafio Genie o foco é a sua área: perguntar aos próprios dados, mostrar o resultado e levar o caso adiante.", "In Data Champions the focus was learning the platform. In the Genie Challenge the focus is your area: asking your own data, showing the result and taking the case forward.", "En Data Champions el foco fue aprender la plataforma. En el Desafío Genie el foco es tu área: preguntar a tus propios datos, mostrar el resultado y llevar el caso adelante.")},
            {"titulo": T("Quem já participou", "If you took part", "Si ya participaste"), "texto": T("Use o que aprendeu como ponto de partida e ajude a sua área no Genie Pitch.", "Use what you learned as a starting point and help your area in the Genie Pitch.", "Usa lo que aprendiste como punto de partida y ayuda a tu área en el Genie Pitch.")},
        ],
    },
}

AREAS = [  # (name, data schemas in the client catalog, questions)
    ("Logística", ["logistica"], [
        T("Qual o custo de frete por tonelada por rota e onde o frete ficou acima do piso mínimo no último mês?", "What is the freight cost per tonne by route, and where was freight above the minimum floor last month?", "¿Cuál es el costo de flete por tonelada por ruta y dónde quedó por encima del piso mínimo el último mes?"),
        T("Qual o OTIF por regional e quais clientes recebem fora do prazo com mais frequência?", "What is OTIF by region and which customers most often receive late?", "¿Cuál es el OTIF por regional y qué clientes reciben fuera de plazo con más frecuencia?"),
        T("Como evoluiu o TMAC por fábrica nos últimos 6 meses?", "How has truck turnaround time (TMAC) evolved by plant over the last 6 months?", "¿Cómo evolucionó el TMAC por fábrica en los últimos 6 meses?"),
        T("Qual a participação de cada transportadora no volume e no custo de frete?", "What is each carrier's share of volume and freight cost?", "¿Cuál es la participación de cada transportista en el volumen y en el costo de flete?")]),
    ("Eficiência Logística e Torre de Controle", ["logistica"], [
        T("Quais empilhadeiras ficaram abaixo de 96% de disponibilidade e qual a multa estimada por locadora?", "Which forklifts fell below 96% availability and what is the estimated penalty by rental company?", "¿Qué montacargas quedaron por debajo del 96% de disponibilidad y cuál es la multa estimada por empresa de alquiler?"),
        T("Quantas cargas viraram frete especial (FD) por regional e por mês?", "How many loads became special freight (FD) by region and month?", "¿Cuántas cargas se volvieron flete especial (FD) por regional y por mes?")]),
    ("Comercial e Inteligência de Mercado", [], []),
    ("Industrial e Manutenção", [], []),
    ("ESG e Sustentabilidade", [], []),
    ("Suprimentos", [], []),
    ("Pessoas e RH", [], []),
    ("Finanças, Controladoria e Planejamento", [], []),
    ("TI e Business Partners", [], []),
    ("Dados e Analytics (VC Digital)", [], []),
    ("VCNA (América do Norte)", [], []),
    ("VCEA (Europa e Ásia)", [], []),
    ("VCLatam (América Latina)", [], []),
]
ident = lambda s: "".join(c if c.isalnum() else "_" for c in s.lower().translate(str.maketrans("áàâãéêíóôõúç", "aaaaeeiooouc"))).strip("_").replace("__", "_")[:40].rstrip("_")
GERAIS = [
    T("No VC em números, qual foi a receita líquida e o EBITDA ajustado por região no 3T26 e no acumulado de 2026?", "In VC in numbers, what were net revenue and adjusted EBITDA by region in 3Q26 and year to date 2026?", "En VC en números, ¿cuáles fueron los ingresos netos y el EBITDA ajustado por región en el 3T26 y en el acumulado de 2026?"),
    T("No VC em números, como evoluiu a margem EBITDA consolidada trimestre a trimestre desde 2025?", "In VC in numbers, how has the consolidated EBITDA margin evolved quarter by quarter since 2025?", "En VC en números, ¿cómo evolucionó el margen EBITDA consolidado trimestre a trimestre desde 2025?"),
    T("No VC em números, qual a capacidade de cimento e o número de fábricas por região e país?", "In VC in numbers, what is the cement capacity and number of plants by region and country?", "En VC en números, ¿cuál es la capacidad de cemento y el número de fábricas por región y país?"),
    T("No glossário de áreas da VC, o que a minha área faz e onde estão os dados dela?", "In the VC area glossary, what does my area do and where is its data?", "En el glosario de áreas de VC, ¿qué hace mi área y dónde están sus datos?")]
AGENTE = [
    T("Compare a receita e o EBITDA ajustado de VCBR, VCNA, VCEA e VCLatam no 3T26 contra o 3T25 e explique as variações.", "Compare revenue and adjusted EBITDA of VCBR, VCNA, VCEA and VCLatam in 3Q26 versus 3Q25 and explain the changes.", "Compara los ingresos y el EBITDA ajustado de VCBR, VCNA, VCEA y VCLatam en el 3T26 frente al 3T25 y explica las variaciones."),
    T("Monte um resumo executivo do 3T26: resultados, alavancagem, investimentos e destaques de descarbonização.", "Prepare an executive summary of 3Q26: results, leverage, investments and decarbonization highlights.", "Prepara un resumen ejecutivo del 3T26: resultados, apalancamiento, inversiones y destacados de descarbonización."),
    T("Quanto falta para cada meta de sustentabilidade 2030 e qual meta está mais distante?", "How far is each 2030 sustainability goal, and which one is the furthest?", "¿Cuánto falta para cada meta de sostenibilidad 2030 y cuál está más lejos?"),
    T("Quais áreas já fizeram workshop e têm dados no lake, e por onde cada uma pode começar no Desafio Genie?", "Which areas have held a workshop and have data in the lake, and where can each start in the Genie Challenge?", "¿Qué áreas ya hicieron taller y tienen datos en el lake, y por dónde puede empezar cada una en el Desafío Genie?")]


def areas(catalogo, schema_dados, planilhas):
    return {"_sobre": "Áreas do Desafio Genie Votorantim Cimentos (06/12/2026). schemas_dados vazio = área ainda sem dados no lake: usa o VC em números e as planilhas. Nomes dos schemas são PROPOSTA a confirmar com a VC Digital.",
            "marca": MARCA, "catalogo_geral": f"{catalogo}.{'vc_geral' if catalogo != 'process_discovery_catalog' else 'ws_vc_geral'}",
            "perguntas_gerais": GERAIS, "perguntas_agente": AGENTE, "schema_planilhas_padrao": planilhas(None),
            "areas": [{"nome": n, "workshop": "Logística (24/09)" if s else None, "schemas_dados": [schema_dados(x) for x in s], "schema_planilhas": planilhas(n), "perguntas": p} for n, s, p in AREAS]}


WS = [{"id": "bp-2026-04", "data": "2026-04-09", "nome": T("Business Partners de TI", "IT Business Partners", "Business Partners de TI"), "areas": ["TI e Business Partners"], "participantes": 18,
       "fonte": "Workshop-BP/Analise_Workshop_VCimentos_e_Plano_FUP.md e PDF de resultados (Design Thinking 08 e 09/04/2026, 15 votantes)",
       "destaque": T("Design Thinking com áreas de negócio: 19 dores levantadas e 5 casos priorizados, com a visibilidade logística (TMAC) como vitória rápida.", "Design Thinking with business areas: 19 pain points raised and 5 prioritized cases, with logistics visibility (TMAC) as the quick win.", "Design Thinking con áreas de negocio: 19 dolores levantados y 5 casos priorizados, con la visibilidad logística (TMAC) como victoria rápida.")},
      {"id": "log-2026-09", "data": "2026-09-24", "nome": T("Logística", "Logistics", "Logística"), "areas": ["Logística", "Eficiência Logística e Torre de Controle"], "participantes": 27,
       "fonte": "Plaud 24/09 manhã e tarde, alinhamento de 17/09 e e-mail da Lorena de 18/09",
       "destaque": T("Do dado à decisão: o time de Logística praticou o Genie com os próprios dados e saiu com 6 casos, incluindo o app de empilhadeiras, hoje em produção.", "From data to decision: the Logistics team practiced Genie with its own data and left with 6 cases, including the forklift app now in production.", "Del dato a la decisión: el equipo de Logística practicó Genie con sus propios datos y salió con 6 casos, incluida la app de montacargas, hoy en producción.")}]


def caso(i, ws, area, titulo, problema, proposta, passo, perguntas, consumo="baixo", origem="apresentado", beneficio=None, tabelas=(), validar=(), selo=None):
    c = {"id": i, "workshop": ws, "area": area, "titulo": titulo, "problema": problema, "proposta": proposta, "proximo_passo": passo, "perguntas": perguntas, "consumo": consumo, "origem": origem,
         "fonte": "BPs de TI 09/04/2026" if ws == "bp-2026-04" else "Logística 24/09/2026", "numeros_a_validar": list(validar), "tabelas": list(tabelas)}
    if beneficio: c["beneficio"] = beneficio
    if selo: c["selo"] = selo
    if origem == "sugerido": c["nota"] = T("Caso sugerido a partir do workshop: ajuste ou cadastre o seu.", "Case suggested from the workshop: adjust it or register your own.", "Caso sugerido a partir del taller: ajústalo o registra el tuyo.")
    return c


AL = T("Logística", "Logistics", "Logística")
CASOS = [
    caso("tmac-visibilidade", "bp-2026-04", AL, T("Visibilidade da operação logística (TMAC)", "Logistics operation visibility (TMAC)", "Visibilidad de la operación logística (TMAC)"),
         T("Não há visão central de marcação, carregamento e TMAC nas unidades e CDs; falhas de coletor, internet e sistemas não aparecem como gargalo, e o caminhoneiro desiste (perda de placa).", "There is no central view of booking, loading and TMAC across units and DCs; device, network and system failures do not show up as bottlenecks, and drivers give up (lost truck).", "No hay una visión central de marcación, carga y TMAC en las unidades y CD; las fallas de colector, internet y sistemas no aparecen como cuello de botella, y el camionero desiste (pérdida de placa)."),
         T("Dados de SAP, pátio e balanças no Unity Catalog, painel de TMAC com histórico e o Genie para perguntar onde está o gargalo.", "SAP, yard and scale data in Unity Catalog, a TMAC dashboard with history and Genie to ask where the bottleneck is.", "Datos de SAP, patio y básculas en Unity Catalog, un panel de TMAC con histórico y Genie para preguntar dónde está el cuello de botella."),
         T("Piloto em 3 a 5 unidades.", "Pilot in 3 to 5 units.", "Piloto en 3 a 5 unidades."),
         [T("Qual fábrica teve o maior TMAC no último mês e como se compara ao mês anterior?", "Which plant had the highest TMAC last month and how does it compare with the previous month?", "¿Qué fábrica tuvo el mayor TMAC el último mes y cómo se compara con el mes anterior?"),
          T("Quantos caminhões foram atendidos por dia em cada fábrica?", "How many trucks were served per day at each plant?", "¿Cuántos camiones se atendieron por día en cada fábrica?")], "médio", tabelas=["fato_tmac"], validar=["150 unidades e 65 CDs"]),
    caso("esg-ifrs", "bp-2026-04", T("ESG e Sustentabilidade", "ESG and Sustainability", "ESG y Sostenibilidad"), T("Gestão de ESG e reporte integrado (IFRS S1/S2)", "ESG management and integrated reporting (IFRS S1/S2)", "Gestión ESG y reporte integrado (IFRS S1/S2)"),
         T("O reporte integrado consome o ano da equipe, com planilhas e e-mails, e os cálculos de carbono são difíceis de auditar.", "Integrated reporting takes the team's whole year, with spreadsheets and e-mails, and carbon calculations are hard to audit.", "El reporte integrado consume el año del equipo, con planillas y correos, y los cálculos de carbono son difíciles de auditar."),
         T("Indicadores reportáveis com origem rastreada no Unity Catalog, cálculo de pegada como subproduto e o Genie respondendo sobre metas.", "Reportable indicators with traced origin in Unity Catalog, footprint calculation as a by-product and Genie answering about goals.", "Indicadores reportables con origen trazado en Unity Catalog, cálculo de huella como subproducto y Genie respondiendo sobre metas."),
         T("Projeto previsto para o 4T26, começando pelos escopos 1 e 2.", "Project planned for 4Q26, starting with scopes 1 and 2.", "Proyecto previsto para el 4T26, empezando por los alcances 1 y 2."),
         [T("No VC em números, quanto falta para a meta de emissão líquida de CO2 por tonelada de 2030?", "In VC in numbers, how far are we from the 2030 net CO2 per tonne goal?", "En VC en números, ¿cuánto falta para la meta de emisión neta de CO2 por tonelada de 2030?")], "médio"),
    caso("churn-clientes", "bp-2026-04", T("Comercial", "Commercial", "Comercial"), T("Previsão de churn de clientes", "Customer churn prediction", "Predicción de churn de clientes"),
         T("A perda do cliente só é percebida depois que acontece; não há alerta antecipado.", "Customer loss is only noticed after it happens; there is no early warning.", "La pérdida del cliente solo se percibe después de que ocurre; no hay alerta anticipada."),
         T("Modelo com NPS, faturamento, chamados e visitas para indicar clientes em atenção, com ações de retenção.", "A model with NPS, billing, tickets and visits to flag customers at risk, with retention actions.", "Modelo con NPS, facturación, reclamos y visitas para indicar clientes en atención, con acciones de retención."),
         T("Discovery dos dados comerciais disponíveis.", "Discovery of the available commercial data.", "Discovery de los datos comerciales disponibles."),
         [T("Quais clientes tiveram queda de volume expedido nos últimos 3 meses?", "Which customers had a drop in shipped volume over the last 3 months?", "¿Qué clientes tuvieron caída del volumen despachado en los últimos 3 meses?")], "médio", tabelas=["fato_frete", "dim_cliente"]),
    caso("preco-frete", "bp-2026-04", AL, T("Impacto no preço do frete", "Impact on freight price", "Impacto en el precio del flete"),
         T("Quando muda o piso mínimo de frete, a análise do impacto na rentabilidade é manual e demora semanas.", "When the minimum freight floor changes, the profitability impact analysis is manual and takes weeks.", "Cuando cambia el piso mínimo de flete, el análisis del impacto en la rentabilidad es manual y tarda semanas."),
         T("Histórico de fretes no lakehouse e simulação do piso por rota, distância e volume.", "Freight history in the lakehouse and floor simulation by route, distance and volume.", "Histórico de fletes en el lakehouse y simulación del piso por ruta, distancia y volumen."),
         T("Definir o dono do caso entre Logística e Comercial.", "Define the case owner between Logistics and Commercial.", "Definir el responsable del caso entre Logística y Comercial."),
         [T("Quais rotas pagam frete abaixo do piso mínimo e quanto custaria ajustá-las?", "Which routes pay freight below the minimum floor and how much would adjusting them cost?", "¿Qué rutas pagan flete por debajo del piso mínimo y cuánto costaría ajustarlas?")], tabelas=["fato_frete"]),
    caso("consultor-virtual", "bp-2026-04", T("Industrial", "Industrial", "Industrial"), T("Consultor virtual industrial", "Industrial virtual advisor", "Consultor virtual industrial"),
         T("A manutenção 24/7 depende de manuais de centenas de páginas no SharePoint, com busca só por palavra-chave.", "24/7 maintenance depends on manuals of hundreds of pages in SharePoint, with keyword-only search.", "El mantenimiento 24/7 depende de manuales de cientos de páginas en SharePoint, con búsqueda solo por palabra clave."),
         T("Agente sobre manuais, áudios e vídeos, combinando o procedimento com o estoque de peças.", "An agent over manuals, audio and video, combining the procedure with spare-parts stock.", "Agente sobre manuales, audios y videos, combinando el procedimiento con el stock de repuestos."),
         T("Projeto em desenvolvimento pelo time industrial.", "Project under development by the industrial team.", "Proyecto en desarrollo por el equipo industrial."),
         [T("Use o SharePoint para resumir o procedimento de partida do forno no manual mais recente.", "Use SharePoint to summarize the kiln start-up procedure in the latest manual.", "Usa SharePoint para resumir el procedimiento de arranque del horno en el manual más reciente.")], "alto"),
    caso("fd-por-placa", "log-2026-09", AL, T("Fretes especiais (FDs) por placa", "Special freight (FD) by truck", "Fletes especiales (FD) por placa"),
         T("Com o piso mínimo, os FDs cresceram nas regionais, e o relatório mensal era montado juntando dados do SAP à mão.", "With the minimum floor, FDs grew in the regions, and the monthly report was built by joining SAP data by hand.", "Con el piso mínimo, los FD crecieron en las regionales y el informe mensual se armaba juntando datos de SAP a mano."),
         T("Regras de negócio (ensacado, CIF) no Genie, painel e app de acompanhamento.", "Business rules (bagged, CIF) in Genie, a dashboard and a follow-up app.", "Reglas de negocio (ensacado, CIF) en Genie, panel y app de seguimiento."),
         T("Levar as regras para o catálogo de produção.", "Move the rules to the production catalog.", "Llevar las reglas al catálogo de producción."),
         [T("Quantas cargas viraram frete especial por regional e por mês?", "How many loads became special freight by region and month?", "¿Cuántas cargas se volvieron flete especial por regional y por mes?"),
          T("Quais transportadoras concentram os fretes especiais?", "Which carriers concentrate special freight?", "¿Qué transportistas concentran los fletes especiales?")],
         beneficio=T("O relatório mensal de FDs, antes montado à mão juntando dados do SAP, passou a sair direto do Genie.", "The monthly FD report, once built by hand from SAP data, now comes straight from Genie.", "El informe mensual de FD, antes armado a mano con datos de SAP, ahora sale directo de Genie."), tabelas=["fato_frete"], validar=["1 a 1,5 semana para 1 hora"]),
    caso("granel-santa-helena", "log-2026-09", AL, T("Pendência de granel em Santa Helena", "Bulk backlog in Santa Helena", "Pendiente de granel en Santa Helena"),
         T("A pendência de granel subiu e não estava claro se a causa era o TMAC.", "The bulk backlog rose and it was unclear whether TMAC was the cause.", "El pendiente de granel subió y no estaba claro si la causa era el TMAC."),
         T("Perguntar ao Genie cruzando pendência, TMAC e demanda.", "Ask Genie crossing backlog, TMAC and demand.", "Preguntar a Genie cruzando pendiente, TMAC y demanda."),
         T("Acompanhar picos de demanda por semana.", "Track weekly demand peaks.", "Acompañar los picos de demanda por semana."),
         [T("O TMAC de Santa Helena subiu nos meses de maior pendência?", "Did Santa Helena's TMAC rise in the months with the largest backlog?", "¿Subió el TMAC de Santa Helena en los meses de mayor pendiente?")],
         beneficio=T("O Genie mostrou que a pendência vinha de picos de demanda, não do TMAC, com números mais precisos que o painel.", "Genie showed the backlog came from demand peaks, not TMAC, with more accurate numbers than the dashboard.", "Genie mostró que el pendiente venía de picos de demanda, no del TMAC, con números más precisos que el panel."), tabelas=["fato_tmac"]),
    caso("sazonalidade-frete", "log-2026-09", AL, T("Sazonalidade do frete", "Freight seasonality", "Estacionalidad del flete"),
         T("Na safra de grãos, a frota é disputada e o frete de cimento sobe, com Cuiabá como fábrica mais crítica.", "During the grain harvest, trucks are in demand and cement freight rises, with Cuiabá as the most critical plant.", "En la cosecha de granos, la flota es disputada y el flete de cemento sube, con Cuiabá como la fábrica más crítica."),
         T("App de sazonalidade e simulador com ranking de fábricas.", "A seasonality app and a simulator ranking plants.", "App de estacionalidad y simulador con ranking de fábricas."),
         T("Usar o simulador no planejamento da próxima safra.", "Use the simulator to plan the next harvest.", "Usar el simulador en la planificación de la próxima cosecha."),
         [T("Como o frete por tonelada variou por mês em cada fábrica?", "How did freight per tonne vary by month at each plant?", "¿Cómo varió el flete por tonelada por mes en cada fábrica?")], tabelas=["fato_frete"]),
    caso("tmac-laranjeiras", "log-2026-09", AL, T("TMAC em Laranjeiras", "TMAC at Laranjeiras", "TMAC en Laranjeiras"),
         T("O tempo de atendimento de caminhões em Laranjeiras subiu muito ao longo de 2026 e a fila virou rotina.", "Truck turnaround at Laranjeiras rose sharply during 2026 and queues became routine.", "El tiempo de atención de camiones en Laranjeiras subió mucho durante 2026 y la fila se volvió rutina."),
         T("Medir o custo da espera e acompanhar a meta de 2h15 com o Genie.", "Measure the cost of waiting and track the 2h15 goal with Genie.", "Medir el costo de la espera y acompañar la meta de 2h15 con Genie."),
         T("Validar a metodologia de custo com o time.", "Validate the cost methodology with the team.", "Validar la metodología de costo con el equipo."),
         [T("Qual o TMAC médio por semana em Laranjeiras e quantos dias ficaram acima de 2h15?", "What is the weekly average TMAC at Laranjeiras and how many days were above 2h15?", "¿Cuál es el TMAC promedio por semana en Laranjeiras y cuántos días quedaron por encima de 2h15?")],
         beneficio=T("Mostra quanto custa a espera dos caminhões, a partir dos dados de TMAC.", "Shows how much truck waiting costs, based on TMAC data.", "Muestra cuánto cuesta la espera de los camiones, a partir de los datos de TMAC."), tabelas=["fato_tmac"], validar=["R$ 14,17 milhões", "2h para 7 a 8h"]),
    caso("empilhadeiras", "log-2026-09", T("Eficiência Logística", "Logistics Efficiency", "Eficiencia Logística"), T("Monitor de indisponibilidade de empilhadeiras", "Forklift downtime monitor", "Monitor de indisponibilidad de montacargas"),
         T("As 256 empilhadeiras locadas têm meta contratual de 96% de disponibilidade, mas as paradas eram controladas em planilhas e as multas quase não eram cobradas.", "The 256 leased forklifts have a 96% contractual availability goal, but downtime was tracked in spreadsheets and penalties were barely charged.", "Los 256 montacargas alquilados tienen meta contractual de 96% de disponibilidad, pero las paradas se controlaban en planillas y las multas casi no se cobraban."),
         T("App no Databricks Apps com abertura de ocorrências, máquina reserva, SLA, validação do reparo pelo fornecedor, indicadores e auditoria, sobre tabelas Delta no Unity Catalog.", "An app on Databricks Apps with incident opening, backup machine, SLA, supplier repair validation, indicators and audit, on Delta tables in Unity Catalog.", "App en Databricks Apps con apertura de incidencias, máquina de respaldo, SLA, validación de la reparación por el proveedor, indicadores y auditoría, sobre tablas Delta en Unity Catalog."),
         T("Em produção desde novembro de 2026; próximo passo é liberar o controle de usuários por unidade.", "In production since November 2026; next step is enabling user control by unit.", "En producción desde noviembre de 2026; el próximo paso es habilitar el control de usuarios por unidad."),
         [T("Quais empilhadeiras ficaram abaixo de 96% de disponibilidade e qual a multa estimada por locadora?", "Which forklifts fell below 96% availability and what is the estimated penalty by rental company?", "¿Qué montacargas quedaron por debajo del 96% y cuál es la multa estimada por empresa de alquiler?"),
          T("Qual unidade tem a menor disponibilidade média de empilhadeiras?", "Which unit has the lowest average forklift availability?", "¿Qué unidad tiene la menor disponibilidad promedio de montacargas?")], "médio",
         beneficio=T("As paradas passaram a ser registradas no app, com SLA, máquina reserva e base para cobrar as multas do contrato.", "Downtime is now recorded in the app, with SLA, backup machine and a basis to charge contract penalties.", "Las paradas ahora se registran en la app, con SLA, máquina de respaldo y base para cobrar las multas del contrato."),
         tabelas=["fato_empilhadeiras"], validar=["R$ 65 mil para R$ 500 mil", "R$ 6 milhões por ano"], selo=T("Em produção", "In production", "En producción")),
    caso("agendamento-fob", "log-2026-09", AL, T("Agendamento FOB com reserva de estoque", "FOB scheduling with stock reservation", "Agendamiento FOB con reserva de stock"),
         T("O cliente FOB agenda a retirada sem saber se haverá produto, e o caminhão espera.", "The FOB customer schedules pick-up without knowing if there will be product, and the truck waits.", "El cliente FOB agenda el retiro sin saber si habrá producto, y el camión espera."),
         T("App em que o motorista agenda e o estoque fica reservado (ATP).", "An app where the driver schedules and stock is reserved (ATP).", "App en la que el conductor agenda y el stock queda reservado (ATP)."),
         T("Protótipo para validar com uma unidade.", "Prototype to validate with one unit.", "Prototipo para validar con una unidad."),
         [T("Quantas cargas FOB tivemos por fábrica no último mês?", "How many FOB loads did we have per plant last month?", "¿Cuántas cargas FOB tuvimos por fábrica el último mes?")], tabelas=["fato_frete"]),
    caso("custo-margem-frete", "log-2026-09", AL, T("Custo e margem de frete", "Freight cost and margin", "Costo y margen de flete"),
         T("Saber onde o frete pesa mais no custo entregue.", "Knowing where freight weighs most on delivered cost.", "Saber dónde pesa más el flete en el costo entregado."),
         T("Custo por rota em R$/t, comparação com o piso e frete como % do custo entregue.", "Cost per route in R$/t, comparison with the floor and freight as a % of delivered cost.", "Costo por ruta en R$/t, comparación con el piso y flete como % del costo entregado."),
         T("Ligar as tabelas reais de frete ao catálogo do desafio.", "Connect the real freight tables to the challenge catalog.", "Conectar las tablas reales de flete al catálogo del desafío."),
         [T("Qual o custo de frete por tonelada por rota e onde ficou acima do piso mínimo?", "What is the freight cost per tonne by route and where was it above the minimum floor?", "¿Cuál es el costo de flete por tonelada por ruta y dónde quedó por encima del piso mínimo?")], origem="sugerido", tabelas=["fato_frete"]),
    caso("malha-rotas", "log-2026-09", AL, T("Malha, rotas e distribuição", "Network, routes and distribution", "Red, rutas y distribución"),
         T("Entender as rotas de maior volume e custo e o frete de retorno vazio.", "Understanding the highest-volume and highest-cost routes and empty-return freight.", "Entender las rutas de mayor volumen y costo y el flete de retorno vacío."),
         T("Top rotas, volume por fábrica e CD e participação do retorno vazio.", "Top routes, volume by plant and DC and share of empty returns.", "Top rutas, volumen por fábrica y CD y participación del retorno vacío."),
         T("Priorizar rotas com mais retorno vazio.", "Prioritize routes with more empty returns.", "Priorizar las rutas con más retorno vacío."),
         [T("Quais rotas têm o maior percentual de retorno vazio?", "Which routes have the highest share of empty returns?", "¿Qué rutas tienen el mayor porcentaje de retorno vacío?")], origem="sugerido", tabelas=["fato_frete"]),
    caso("otif", "log-2026-09", AL, T("Nível de serviço (OTIF)", "Service level (OTIF)", "Nivel de servicio (OTIF)"),
         T("Saber quais clientes e regionais recebem fora do prazo e por quê.", "Knowing which customers and regions receive late and why.", "Saber qué clientes y regionales reciben fuera de plazo y por qué."),
         T("OTIF por regional e cliente, com as causas de atraso.", "OTIF by region and customer, with delay causes.", "OTIF por regional y cliente, con las causas de atraso."),
         T("Combinar a meta de OTIF por regional.", "Agree on the OTIF goal by region.", "Acordar la meta de OTIF por regional."),
         [T("Qual o OTIF por regional e quais as principais causas de atraso?", "What is OTIF by region and what are the main delay causes?", "¿Cuál es el OTIF por regional y cuáles son las principales causas de atraso?")], origem="sugerido", tabelas=["fato_otif"]),
    caso("transportadoras-mix", "log-2026-09", AL, T("Transportadoras e mix", "Carriers and mix", "Transportistas y mix"),
         T("Comparar a participação e o desempenho de cada transportadora.", "Comparing each carrier's share and performance.", "Comparar la participación y el desempeño de cada transportista."),
         T("Participação no volume e no custo e desempenho de prazo por parceiro.", "Share of volume and cost and on-time performance by partner.", "Participación en el volumen y en el costo y desempeño de plazo por socio."),
         T("Usar no próximo ciclo de negociação com as transportadoras.", "Use it in the next negotiation cycle with carriers.", "Usarlo en el próximo ciclo de negociación con los transportistas."),
         [T("Qual a participação de cada transportadora no volume, no custo e no OTIF?", "What is each carrier's share of volume, cost and OTIF?", "¿Cuál es la participación de cada transportista en el volumen, el costo y el OTIF?")], origem="sugerido", tabelas=["fato_frete", "fato_otif"]),
]


def casos(schema_log):
    cs = []
    for c in CASOS:
        x = dict(c); x["tabelas"] = [f"{schema_log}.{t}" for t in c["tabelas"]]; cs.append(x)
    return {"_sobre": "Casos dos workshops Votorantim Cimentos + Databricks de 2026 (BPs de TI em 09/04 e Logística em 24/09). 'fonte' e 'numeros_a_validar' são internos (o app não mostra).",
            "workshops": WS, "casos": cs, "resumo": {"pessoas": 45, "participacoes": 45}}


def gravar(nome, obj):
    with open(os.path.join(AQUI, nome), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)


gravar("areas.json", areas("vc_workshops", lambda s: f"vc_workshops.{s}", lambda n: f"vc_workshops.planilhas_{ident(n)}" if n else "vc_workshops.planilhas_outras"))
gravar("areas-fevm.json", areas("process_discovery_catalog", lambda s: "process_discovery_catalog.ws_vc_logistica", lambda n: "process_discovery_catalog.ws_planilhas"))
gravar("casos.json", casos("vc_workshops.logistica"))
gravar("casos-fevm.json", casos("process_discovery_catalog.ws_vc_logistica"))
print("ok", len(AREAS), "áreas,", len(CASOS), "casos")
