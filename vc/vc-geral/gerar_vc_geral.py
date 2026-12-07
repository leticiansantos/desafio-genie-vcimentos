"""Catálogo "VC em números" (schema vc_geral) com informações PÚBLICAS e oficiais da Votorantim Cimentos, das mais recentes
publicadas no RI (ri.votorantimcimentos.com.br, Central de downloads), para quem ainda não tem dados de área no lake.

Fontes (em vc/vc-geral/fontes/, com a data de publicação no nome):
- Resultados Financeiros VCSA 3T26 (Excel, 12/11/2026): séries trimestrais consolidadas, lidas direto da planilha.
- Earnings Release 3T26 (12/11/2026): volumes, resultados por região (VCBR, VCNA, VCEA, VCLatam) e destaques.
- Relatório Integrado 2025 (18/03/2026): presença, capacidade, instalações, pessoas e metas ESG 2030.

Uso: python3 gerar_vc_geral.py <catalogo.schema> > vc-geral.sql   (precisa de openpyxl para ler o Excel)
Quando sair um trimestre novo: baixe o Excel e o release novos para fontes/, ajuste ARQ_EXCEL e REGIOES e gere de novo.
"""
import datetime, os, sys

FQ = sys.argv[1] if len(sys.argv) > 1 else "vc_workshops.vc_geral"
AQUI = os.path.dirname(os.path.abspath(__file__))
ARQ_EXCEL = os.path.join(AQUI, "fontes", "2026-11-12_resultados-financeiros-VCSA-3T26.xlsx")
F_XLS = "Resultados Financeiros VCSA 3T26 (Excel, RI, 12/11/2026)"
F_ER = "Earnings Release 3T26 (RI, 12/11/2026)"
F_RI = "Relatório Integrado 2025 (RI, 18/03/2026)"
q = lambda v: "NULL" if v is None else (repr(round(v, 4)) if isinstance(v, float) else str(v) if isinstance(v, int) else "'" + str(v).replace("'", "''") + "'")
out = [f"CREATE SCHEMA IF NOT EXISTS {FQ} COMMENT {q('VC em números: dados públicos e oficiais da Votorantim Cimentos (RI: resultados 3T26 e Relatório Integrado 2025) e o glossário das áreas do Desafio Genie.')}"]


def tabela(nome, com, cols, linhas):
    out.append(f"CREATE OR REPLACE TABLE {FQ}.{nome} ({', '.join(f'{c} {t} COMMENT {q(d)}' for c, t, d in cols)}) COMMENT {q(com)}")
    out.append(f"INSERT INTO {FQ}.{nome} VALUES " + ", ".join("(" + ", ".join(q(v) for v in l) + ")" for l in linhas))


# ---------- 1. Consolidated quarterly series from the official Excel (values in R$ million, year to date) ----------
def series_excel():
    import openpyxl
    ws = openpyxl.load_workbook(ARQ_EXCEL, data_only=True)["EBITDA"]
    datas = {i: c.value for i, c in enumerate(ws[6]) if isinstance(c.value, datetime.datetime)}
    linhas = {}
    for row in ws.iter_rows(min_row=7, values_only=True):
        rotulo = next((c.strip() for c in row[:3] if isinstance(c, str) and c.strip()), None)
        if rotulo in ("Receita de contratos com clientes", "EBITDA ajustado", "Adições do imobilizado e intangível (CAPEX)", "Dívida líquida"):
            linhas[rotulo] = {datas[i]: v for i, v in enumerate(row) if i in datas and isinstance(v, (int, float)) and v != 0}
    return linhas


def trimestre(d):
    return f"{(d.month - 1) // 3 + 1}T{str(d.year)[2:]}"


serie = series_excel()
tri = []
ordem = 0
for d in sorted(serie["Receita de contratos com clientes"]):
    if d.year < 2025:
        continue
    ordem += 1
    ant = datetime.datetime(d.year, d.month - 3, 30 if d.month - 3 in (6, 9) else 31) if d.month > 3 else None
    acum = lambda k: serie[k].get(d)
    isolado = lambda k: (serie[k][d] - serie[k].get(ant, 0)) if ant else serie[k][d]
    rec, ebt, cap = isolado("Receita de contratos com clientes"), isolado("EBITDA ajustado"), isolado("Adições do imobilizado e intangível (CAPEX)")
    t = trimestre(d)
    tri += [(t, ordem, "Consolidado", "Receita líquida", "R$ milhões", float(rec), F_XLS),
            (t, ordem, "Consolidado", "EBITDA ajustado", "R$ milhões", float(ebt), F_XLS),
            (t, ordem, "Consolidado", "Margem EBITDA ajustada", "%", round(100.0 * ebt / rec, 1), F_XLS),
            (t, ordem, "Consolidado", "CAPEX", "R$ milhões", float(cap), F_XLS),
            (t, ordem, "Consolidado", "Dívida líquida (fim do trimestre)", "R$ milhões", float(serie["Dívida líquida"][d]), F_XLS)]
    if d.month == 12:  # full year (year to date at December)
        tri.append((f"Ano {d.year}", ordem, "Consolidado", "Receita líquida (ano)", "R$ milhões", float(acum("Receita de contratos com clientes")), F_XLS))
        tri.append((f"Ano {d.year}", ordem, "Consolidado", "EBITDA ajustado (ano)", "R$ milhões", float(acum("EBITDA ajustado")), F_XLS))

# ---------- 2. Results by region (Earnings Release 3T26, R$ million) ----------
REGIOES = [  # (segmento, receita 3T26, receita 3T25, EBITDA 3T26, EBITDA 3T25, receita 9M26, receita 9M25, EBITDA 9M26, EBITDA 9M25)
    ("Consolidado", 8480, 8678, 2150, 2415, 22981, 21749, 4845, 4781),
    ("Brasil (VCBR)", 4198, 4064, 828, 927, 12089, 10688, 2173, 1909),
    ("América do Norte (VCNA)", 2656, 2817, 807, 930, 6050, 6447, 1215, 1522),
    ("Europa e Ásia (VCEA)", 1278, 1255, 438, 447, 3520, 3293, 1211, 1081),
    ("América Latina (VCLatam)", 247, 334, 49, 81, 826, 852, 204, 181),
]
reg = []
for s, r3, r3a, e3, e3a, r9, r9a, e9, e9a in REGIOES:
    # The consolidated quarters already come from the Excel; the release adds the regions and the year-to-date totals.
    if s != "Consolidado":
        reg += [("3T26", 7, s, "Receita líquida", "R$ milhões", r3, F_ER), ("3T25", 3, s, "Receita líquida", "R$ milhões", r3a, F_ER),
                ("3T26", 7, s, "EBITDA ajustado", "R$ milhões", e3, F_ER), ("3T25", 3, s, "EBITDA ajustado", "R$ milhões", e3a, F_ER)]
    reg += [("9M26", 7, s, "Receita líquida", "R$ milhões", r9, F_ER), ("9M25", 3, s, "Receita líquida", "R$ milhões", r9a, F_ER),
            ("9M26", 7, s, "EBITDA ajustado", "R$ milhões", e9, F_ER), ("9M25", 3, s, "EBITDA ajustado", "R$ milhões", e9a, F_ER)]
reg += [("3T26", 7, "Consolidado", "Volume de vendas de cimento", "milhões de toneladas", 10.7, F_ER), ("3T25", 3, "Consolidado", "Volume de vendas de cimento", "milhões de toneladas", 10.6, F_ER),
        ("9M26", 7, "Consolidado", "Volume de vendas de cimento", "milhões de toneladas", 28.6, F_ER), ("9M25", 3, "Consolidado", "Volume de vendas de cimento", "milhões de toneladas", 27.6, F_ER),
        ("3T26", 7, "Consolidado", "Alavancagem (dívida líquida / EBITDA ajustado)", "vezes", 1.71, F_ER), ("3T25", 3, "Consolidado", "Alavancagem (dívida líquida / EBITDA ajustado)", "vezes", 1.78, F_ER),
        ("3T26", 7, "Consolidado", "Lucro líquido", "R$ milhões", 833, F_ER), ("3T25", 3, "Consolidado", "Lucro líquido", "R$ milhões", 967, F_ER),
        ("3T26", 7, "Consolidado", "Caixa e aplicações financeiras", "R$ milhões", 4900, F_ER),
        ("3T26", 7, "Consolidado", "Endividamento bruto", "R$ milhões", 15300, F_ER),
        ("3T26", 7, "Brasil (VCBR)", "Mercado brasileiro de cimento (vendas, SNIC)", "milhões de toneladas", 18.1, F_ER),
        ("9M26", 7, "Brasil (VCBR)", "Mercado brasileiro de cimento (vendas, SNIC)", "milhões de toneladas", 50.8, F_ER)]
SIGLA = {"Consolidado": "VC", "Brasil (VCBR)": "VCBR", "América do Norte (VCNA)": "VCNA", "Europa e Ásia (VCEA)": "VCEA", "América Latina (VCLatam)": "VCLatam"}
linhas_tri = [(p, o, s, SIGLA[s], i, u, v, f) for p, o, s, i, u, v, f in tri + reg]
tabela("indicadores_trimestrais", "Indicadores trimestrais e acumulados da Votorantim Cimentos (consolidado e por região). Valores em reais nominais; o release também informa variações em moeda local. Fontes: " + F_XLS + "; " + F_ER + ".",
       [("periodo", "STRING", "Trimestre (1T25 ... 3T26), acumulado (9M25, 9M26) ou ano"), ("ordem", "INT", "Ordem cronológica para gráficos"),
        ("segmento", "STRING", "Consolidado ou região, por extenso"), ("sigla", "STRING", "Sigla do segmento: VC (consolidado), VCBR, VCNA, VCEA ou VCLatam. Use esta coluna para filtrar regiões."),
        ("indicador", "STRING", "Nome do indicador, em português: Receita líquida, EBITDA ajustado, Margem EBITDA ajustada, CAPEX, Dívida líquida, Volume de vendas de cimento, Lucro líquido, Alavancagem..."),
        ("unidade", "STRING", "Unidade do valor"), ("valor", "DOUBLE", "Valor do indicador"), ("fonte", "STRING", "Documento oficial e data de publicação")],
       linhas_tri)

# ---------- 3. Footprint (Integrated Report 2025) ----------
tabela("operacoes_por_regiao", "Presença da Votorantim Cimentos por região em 2025: países, capacidade de cimento e instalações. Fonte: " + F_RI + ".",
       [("regiao", "STRING", "Região de negócio"), ("sigla", "STRING", "Sigla usada nos resultados"), ("paises", "STRING", "Países da região"),
        ("capacidade_cimento_mt_ano", "DOUBLE", "Capacidade instalada de cimento, milhões de t por ano"), ("fabricas_cimento_integradas", "INT", "Fábricas de cimento integradas"),
        ("instalacoes_total", "INT", "Total de instalações (cimento, moagem, concreto, agregados, CDs, argamassa etc.)"), ("detalhe", "STRING", "Capacidade por país e observações"), ("fonte", "STRING", "Fonte")],
       [("Brasil", "VCBR", "Brasil", 34.0, 16, 158, "Brasil: 34 Mt. Inclui 57 centros de distribuição e 43 centrais de concreto.", F_RI),
        ("América do Norte", "VCNA", "Canadá, Estados Unidos", 8.0, 4, 117, "Canadá: 4 Mt; Estados Unidos: 3 Mt (arredondado no relatório).", F_RI),
        ("Europa e Ásia", "VCEA", "Espanha, Turquia", 11.0, 8, 76, "Espanha: 6 Mt; Turquia: 5 Mt.", F_RI),
        ("América Latina", "VCLatam", "Argentina, Bolívia, Uruguai", 2.0, 2, None, "Bolívia: 1 Mt; Uruguai: 1 Mt.", F_RI),
        ("Internacional", "VCI", "Luxemburgo", None, None, None, "Votorantim Cimentos Internacional (holding).", F_RI),
        ("Total", "VC", "9 países", 54.0, None, None, "13.987 empregados diretos em 2025; 89 anos de operação.", F_RI)])

# ---------- 4. Annual highlights and ESG goals ----------
tabela("indicadores_anuais", "Destaques anuais de 2025 da Votorantim Cimentos. Fonte: " + F_RI + ".",
       [("ano", "INT", "Ano"), ("indicador", "STRING", "Indicador"), ("unidade", "STRING", "Unidade"), ("valor", "DOUBLE", "Valor"), ("fonte", "STRING", "Fonte")],
       [(2025, "Receita líquida", "R$ bilhões", 29.4, F_RI), (2025, "EBITDA ajustado", "R$ bilhões", 7.0, F_RI), (2025, "Lucro líquido", "R$ bilhões", 3.2, F_RI),
        (2025, "CAPEX", "R$ bilhões", 3.7, F_RI), (2025, "Alavancagem", "vezes", 1.63, F_RI), (2025, "Volume de cimento vendido", "milhões de toneladas", 37.0, F_RI),
        (2025, "Concreto vendido", "milhões de m3", 8.0, F_RI), (2025, "Empregados diretos", "pessoas", 13987, F_RI),
        (2025, "Mulheres em posições de liderança", "%", 26.0, F_RI), (2025, "Horas de treinamento", "horas", 323426, F_RI),
        (2025, "Investimento social externo", "R$ milhões", 19.5, F_RI), (2025, "Compras com fornecedores locais", "%", 52.0, F_RI)])
tabela("metas_esg", "Compromissos de Sustentabilidade 2030 da Votorantim Cimentos: resultado de 2025 e meta. Fonte: " + F_RI + ".",
       [("indicador", "STRING", "Indicador"), ("unidade", "STRING", "Unidade"), ("resultado_2025", "DOUBLE", "Resultado em 2025"), ("meta_2030", "DOUBLE", "Meta para 2030"), ("fonte", "STRING", "Fonte")],
       [("Emissão líquida de CO2 por tonelada de cimentício", "kg CO2/t", 552, 475, F_RI), ("Substituição térmica (coprocessamento)", "%", 32.3, 53, F_RI),
        ("Fator clínquer no cimento", "%", 72.5, 68, F_RI), ("Energia elétrica renovável", "%", 36.2, 45, F_RI),
        ("Material particulado", "g/t de clínquer", 36, 30, F_RI), ("Emissão de SOx", "g/t de clínquer", 533, 490, F_RI),
        ("Emissão de NOx", "g/t de clínquer", 1396, 1400, F_RI), ("Concreto reciclado retornado", "%", 82.9, 70, F_RI)])
tabela("destaques_estrategicos", "Destaques estratégicos do 3T26 da Votorantim Cimentos. Fonte: " + F_ER + ".",
       [("periodo", "STRING", "Período"), ("tema", "STRING", "Tema"), ("destaque", "STRING", "O que foi divulgado"), ("fonte", "STRING", "Fonte")],
       [("3T26", "Competitividade", "Novas moagens em Edealina (GO), Nobres (MT) e Laranjeiras (SE) e debottleneck do forno de Xambioá (TO) acima das expectativas; R$ 3,3 bilhões anunciados do plano de R$ 5 bilhões (2024 a 2028).", F_ER),
        ("3T26", "Finanças", "Alavancagem reduzida para 1,71x; caixa de R$ 4,9 bilhões; prazo médio da dívida de 6,3 anos.", F_ER),
        ("3T26", "América do Norte", "Novo moinho de cimento em Bowmanville (Canadá) e sistema de baterias (BESS) de 50 MWh na mesma unidade.", F_ER),
        ("3T26", "Descarbonização", "Teste com injeção de hidrogênio e oxigênio no forno de Alconera (Espanha), mirando mais de 90% de substituição térmica; subvenção de R$ 707 milhões na Espanha para captura de carbono.", F_ER),
        ("3T26", "Inovação", "Lançamento do CEMFAST no Brasil: libera vias para tráfego pesado em até 5 horas (antes até 5 dias).", F_ER),
        ("3T26", "Logística e clientes", "Novo centro de distribuição em Brasília (DF) e retomada de central Engemix em São José dos Campos (SP).", F_ER),
        ("Out e nov 2026", "Financiamento", "Contrato com o IFC de USD 70 milhões para a modernização de Salto de Pirapora (SP) e empréstimo de USD 150 milhões (Lei 4.131).", F_ER),
        ("Nov 2026", "ESG", "Rating MSCI ESG confirmado em BBB.", F_ER)])

# ---------- 5. Glossary of the challenge areas ----------
tabela("glossario_areas", "Áreas do Desafio Genie da Votorantim Cimentos: o que fazem e exemplos de perguntas. Conteúdo do programa (não é dado financeiro).",
       [("area", "STRING", "Área"), ("o_que_faz", "STRING", "Resumo da área"), ("exemplos_de_perguntas", "STRING", "Perguntas que a área pode fazer ao Genie"), ("dados_no_lake", "STRING", "Onde estão os dados da área")],
       [("Logística", "Planejamento e execução de transporte de cimento e insumos, fretes, TMAC e pátio nas fábricas e CDs.", "Custo de frete por rota (R$/t); OTIF por regional; TMAC por fábrica; disponibilidade de empilhadeiras.", "Catálogo do workshop de Logística (24/09/2026)."),
        ("Comercial", "Vendas, preços, clientes e canais.", "Clientes com queda de volume; churn em risco; mix por canal.", "A combinar com a VC Digital."),
        ("Industrial", "Fábricas, fornos, moagens, manutenção e qualidade.", "Disponibilidade de equipamentos; consumo térmico; paradas.", "A combinar com a VC Digital."),
        ("ESG e Sustentabilidade", "Emissões, coprocessamento, água, biodiversidade e reporte IFRS S1/S2.", "Emissão de CO2 por tonelada por unidade; substituição térmica por fábrica.", "Dados públicos no VC em números; demais a combinar."),
        ("Suprimentos", "Compras, contratos e fornecedores.", "Gasto por categoria; fornecedores com mais desvios de prazo.", "A combinar com a VC Digital."),
        ("Pessoas e RH", "Pessoas, treinamento e desenvolvimento.", "Horas de treinamento por área; diversidade em liderança.", "A combinar com a VC Digital."),
        ("Finanças e Controladoria", "Resultados, orçamento, custos e investimentos.", "Receita e EBITDA por região; variação contra o orçado.", "Dados públicos no VC em números; demais a combinar."),
        ("TI e Business Partners", "Parceiros de negócio de TI, projetos e plataformas de dados.", "Quais casos do workshop avançaram; quais dados cada área já tem no lake.", "Catálogo corporativo (VC Digital)."),
        ("VCNA", "Operações nos Estados Unidos e no Canadá.", "Receita e EBITDA da VCNA por trimestre; capacidade por país.", "Dados públicos no VC em números."),
        ("VCEA", "Operações na Espanha e na Turquia.", "Receita e EBITDA da VCEA; coprocessamento na Espanha.", "Dados públicos no VC em números.")])

print(";\n".join(out) + ";")
