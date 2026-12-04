"""Shared pieces of the installation: used by install.sh (CLI on the installer's machine) and by the
Instalar notebook (inside the Databricks workspace). Pure functions: no CLI, no network, no tokens.
"""
import json
import os
import re
import uuid

MODELOS = {"default": "MODEL_DEFAULT", "fast": "MODEL_FAST", "stt": "MODEL_STT", "tts": "MODEL_TTS"}
ENV_MODELO = {"default": "DATABRICKS_SERVING_ENDPOINT_NAME", "fast": "DATABRICKS_SERVING_ENDPOINT_FAST",
              "stt": "DATABRICKS_SERVING_ENDPOINT_STT", "tts": "DATABRICKS_SERVING_ENDPOINT_TTS"}


def grupo_uc(grupo):
    """Unity Catalog does not accept the workspace-local "users" group: its UC equivalent is "account users"."""
    return "account users" if grupo == "users" else grupo


def dividir_sql(texto):
    """Statements of a .sql file, separated by ';' at the end of a line (same rule as scripts/run_sql.py)."""
    return [s.strip().rstrip(";") for s in texto.split(";\n") if s.strip()]


def ler_env(caminho):
    """Reads an install/<conta>.env file (KEY=value lines, # comments) into a dict."""
    d = {}
    if not os.path.exists(caminho):
        return d
    for linha in open(caminho, encoding="utf-8"):
        linha = linha.strip()
        if linha and not linha.startswith("#") and "=" in linha:
            k, v = linha.split("=", 1)
            d[k.strip()] = v.strip().strip('"')
    return d


def montar_genie(fq, emp, voc=None, minimo=False, operacao_desc="usina siderúrgica", operacao_rotulo="usina fictícia"):
    """Payload of the "Assistente do Programa Embaixador" Genie space: (serialized_space, title, description)."""
    V = voc or {}
    TB = V.get("tabelas", {"producao": "producao_diaria", "desvios": "qualidade_desvios", "seguranca": "seguranca_registros", "entregas": "entregas_clientes"})
    tables = ["areas_programa", "calendario_missoes", "dicas_genie", "faq", "perguntas_exemplo", "programa", "regras_pontuacao"] + list(TB.values())
    # Template install: only the bootstrap table exists; the app's wizard sets the real tables later.
    if minimo:
        tables = ["instalacao"]

    def i():
        return uuid.uuid4().hex
    samples = ["Quantos dias faltam para o Genie Pitch?", "Qual é a missão desta semana?", "Quantos pontos vale cada ação do programa?",
               "Qual a dica de hoje?"] + V.get("perguntas", ["Qual linha produziu mais toneladas em novembro?", "Qual o percentual de entregas no prazo por segmento?"])
    instr = (f"Você é o assistente do Programa Embaixador Genie da {emp}. Responda no idioma da pergunta (português, inglês ou espanhol; na dúvida, português do Brasil), em poucas frases, para uma pessoa de negócio, "
             "sem citar nomes de tabelas ou colunas. Nomes vindos dos dados (linhas, praças, áreas, clientes) ficam como estão nos dados, sem traduzir. Escreva datas como dd/mm/aaaa e não use travessões. Há dois assuntos: (1) o programa: missões, datas, regras de pontuação, prêmios, dicas, áreas e perguntas frequentes; "
             f"(2) uma {operacao_desc} FICTÍCIA usada para treinar perguntas: {V.get('resumo', 'produção diária por linha, desvios de qualidade, registros de segurança e entregas a clientes')}. "
             "Todos os dados são sintéticos, inventados para o programa: diga isso quando perguntarem de onde vêm ou se são reais. "
             "Para 'hoje' use CURRENT_DATE(). A missão desta semana é a de calendario_missoes em que CURRENT_DATE() está entre abre e fecha; se não houver, diga qual é a próxima. "
             + V.get("formulas", "Percentual de entregas no prazo = entregas com no_prazo verdadeiro dividido pelo total de entregas. Rendimento médio = média de rendimento_pct.") + " "
             "Datas que contam para a meta (último dia que conta em cada mês), meta de usuários, fim da gratuidade e data do Genie Pitch estão na tabela programa: use-a para essas perguntas, não o calendário de missões. "
             "Não invente informações que não estão nos dados.")
    examples = [
        ("Quantos dias faltam para o Genie Pitch?", f"SELECT DATEDIFF(abre, CURRENT_DATE()) AS dias_para_abrir_o_pitch, DATEDIFF(fecha, CURRENT_DATE()) AS dias_para_fechar FROM {fq}.calendario_missoes WHERE codigo = 'M7'"),
        ("Qual é a missão desta semana?", f"SELECT codigo, titulo, tema, abre, fecha FROM {fq}.calendario_missoes WHERE CURRENT_DATE() BETWEEN abre AND fecha UNION ALL SELECT codigo, titulo, tema, abre, fecha FROM (SELECT * FROM {fq}.calendario_missoes WHERE abre > CURRENT_DATE() ORDER BY abre LIMIT 1) WHERE NOT EXISTS (SELECT 1 FROM {fq}.calendario_missoes WHERE CURRENT_DATE() BETWEEN abre AND fecha)"),
        ("Qual o último dia que conta em dezembro?", f"SELECT valor FROM {fq}.programa WHERE item = 'Último dia que conta em dezembro'"),
        ("Qual a dica de hoje?", f"SELECT dica FROM {fq}.dicas_genie WHERE data = CURRENT_DATE()"),
    ]
    if minimo:
        samples, examples = ["O programa já foi configurado?"], []
        instr = "O Desafio Genie desta empresa ainda está sendo configurado pelos embaixadores no app. Responda que o programa abre em breve."
    space = {"version": 2,
             "config": {"sample_questions": sorted([{"id": i(), "question": [q]} for q in samples], key=lambda d: d["id"])},
             "data_sources": {"tables": [{"identifier": f"{fq}.{t}"} for t in sorted(tables)]},
             "instructions": {"text_instructions": [{"id": i(), "content": [instr]}],
                              "example_question_sqls": sorted([{"id": i(), "question": [q], "sql": [s]} for q, s in examples], key=lambda d: d["id"])}}
    title = f"Assistente do Programa Embaixador · {emp}"
    desc = f"Perguntas sobre o Programa Embaixador Genie e uma {operacao_rotulo} (dados sintéticos)."
    return json.dumps(space, ensure_ascii=False), title, desc


def montar_alerta(wh, fq, app_url, destino):
    """Body of the SQL alert (alerts v2) that warns on the opening day of each mission."""
    q = (f"SELECT COUNT(*) AS missoes_hoje, MAX(codigo) AS missao, MAX(titulo) AS titulo, MAX(tema) AS tema, "
         f"date_format(MAX(fecha), 'dd/MM') AS fecha FROM {fq}.calendario_missoes WHERE abre = current_date()")
    sub = {"destination_id": destino[5:]} if destino.startswith("dest:") else {"user_email": destino}
    evaluation = {"source": {"name": "missoes_hoje", "aggregation": "MAX"}, "comparison_operator": "GREATER_THAN",
                  "threshold": {"value": {"double_value": 0}}, "empty_result_state": "OK",
                  "notification": {"subscriptions": [sub], "notify_on_ok": False}}
    schedule = {"quartz_cron_schedule": "0 0 9 * * ?", "timezone_id": "America/Sao_Paulo", "pause_status": "UNPAUSED"}
    desc = ("Abriu hoje uma nova missão do Programa Embaixador Genie.\n\n{{QUERY_RESULT_TABLE}}\n\n"
            f"Entre no app Desafio Genie, faça a sua pergunta ao Genie e garanta os pontos: {app_url}\n\n"
            "Lembrete: o que conta é usar o Genie no mês (até o dia 28). Pergunte também na sala Genie da sua área.")
    return {"display_name": "Desafio Genie · abertura de missão", "query_text": q, "warehouse_id": wh, "evaluation": evaluation,
            "schedule": schedule, "custom_summary": "Desafio Genie: nova missão aberta hoje", "custom_description": desc}


def preparar_app(stage, c):
    """Prepares the staged app source in `stage` and returns the app resources (Apps API format).

    c: app, host, branch, database, space, pg, emb, warehouse_id, uc_schema and the optional app_url, simulacao,
    pg_copiar_de, setup_modo, grupo, uso_workspaces, uso_demo, stt_tipo and modelos {default, fast, stt, tts}.
    Optional lakebase {endpoint, host, database}: serverless micro app in an App Space, where postgres and sql_warehouse
    are not allowed as app resources; Lakebase and the warehouse then go in app.yaml as plain values.
    Writes package.json (server-only build: the client goes compiled) and app.yaml; when the stage has the app
    bundle (databricks.yml), also fills it in, for install.sh.
    """
    g = lambda k: (c.get(k) or "").strip()
    pk = json.load(open(f"{stage}/package.json", encoding="utf-8"))
    for dep in ("@fontsource-variable/dm-sans",):  # client only, already compiled in client/dist
        pk["dependencies"].pop(dep, None)
    pk["scripts"]["build"] = "npm run build:server"
    json.dump(pk, open(f"{stage}/package.json", "w", encoding="utf-8"), indent=2)

    modelos = {k: (c.get("modelos") or {}).get(k, "").strip() for k in MODELOS}
    lb = c.get("lakebase") or {}
    recursos = [] if lb else [{"name": "postgres", "postgres": {"branch": g("branch"), "database": g("database"), "permission": "CAN_CONNECT_AND_CREATE"}},
                              {"name": "sql-warehouse", "sql_warehouse": {"id": g("warehouse_id"), "permission": "CAN_USE"}}]
    env_modelos = ""
    for k, nome in modelos.items():
        if nome:
            recursos.append({"name": f"model-{k}", "serving_endpoint": {"name": nome, "permission": "CAN_QUERY"}})
            env_modelos += f"  - name: {ENV_MODELO[k]}\n    valueFrom: model-{k}\n"
            if k == "stt" and g("stt_tipo"):
                env_modelos += f"  - name: DATABRICKS_SERVING_ENDPOINT_STT_TIPO\n    value: \"{g('stt_tipo')}\"\n"

    yml = f"{stage}/databricks.yml"
    if os.path.exists(yml):
        y = open(yml, encoding="utf-8").read()
        assert "client/dist/**" in y, "databricks.yml precisa de sync.include client/dist/**"
        y = re.sub(r'(?m)^  name: .*$', f'  name: {g("app")}', y, count=1)
        y = re.sub(r'(?m)^      name: ".*"$', f'      name: "{g("app")}"', y, count=1)
        y = re.sub(r'(?m)^      host: .*$', f'      host: {g("host")}', y)
        y = re.sub(r'(?m)^      postgres_branch: .*$', f'      postgres_branch: {g("branch")}', y)
        y = re.sub(r'(?m)^      postgres_database: .*$', f'      postgres_database: {g("database")}', y)
        y = y.replace("__WAREHOUSE_ID__", g("warehouse_id"))
        # Model endpoints of the pitch: written when set, block removed when empty (the app then disables that part).
        for k, var in MODELOS.items():
            if modelos[k]:
                y = y.replace(f"__{var}__", modelos[k])
            else:
                y = re.sub(rf"[ \t]*# >>> model:{k}.*?# <<< model:{k}[^\n]*\n", "", y, flags=re.S)
        assert "__MODEL_" not in y, "modelo sem nome no databricks.yml"
        open(yml, "w", encoding="utf-8").write(y)

    if lb:
        env_lakebase = (f"  - name: LAKEBASE_ENDPOINT\n    value: {lb['endpoint']}\n  - name: PGHOST\n    value: {lb['host']}\n"
                        f"  - name: PGDATABASE\n    value: {lb['database']}\n  - name: PGPORT\n    value: \"5432\"\n  - name: PGSSLMODE\n    value: require\n")
        env_warehouse = f"  - name: DATABRICKS_WAREHOUSE_ID\n    value: \"{g('warehouse_id')}\"\n"
    else:
        env_lakebase = "  - name: LAKEBASE_ENDPOINT\n    valueFrom: postgres\n"
        env_warehouse = "  - name: DATABRICKS_WAREHOUSE_ID\n    valueFrom: sql-warehouse\n"
    a = f"""command: ['npm', 'run', 'start']
env:
  - name: DATABRICKS_GENIE_SPACE_ID
    value: {g('space')}
{env_lakebase}  - name: PG_SCHEMA
    value: {g('pg')}
  - name: PG_COPIAR_DE
    value: "{g('pg_copiar_de')}"
  - name: SETUP_MODO
    value: "{g('setup_modo')}"
  - name: PARTICIPANTES_GROUP
    value: "{g('grupo')}"
  - name: EMBAIXADORES
    value: "{g('emb')}"
  - name: GENIE_ONE_URL
    value: {g('host')}/one
  - name: APP_URL
    value: "{g('app_url')}"
  - name: SIMULACAO_PONTUA
    value: "{'1' if g('simulacao') == '1' else ''}"
{env_warehouse}  - name: UC_SCHEMA
    value: {g('uc_schema')}
  - name: GENIE_USO_WORKSPACES
    value: "{g('uso_workspaces')}"
  - name: GENIE_USO_DEMO
    value: "{'1' if g('uso_demo') == '1' else ''}"
""" + env_modelos
    open(f"{stage}/app.yaml", "w", encoding="utf-8").write(a)
    return recursos
