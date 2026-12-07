"""Dados SINTÉTICOS de Logística para testar o Desafio Genie VCimentos fora do cliente (FEVM). Nada aqui é dado da VC.

Cobrem os cenários pedidos no workshop de Logística (24/09/2026): custo e margem de frete, malha e rotas, nível de serviço
(OTIF), transportadoras e mix, TMAC nas fábricas e indisponibilidade de empilhadeiras locadas.
Uso: python3 -I scripts/gerar_logistica_sintetica.py <catalogo.schema> > logistica.sql   (semente fixa: sempre os mesmos dados)
"""
import datetime, random, sys

FQ = sys.argv[1] if len(sys.argv) > 1 else "process_discovery_catalog.ws_vc_logistica"
R = random.Random(2027)
q = lambda v: "NULL" if v is None else (repr(round(v, 2)) if isinstance(v, float) else str(v) if isinstance(v, int) else "'" + str(v).replace("'", "''") + "'")
out = [f"CREATE SCHEMA IF NOT EXISTS {FQ} COMMENT 'SINTÉTICO. Logística de uma cimenteira fictícia para o Desafio Genie (não são dados da VC).'"]


def tabela(nome, com, cols, linhas):
    out.append(f"CREATE OR REPLACE TABLE {FQ}.{nome} ({', '.join(f'{c} {t} COMMENT {q(d)}' for c, t, d in cols)}) COMMENT {q('SINTÉTICO. ' + com)}")
    for i in range(0, len(linhas), 400):
        out.append(f"INSERT INTO {FQ}.{nome} VALUES " + ", ".join("(" + ", ".join(q(v) for v in l) + ")" for l in linhas[i:i + 400]))


FABRICAS = [("Fábrica Laranjeiras", "Nordeste", "SE", "Fábrica"), ("Fábrica Sobral", "Nordeste", "CE", "Fábrica"), ("Fábrica Santa Helena", "Sudeste", "SP", "Fábrica"),
            ("Fábrica Salto de Pirapora", "Sudeste", "SP", "Fábrica"), ("Fábrica Cuiabá", "Centro-Oeste", "MT", "Fábrica"), ("Fábrica Nobres", "Centro-Oeste", "MT", "Fábrica"),
            ("Fábrica Rio Branco do Sul", "Sul", "PR", "Fábrica"), ("CD Brasília", "Centro-Oeste", "DF", "Centro de distribuição"), ("CD Campinas", "Sudeste", "SP", "Centro de distribuição"),
            ("CD Recife", "Nordeste", "PE", "Centro de distribuição")]
TRANSP = ["Transportadora Alfa", "Transportadora Beta", "Transportadora Gama", "Transportadora Delta", "Transportadora Ômega", "Frota dedicada"]
SEG = ["Revenda", "Concreteira", "Construtora", "Indústria de pré-moldados", "Varejo de construção"]
CIDADES = {"Nordeste": ["Aracaju", "Fortaleza", "Recife", "Salvador", "Maceió"], "Sudeste": ["São Paulo", "Campinas", "Sorocaba", "Ribeirão Preto", "Belo Horizonte"],
           "Centro-Oeste": ["Cuiabá", "Brasília", "Goiânia", "Rondonópolis", "Campo Grande"], "Sul": ["Curitiba", "Ponta Grossa", "Joinville", "Londrina", "Maringá"]}
clientes = [(f"Cliente {i:03d}", R.choice(SEG), R.choice(list(CIDADES))) for i in range(1, 81)]
tabela("dim_fabrica", "Fábricas e centros de distribuição.", [("unidade", "STRING", "Fábrica ou CD"), ("regional", "STRING", "Regional"), ("uf", "STRING", "UF"), ("tipo", "STRING", "Fábrica ou Centro de distribuição")], FABRICAS)
tabela("dim_cliente", "Clientes.", [("cliente", "STRING", "Cliente"), ("segmento", "STRING", "Segmento"), ("regional", "STRING", "Regional do cliente")], clientes)
tabela("dim_transportadora", "Transportadoras.", [("transportadora", "STRING", "Transportadora"), ("tipo", "STRING", "Terceira ou frota dedicada")], [(t, "Frota dedicada" if t == "Frota dedicada" else "Terceira") for t in TRANSP])

ini = datetime.date(2026, 5, 1)
fretes, otif = [], []
for d in range(214):  # May to November 2026
    dia = ini + datetime.timedelta(days=d)
    safra = 1.18 if dia.month in (5, 6, 7) else 1.0  # grain harvest competes for trucks: freight goes up
    for _ in range(14):
        fab = R.choice([f for f in FABRICAS if f[3] == "Fábrica"])
        cli = R.choice(clientes)
        km = R.randint(60, 900) if cli[2] == fab[1] else R.randint(500, 1800)
        prod = R.choice(["Ensacado", "Granel", "Granel", "Ensacado"])
        ton = round(R.uniform(28, 40) if prod == "Granel" else R.uniform(20, 32), 1)
        piso = round(0.19 * km + 18, 2)  # minimum freight floor R$/t
        rs_t = round(piso * R.uniform(0.92, 1.35) * safra * (1.25 if fab[0] == "Fábrica Cuiabá" else 1.0), 2)
        tr = R.choices(TRANSP, weights=[30, 22, 18, 12, 8, 10])[0]
        prazo = R.random() > (0.24 if tr in ("Transportadora Delta", "Transportadora Ômega") else 0.09)
        fretes.append((str(dia), fab[0], fab[1], cli[0], cli[2], tr, R.choice(["CIF", "CIF", "FOB"]), prod, ton, km, rs_t, piso, round(rs_t * ton, 2),
                       R.random() < 0.31, "Frete especial" if rs_t > piso * 1.25 else "Normal"))
        otif.append((str(dia), fab[1], cli[0], tr, 1, 1 if prazo else 0, 1 if R.random() > 0.04 else 0,
                     None if prazo else R.choice(["Fila na fábrica (TMAC)", "Falta de caminhão", "Chuva", "Agendamento do cliente", "Falha de carregamento"])))
tabela("fato_frete", "Cada carga expedida, com custo de frete, piso mínimo e indicação de frete especial (FD).",
       [("data", "DATE", "Data da expedição"), ("unidade_origem", "STRING", "Fábrica de origem"), ("regional_origem", "STRING", "Regional da origem"), ("cliente", "STRING", "Cliente"),
        ("regional_destino", "STRING", "Regional do cliente"), ("transportadora", "STRING", "Transportadora"), ("modalidade", "STRING", "CIF ou FOB"), ("produto", "STRING", "Ensacado ou granel"),
        ("toneladas", "DOUBLE", "Toneladas expedidas"), ("km", "INT", "Distância da rota"), ("frete_rs_t", "DOUBLE", "Frete pago em R$ por tonelada"),
        ("piso_minimo_rs_t", "DOUBLE", "Piso mínimo de frete em R$ por tonelada"), ("frete_total_rs", "DOUBLE", "Frete total em R$"),
        ("retorno_vazio", "BOOLEAN", "O caminhão voltou vazio"), ("tipo_frete", "STRING", "Normal ou Frete especial (FD, acima de 25% do piso)")], fretes)
tabela("fato_otif", "Entregas: no prazo (on time) e completas (in full), com a causa do atraso.",
       [("data", "DATE", "Data da entrega"), ("regional", "STRING", "Regional"), ("cliente", "STRING", "Cliente"), ("transportadora", "STRING", "Transportadora"),
        ("entregas", "INT", "Entregas (1 por linha)"), ("no_prazo", "INT", "1 se no prazo"), ("completa", "INT", "1 se completa"), ("causa_atraso", "STRING", "Causa do atraso, quando houve")], otif)

tmac = []
for d in range(214):
    dia = ini + datetime.timedelta(days=d)
    for f in [f for f in FABRICAS if f[3] == "Fábrica"]:
        base = 2.1 + (min(d, 150) / 150 * 5.4 if f[0] == "Fábrica Laranjeiras" else 0) + (1.0 if f[0] == "Fábrica Santa Helena" and dia.month in (8, 9) else 0)
        tmac.append((str(dia), f[0], f[1], R.randint(40, 160), round(max(0.8, R.gauss(base, 0.5)), 2)))
tabela("fato_tmac", "Tempo médio de atendimento de caminhões na fábrica (TMAC), por dia.",
       [("data", "DATE", "Dia"), ("fabrica", "STRING", "Fábrica"), ("regional", "STRING", "Regional"), ("caminhoes", "INT", "Caminhões atendidos"), ("tmac_horas", "DOUBLE", "TMAC médio em horas")], tmac)

emp = []
for i in range(1, 257):  # 256 leased forklifts, two suppliers, 96% contractual availability
    fab = R.choice([f for f in FABRICAS])
    forn = "Locadora A" if i % 2 else "Locadora B"
    for m in range(5, 12):
        horas = max(0.0, R.gauss(14 if fab[0] == "Fábrica Sobral" else 6, 6))
        disp = round(100 * (1 - horas / 720), 2)
        emp.append((f"EMP-{i:03d}", fab[0], fab[1], forn, f"2026-{m:02d}", round(horas, 1), disp, disp < 96, round(max(0, (96 - disp)) * 900, 2)))
tabela("fato_empilhadeiras", "Indisponibilidade mensal das 256 empilhadeiras locadas e multa contratual (meta de 96%).",
       [("empilhadeira", "STRING", "Identificação"), ("unidade", "STRING", "Unidade"), ("regional", "STRING", "Regional"), ("fornecedor", "STRING", "Locadora"), ("mes", "STRING", "Mês (AAAA-MM)"),
        ("horas_indisponivel", "DOUBLE", "Horas indisponível no mês"), ("disponibilidade_pct", "DOUBLE", "Disponibilidade no mês, %"),
        ("abaixo_da_meta", "BOOLEAN", "Disponibilidade abaixo de 96%"), ("multa_rs", "DOUBLE", "Multa contratual estimada, R$")], emp)
print(";\n".join(out) + ";")
