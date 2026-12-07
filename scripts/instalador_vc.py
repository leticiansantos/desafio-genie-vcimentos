"""Pieces of the Desafio Genie Votorantim Cimentos installation used by the Instalar notebook (inside the Databricks
workspace, nothing on the installer's machine). Pure functions: no CLI, no network, no tokens.
Same rules as install.sh (the local path), written once here for the notebook.
"""
import json
import os
import re
from datetime import date, timedelta

MODELOS = {"default": "MODEL_DEFAULT", "fast": "MODEL_FAST", "stt": "MODEL_STT", "tts": "MODEL_TTS"}
ENV_MODELO = {"default": "DATABRICKS_SERVING_ENDPOINT_NAME", "fast": "DATABRICKS_SERVING_ENDPOINT_FAST",
              "stt": "DATABRICKS_SERVING_ENDPOINT_STT", "tts": "DATABRICKS_SERVING_ENDPOINT_TTS"}
CATALOGO_VC = "vc_workshops"


def grupo_uc(grupo):
    """Unity Catalog does not accept the workspace-local "users" group: its UC equivalent is "account users"."""
    return "account users" if grupo == "users" else grupo


def dividir_sql(texto):
    """Statements of a .sql file, separated by ';' at the end of a line (same rule as scripts/run_sql.py)."""
    return [s.strip().rstrip(";") for s in texto.split(";\n") if s.strip() and not all(l.strip().startswith("--") for l in s.strip().splitlines())]


def ler_env(caminho):
    """Reads an install/<nome>.env file (KEY=value lines, # comments) into a dict."""
    d = {}
    if not os.path.exists(caminho):
        return d
    for linha in open(caminho, encoding="utf-8"):
        linha = linha.strip()
        if linha and not linha.startswith("#") and "=" in linha:
            k, v = linha.split("=", 1)
            d[k.strip()] = v.split(" #")[0].strip().strip('"')
    return d


def trocar_catalogo(texto, catalogo):
    """The VC files name the catalog vc_workshops; another catalog (a test workspace) replaces it everywhere."""
    return texto if catalogo == CATALOGO_VC else re.sub(rf"\b{CATALOGO_VC}\.", f"{catalogo}.", texto)


def montar_agente(definicao, fq):
    """(serialized_space, title, description) of the "VC em números" Genie space over fq (catalog.vc_geral)."""
    espaco = json.loads(json.dumps(definicao["serialized_space"], ensure_ascii=False).replace("{FQ}", fq))
    espaco.get("data_sources", {}).get("tables", []).sort(key=lambda t: t.get("identifier", ""))
    return json.dumps(espaco, ensure_ascii=False), definicao["title"], definicao["description"]


def sql_acessos(grupo, areas):
    """UC grants of the participants (same rules as scripts/gerar_acessos_vc.py).

    Returns (now, pending): `now` runs with the installer's login; `pending` needs the data team, because each
    area's data goes to that area's Entra ID group, which only the VC knows.
    """
    cita = lambda fq: ".".join(f"`{p}`" for p in fq.split("."))
    cat = areas["catalogo_geral"].split(".")[0]
    agora = [f"GRANT USE CATALOG ON CATALOG {cita(cat)} TO `{grupo}`",
             f"GRANT USE SCHEMA, SELECT ON SCHEMA {cita(areas['catalogo_geral'])} TO `{grupo}`"]
    planilhas = sorted({x["schema_planilhas"] for x in areas["areas"] if x.get("schema_planilhas")}
                       | ({areas["schema_planilhas_padrao"]} if areas.get("schema_planilhas_padrao") else set()))
    for s in planilhas:
        # Private spreadsheets: create table and volume, no SELECT nor READ VOLUME on the schema (each person owns only theirs).
        agora.append(f"CREATE SCHEMA IF NOT EXISTS {cita(s)} COMMENT 'Desafio Genie: planilhas privadas dos participantes (cada pessoa vê só as suas).'")
        agora.append(f"GRANT USE SCHEMA, CREATE TABLE, CREATE VOLUME ON SCHEMA {cita(s)} TO `{grupo}`")
    pendente = [f"GRANT USE SCHEMA, SELECT ON SCHEMA {cita(s)} TO `<grupo da área {x['nome']}>`"
                for x in areas["areas"] for s in (x.get("schemas_dados") or [])]
    return agora, pendente


def sql_views_sistema(fq, fqs, sp):
    """Filtered system views in a schema apart from the participants' one (least privilege, as install.sh)."""
    return [
        f"CREATE SCHEMA IF NOT EXISTS {fqs} COMMENT 'Desafio Genie: views filtradas das tabelas de sistema, lidas só pelo app (nunca pelos participantes)'",
        f"CREATE OR REPLACE VIEW {fqs}.sys_genie_audit COMMENT 'Desafio Genie: só eventos de pergunta ao Genie (sem o resto do log de auditoria)' AS "
        "SELECT event_date, event_time, workspace_id, action_name, response, user_identity FROM system.access.audit "
        "WHERE action_name IN ('genieStartConversationMessage', 'genieCreateConversationMessage', 'createConversationMessage', 'regenerateConversationMessage', 'createGenieChatResponse')",
        f"CREATE OR REPLACE VIEW {fqs}.sys_query_metricas COMMENT 'Desafio Genie: métricas das consultas, sem o texto do SQL' AS "
        "SELECT statement_id, start_time, workspace_id, compute, executed_by, total_duration_ms, query_source, client_application FROM system.query.history",
        f"GRANT USE SCHEMA ON SCHEMA {fqs} TO `{sp}`",
        f"GRANT SELECT ON VIEW {fqs}.sys_genie_audit TO `{sp}`",
        f"GRANT SELECT ON VIEW {fqs}.sys_query_metricas TO `{sp}`",
        f"DROP VIEW IF EXISTS {fq}.sys_genie_audit",
        f"DROP VIEW IF EXISTS {fq}.sys_query_metricas",
    ]


def montar_alerta_jornada(wh, app_url, destino, f1="2026-12-24", f2i="2027-01-05", f2f="2027-01-27"):
    """Body of the daily deadline alert of the "Seus dados" journey (same texts as lembretes/criar_alerta_jornada.py)."""
    d = date.fromisoformat
    br = lambda x: x.strftime("%d/%m")
    avisos = [
        (d(f1) - timedelta(days=3), f"Faltam 3 dias para a Fase 1 do Desafio Genie fechar ({br(d(f1))}): faça os 4 passos e inscreva-se no Genie Pitch."),
        (d(f1), "Hoje é o último dia da Fase 1 do Desafio Genie: termine os 4 passos e garanta a sua inscrição no Genie Pitch."),
        (d(f2i), f"O Genie Pitch abriu hoje e vai até {br(d(f2f))}: grave o seu pitch com os seus dados. A maior nota é a que conta."),
        (d(f2f) - timedelta(days=5), f"Faltam 5 dias para o Genie Pitch fechar ({br(d(f2f))}): grave ou melhore o seu pitch."),
        (d(f2f), "Hoje é o último dia do Genie Pitch: grave o seu pitch até a meia-noite. O resultado sai hoje no app e os prêmios chegam em até 15 dias."),
    ]
    esc = lambda s: s.replace("'", "''")
    valores = ", ".join(f"(DATE'{dia.isoformat()}', '{esc(txt)}')" for dia, txt in avisos)
    q = (f"SELECT COUNT(*) AS avisos_hoje, MAX(aviso) AS aviso FROM (VALUES {valores}) AS t(dia, aviso) "
         f"WHERE dia = to_date(from_utc_timestamp(current_timestamp(), 'America/Sao_Paulo'))")
    sub = {"destination_id": destino[5:]} if destino.startswith("dest:") else {"user_email": destino}
    evaluation = {"source": {"name": "avisos_hoje", "aggregation": "MAX"}, "comparison_operator": "GREATER_THAN",
                  "threshold": {"value": {"double_value": 0}}, "empty_result_state": "OK",
                  "notification": {"subscriptions": [sub], "notify_on_ok": False}}
    schedule = {"quartz_cron_schedule": "0 0 9 * * ?", "timezone_id": "America/Sao_Paulo", "pause_status": "UNPAUSED"}
    return {"display_name": "Desafio Genie · prazos da jornada", "query_text": q, "warehouse_id": wh, "evaluation": evaluation,
            "schedule": schedule, "custom_summary": "Desafio Genie: aviso de prazo",
            "custom_description": "{{QUERY_RESULT_TABLE}}\n\n" + f"Entre no app Desafio Genie: {app_url}"}


def preparar_app(stage, c):
    """Prepares the staged app source in `stage` and returns the app resources (Apps API format).

    c: app, host, branch, database, space, pg, emb, grupo, warehouse_id, uc_schema, uc_schema_sistema, app_url,
    modelos {default, fast, stt, tts}, stt_tipo and the journey values (jornada, dados_abas, marca_cor,
    genie_geral_space_id, modelo_sugestoes, genie_one_workspace_id, uso_workspaces).
    Optional lakebase {endpoint, host, database}: serverless micro app in an App Space, where postgres and sql_warehouse
    are not allowed as app resources; Lakebase and the warehouse then go in app.yaml as plain values.
    Writes package.json (server-only build: the client goes compiled) and app.yaml, as install.sh does.
    """
    g = lambda k: str(c.get(k) or "").strip()
    pk = json.load(open(f"{stage}/package.json", encoding="utf-8"))
    for dep in ("@fontsource-variable/dm-sans",):  # client only, already compiled in client/dist
        pk["dependencies"].pop(dep, None)
    pk["scripts"]["build"] = "npm run build:server"
    json.dump(pk, open(f"{stage}/package.json", "w", encoding="utf-8"), indent=2)

    modelos = {k: str((c.get("modelos") or {}).get(k) or "").strip() for k in MODELOS}
    lb = c.get("lakebase") or {}
    recursos = [] if lb else [{"name": "postgres", "postgres": {"branch": g("branch"), "database": g("database"), "permission": "CAN_CONNECT_AND_CREATE"}},
                              {"name": "sql-warehouse", "sql_warehouse": {"id": g("warehouse_id"), "permission": "CAN_USE"}}]
    v = lambda nome, valor: f"  - name: {nome}\n    value: \"{valor}\"\n"
    extra = ""
    for k, nome in modelos.items():
        if nome:
            recursos.append({"name": f"model-{k}", "serving_endpoint": {"name": nome, "permission": "CAN_QUERY"}})
            extra += f"  - name: {ENV_MODELO[k]}\n    valueFrom: model-{k}\n"
            if k == "stt" and g("stt_tipo"):
                extra += v("DATABRICKS_SERVING_ENDPOINT_STT_TIPO", g("stt_tipo"))
    # "Seus dados" journey (CHAT_DADOS=1, JORNADA=dados): Genie One, VC em números, spreadsheets and SharePoint.
    extra += v("CHAT_DADOS", "1")
    for nome, chave in (("JORNADA", "jornada"), ("MARCA_COR", "marca_cor"), ("GENIE_GERAL_SPACE_ID", "genie_geral_space_id"),
                        ("MODELO_SUGESTOES", "modelo_sugestoes"), ("DADOS_ABAS", "dados_abas")):
        if g(chave):
            extra += v(nome, g(chave))
    extra += v("GENIE_ONE_WORKSPACE_ID", g("genie_one_workspace_id"))

    if lb:
        env_lakebase = (f"  - name: LAKEBASE_ENDPOINT\n    value: {lb['endpoint']}\n  - name: PGHOST\n    value: {lb['host']}\n"
                        f"  - name: PGDATABASE\n    value: {lb['database']}\n  - name: PGPORT\n    value: \"5432\"\n  - name: PGSSLMODE\n    value: require\n")
        env_warehouse = v("DATABRICKS_WAREHOUSE_ID", g("warehouse_id"))
    else:
        env_lakebase = "  - name: LAKEBASE_ENDPOINT\n    valueFrom: postgres\n"
        env_warehouse = "  - name: DATABRICKS_WAREHOUSE_ID\n    valueFrom: sql-warehouse\n"
    a = ("command: ['npm', 'run', 'start']\nenv:\n"
         + f"  - name: DATABRICKS_GENIE_SPACE_ID\n    value: {g('space')}\n"
         + env_lakebase
         + f"  - name: PG_SCHEMA\n    value: {g('pg')}\n"
         + v("PG_COPIAR_DE", "") + v("SETUP_MODO", "") + v("PARTICIPANTES_GROUP", g("grupo")) + v("EMBAIXADORES", g("emb"))
         + f"  - name: GENIE_ONE_URL\n    value: {g('host')}/one\n"
         + v("APP_URL", g("app_url")) + v("SIMULACAO_PONTUA", "")
         + env_warehouse
         + f"  - name: UC_SCHEMA\n    value: {g('uc_schema')}\n  - name: UC_SCHEMA_SISTEMA\n    value: {g('uc_schema_sistema')}\n"
         + v("GENIE_USO_WORKSPACES", g("uso_workspaces")) + v("GENIE_USO_DEMO", "")
         + extra)
    open(f"{stage}/app.yaml", "w", encoding="utf-8").write(a)
    return recursos
