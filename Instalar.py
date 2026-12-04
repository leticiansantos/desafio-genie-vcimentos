# Databricks notebook source
# MAGIC %md
# MAGIC # Desafio Genie · instalação
# MAGIC
# MAGIC Instala o app Desafio Genie **neste workspace**, sem nada na sua máquina. Há dois jeitos de rodar este notebook:
# MAGIC
# MAGIC | Como o kit chegou | O que fazer |
# MAGIC |---|---|
# MAGIC | **Git folder** | Abra o `databricks.yml`, clique em **Deploy** e rode o job **Desafio Genie · instalar** (ícone ▶ em *Bundle resources*). |
# MAGIC | **Zip importado** (Workspace → Import) | Preencha os campos no topo deste notebook e clique em **Run all**. |
# MAGIC
# MAGIC Os campos vazios usam o arquivo `install/<cliente>-cliente.env` do kit e, se ele também não definir, um padrão automático
# MAGIC (warehouse serverless, modelos disponíveis, você como embaixador). Pode rodar de novo quando quiser: a instalação é idempotente
# MAGIC e os dados das pessoas, que ficam no Lakebase, não mudam.
# MAGIC
# MAGIC **Quem roda** precisa poder criar schema no catálogo, criar app, criar projeto Lakebase e dar permissões no warehouse
# MAGIC (normalmente um admin do workspace). No workspace, a autorização de usuário nos apps precisa estar ligada, com o escopo `genie`.

# COMMAND ----------

CAMPOS = [
    ("CATALOG", "Catálogo (precisa existir)"),
    ("SCHEMA", "Schema do programa"),
    ("WAREHOUSE_ID", "ID do SQL warehouse (vazio: primeiro serverless)"),
    ("APP_NAME", "Nome do app"),
    ("LAKEBASE_PROJECT", "Projeto Lakebase"),
    ("PARTICIPANTES_GROUP", "Grupo de participantes (users = todos)"),
    ("EMBAIXADORES", "E-mails dos embaixadores (vírgula)"),
    ("DESTINO_ALERTA", "Alerta: e-mail ou dest:<id> (opcional)"),
    ("APP_SPACE", "App Space do micro app (vazio: app normal)"),
]
for nome, rotulo in CAMPOS:
    dbutils.widgets.text(nome, "", rotulo)

# COMMAND ----------

import glob, json, os, shutil, subprocess, sys, tempfile, time
from databricks.sdk import WorkspaceClient

w = WorkspaceClient()
NB = dbutils.notebook.entry_point.getDbutils().notebook().getContext().notebookPath().get()
ROOT = "/Workspace" + os.path.dirname(NB)
sys.path.insert(0, f"{ROOT}/scripts")
import importlib, instalador_comum as ic
importlib.reload(ic)

EU = w.current_user.me().user_name
HOST = w.config.host.rstrip("/")
envs = sorted(e for e in glob.glob(f"{ROOT}/install/*-cliente.env") if not e.endswith("/exemplo-cliente.env"))
ENV = ic.ler_env(envs[0]) if envs else {}

def cfg(nome, padrao=""):
    v = dbutils.widgets.get(nome).strip() if nome in dict(CAMPOS) else ""
    return v or ENV.get(nome, "").strip() or padrao

def api(metodo, caminho, corpo=None, query=None):
    return w.api_client.do(metodo, caminho, body=corpo, query=query) or {}

def existe(caminho):
    try:
        return api("GET", caminho)
    except Exception as e:
        if "does not exist" in str(e).lower() or "not found" in str(e).lower() or "404" in str(e):
            return None
        raise

def esperar(f, ok, falha=lambda r: False, minutos=20, rotulo=""):
    fim = time.time() + minutos * 60
    while True:
        r = f()
        if ok(r):
            return r
        if falha(r) or time.time() > fim:
            raise RuntimeError(f"{rotulo}: {json.dumps(r)[:1500]}")
        time.sleep(10)

CATALOG = cfg("CATALOG")
assert CATALOG, "Informe o catálogo (campo CATALOG)."
SCHEMA = cfg("SCHEMA", "desafio_genie")
FQ = f"{CATALOG}.{SCHEMA}"
APP_NAME = cfg("APP_NAME", "desafio-genie")
LAKEBASE_PROJECT = cfg("LAKEBASE_PROJECT", APP_NAME)
PG_SCHEMA = ENV.get("PG_SCHEMA") or "missoes"
GRUPO = cfg("PARTICIPANTES_GROUP", "users")
EMBAIXADORES = cfg("EMBAIXADORES", EU)
DESTINO_ALERTA = cfg("DESTINO_ALERTA")
# Serverless micro app (Beta): the app is created inside this App Space, uses the space's compute (scales to zero)
# and cannot move to another space later. Empty: a regular app with its own compute.
APP_SPACE = cfg("APP_SPACE")
# Customer kit: dados/<conta>.json. Generic package (no company file): template install, the company is set in the app's wizard.
CONTAS = sorted(glob.glob(f"{ROOT}/dados/*.json"))
WIZARD = ENV.get("SETUP_MODO") == "wizard" or not (ENV.get("EMPRESA_JSON") or CONTAS)
EMPRESA_JSON = f"{ROOT}/dados/setores/acos-planos.json" if WIZARD else f"{ROOT}/{ENV.get('EMPRESA_JSON') or os.path.relpath(CONTAS[0], ROOT)}"
EMPRESA = json.load(open(EMPRESA_JSON, encoding="utf-8"))

WAREHOUSE_ID = cfg("WAREHOUSE_ID")
if not WAREHOUSE_ID:
    whs = api("GET", "/api/2.0/sql/warehouses").get("warehouses", [])
    whs = sorted(whs, key=lambda x: (not x.get("enable_serverless_compute"), x.get("name", "")))
    assert whs, "Nenhum SQL warehouse neste workspace: crie um serverless pequeno e informe o ID."
    WAREHOUSE_ID = whs[0]["id"]

# Pitch models: keep the kit's choice when the endpoint exists here, otherwise detect (same order as instalar.sh).
EPS = {e["name"] for e in api("GET", "/api/2.0/serving-endpoints").get("endpoints", [])}
primeiro = lambda *ns: next((n for n in ns if n in EPS), "")
MODELOS = {
    "default": ENV.get("MODEL_DEFAULT") if ENV.get("MODEL_DEFAULT") in EPS else primeiro("databricks-claude-sonnet-5-5", "databricks-claude-sonnet-4-5", "databricks-claude-3-7-sonnet"),
    "fast": ENV.get("MODEL_FAST") if ENV.get("MODEL_FAST") in EPS else primeiro("databricks-claude-haiku-5-5", "databricks-claude-haiku-4-5"),
    "stt": ENV.get("MODEL_STT") if ENV.get("MODEL_STT") in EPS else primeiro("databricks-gemini-3-5-flash", "databricks-gemini-2-5-flash", "missoes-stt"),
    "tts": ENV.get("MODEL_TTS") if ENV.get("MODEL_TTS") in EPS else primeiro("pd-tts", "missoes-tts"),
}

# Pitch transcription without Gemini (Azure without ADI): the Whisper large v3 that Databricks publishes in system.ai,
# served in this workspace on a small GPU that scales to zero. Created here, without waiting for it to be ready.
STT_ENDPOINT, WHISPER_UC = "missoes-stt", "system.ai.whisper_large_v3"

def tipo_whisper(nome):
    ep = existe(f"/api/2.0/serving-endpoints/{nome}") or {}
    ents = ep.get("config", {}).get("served_entities", []) + ep.get("pending_config", {}).get("served_entities", [])
    return "whisper-system" if any(e.get("entity_name") == WHISPER_UC for e in ents) else "whisper"

if not MODELOS["stt"]:
    versoes = (existe(f"/api/2.1/unity-catalog/models/{WHISPER_UC}/versions") or {}).get("model_versions", [])
    prontas = sorted((int(v["version"]) for v in versoes if v.get("status") == "READY"), reverse=True)
    if prontas:
        try:
            api("POST", "/api/2.0/serving-endpoints", {"name": STT_ENDPOINT, "config": {"served_entities": [{
                "entity_name": WHISPER_UC, "entity_version": str(prontas[0]), "workload_type": "GPU_SMALL",
                "workload_size": "Small", "scale_to_zero_enabled": True}]}})
            MODELOS["stt"] = STT_ENDPOINT
            print(f"Transcrição: endpoint {STT_ENDPOINT} criado a partir de {WHISPER_UC} v{prontas[0]} (GPU pequena, desliga sozinha).")
        except Exception as e:
            print(f"Aviso: não foi possível criar o endpoint de transcrição {STT_ENDPOINT}: {str(e)[:300]}")
STT_TIPO = tipo_whisper(MODELOS["stt"]) if MODELOS["stt"] and "gemini" not in MODELOS["stt"] else ""

print(f"Empresa: {'configurada no app (wizard do primeiro acesso)' if WIZARD else EMPRESA['empresa']}\nWorkspace: {HOST}\nDestino: {FQ} · app {APP_NAME} · Lakebase {LAKEBASE_PROJECT} · warehouse {WAREHOUSE_ID}")
print(f"Grupo: {GRUPO} · embaixadores: {EMBAIXADORES}" + (f" · micro app no App Space {APP_SPACE}" if APP_SPACE else ""))
print("Modelos: " + ", ".join(f"{k}={v or '—'}" for k, v in MODELOS.items()))
if not MODELOS["stt"]:
    print("Aviso: sem modelo de transcrição, o Genie Pitch fica bloqueado (ver docs/05-modelos-e-ia.md).")

# COMMAND ----------

def sql(stmts, rotulo="SQL", tolerante=False):
    for i, s in enumerate(stmts, 1):
        r = api("POST", "/api/2.0/sql/statements/", {"statement": s, "warehouse_id": WAREHOUSE_ID, "wait_timeout": "50s", "on_wait_timeout": "CONTINUE"})
        while r.get("status", {}).get("state") in ("PENDING", "RUNNING"):
            time.sleep(3)
            r = api("GET", f"/api/2.0/sql/statements/{r['statement_id']}")
        st = r.get("status", {})
        if st.get("state") != "SUCCEEDED":
            msg = f"[{rotulo} {i}/{len(stmts)}] falhou: {json.dumps(st.get('error', st))[:800]}\n{s[:300]}"
            if tolerante:
                print(msg)
                return False
            raise RuntimeError(msg)
    print(f"{rotulo}: {len(stmts)} comando(s) ok")
    return True

def estado_get(item):
    r = api("POST", "/api/2.0/sql/statements/", {"statement": f"SELECT valor FROM {FQ}.instalacao_estado WHERE item = :item", "warehouse_id": WAREHOUSE_ID,
                                                  "wait_timeout": "50s", "parameters": [{"name": "item", "value": item}]})
    linhas = r.get("result", {}).get("data_array") or []
    return linhas[0][0] if linhas else ""

def estado_set(item, valor):
    api("POST", "/api/2.0/sql/statements/", {"statement": f"MERGE INTO {FQ}.instalacao_estado t USING (SELECT :item AS item, :valor AS valor) s ON t.item = s.item "
                                                          "WHEN MATCHED THEN UPDATE SET valor = s.valor WHEN NOT MATCHED THEN INSERT *",
                                             "warehouse_id": WAREHOUSE_ID, "wait_timeout": "50s",
                                             "parameters": [{"name": "item", "value": item}, {"name": "valor", "value": valor}]})

# COMMAND ----------

print("== 1. Dados sintéticos do programa")
OUT = tempfile.mkdtemp()
subprocess.run([sys.executable, "-I", f"{ROOT}/dados/gerar_dados.py", EMPRESA_JSON, OUT, FQ], check=True, capture_output=True, text=True)
sql([f"CREATE SCHEMA IF NOT EXISTS {FQ} COMMENT 'SINTÉTICO. Programa Embaixador Genie (dados de demonstração)'",
     f"CREATE TABLE IF NOT EXISTS {FQ}.instalacao_estado (item STRING, valor STRING) COMMENT 'Desafio Genie: ids da instalação (Genie, alerta)'"], "Schema")
if WIZARD:
    # Template install: the industry tables are created by the app (its service principal owns them) when the wizard ends.
    sql([f"CREATE TABLE IF NOT EXISTS {FQ}.instalacao (item STRING, valor STRING) COMMENT 'Desafio Genie: instalação pelo template, configuração no app'",
         f"INSERT INTO {FQ}.instalacao SELECT 'situacao', 'aguardando a configuração no app' WHERE NOT EXISTS (SELECT 1 FROM {FQ}.instalacao)"], "Instalação")
else:
    sql(ic.dividir_sql(open(f"{OUT}/tabelas.sql", encoding="utf-8").read()), "Tabelas")

# COMMAND ----------

print("== 2. Genie do programa")
voc = json.load(open(f"{OUT}/vocabulario.json", encoding="utf-8"))
usina = EMPRESA.get("usina", {})
space, titulo, desc = ic.montar_genie(FQ, EMPRESA["empresa_curta"], voc, WIZARD, usina.get("descricao", "usina siderúrgica"), usina.get("rotulo", "usina fictícia"))
SPACE_ID = estado_get("space_id")
if SPACE_ID and existe(f"/api/2.0/genie/spaces/{SPACE_ID}"):
    # The title is not sent on update (renaming the space file fails when another space has the same title in the folder).
    api("PATCH", f"/api/2.0/genie/spaces/{SPACE_ID}", {"serialized_space": space, "description": desc})
else:
    SPACE_ID = api("POST", "/api/2.0/genie/spaces", {"warehouse_id": WAREHOUSE_ID, "serialized_space": space, "title": titulo, "description": desc})["space_id"]
    estado_set("space_id", SPACE_ID)
print(f"space_id={SPACE_ID}")

# COMMAND ----------

print("== 3. Lakebase")
proj = existe(f"/api/2.0/postgres/projects/{LAKEBASE_PROJECT}")
if proj and proj.get("delete_time"):
    raise RuntimeError(f"O projeto Lakebase {LAKEBASE_PROJECT} foi apagado e ainda está na lixeira (7 dias). Recupere-o ou use outro LAKEBASE_PROJECT.")
if not proj:
    api("POST", "/api/2.0/postgres/projects", {}, query={"project_id": LAKEBASE_PROJECT})
branches = lambda: [b["name"] for b in api("GET", f"/api/2.0/postgres/projects/{LAKEBASE_PROJECT}/branches").get("branches", []) if b["name"].endswith("/production")]
BRANCH = esperar(branches, ok=bool, minutos=15, rotulo="Lakebase sem o branch production")[0]
dbs = api("GET", f"/api/2.0/postgres/{BRANCH}/databases").get("databases", [])
if ENV.get("LAKEBASE_DATABASE"):
    DATABASE = ENV["LAKEBASE_DATABASE"]
elif len(dbs) == 1:
    DATABASE = dbs[0]["name"]
else:
    raise RuntimeError(f"O branch {BRANCH} tem {len(dbs)} bancos: informe LAKEBASE_DATABASE no install/*-cliente.env.")
print(f"{BRANCH} · {DATABASE}")
LAKEBASE_APP = None
if APP_SPACE:
    # Micro app: postgres is not allowed as an app resource in an App Space, so the app gets the endpoint, host and
    # database as plain values and the installer creates its Postgres role (step 4).
    eps = [e for e in api("GET", f"/api/2.0/postgres/{BRANCH}/endpoints").get("endpoints", [])
           if (e.get("status") or {}).get("endpoint_type", "ENDPOINT_TYPE_READ_WRITE") == "ENDPOINT_TYPE_READ_WRITE"]
    assert eps, f"O branch {BRANCH} não tem endpoint de leitura e escrita."
    pg_db = (api("GET", f"/api/2.0/postgres/{DATABASE}").get("status") or {}).get("postgres_database") or "databricks_postgres"
    LAKEBASE_APP = {"endpoint": eps[0]["name"], "host": eps[0]["status"]["hosts"]["host"], "database": pg_db}

# COMMAND ----------

print("== 4. App")
APP_SRC = f"{ROOT}/app/desafio-genie"
assert os.path.exists(f"{APP_SRC}/client/dist/index.html"), "O kit não tem o app compilado (client/dist): gere o kit de novo com scripts/empacotar.sh."
STAGE = f"/Workspace/Users/{EU}/.desafio-genie/{APP_NAME}/app"
shutil.copytree(APP_SRC, STAGE, ignore=shutil.ignore_patterns("node_modules", ".databricks", ".env", "databricks.yml"), dirs_exist_ok=True)
shutil.rmtree(f"{STAGE}/dist", ignore_errors=True)  # server build output, rebuilt by the platform
shutil.copy(f"{OUT}/missoes.json", f"{STAGE}/config/missoes.json")

app = existe(f"/api/2.0/apps/{APP_NAME}")
c = {"app": APP_NAME, "host": HOST, "branch": BRANCH, "database": DATABASE, "space": SPACE_ID, "pg": PG_SCHEMA, "emb": EMBAIXADORES,
     "warehouse_id": WAREHOUSE_ID, "uc_schema": FQ, "app_url": (app or {}).get("url", ""), "grupo": GRUPO,
     "uso_workspaces": ENV.get("GENIE_USO_WORKSPACES", ""), "stt_tipo": STT_TIPO, "modelos": MODELOS,
     "setup_modo": "wizard" if WIZARD else "", "lakebase": LAKEBASE_APP}
corpo = {"name": APP_NAME, "description": "Desafio Genie: registro, check-points e placar do Programa Embaixador Genie",
         "resources": ic.preparar_app(STAGE, c)}
if APP_SPACE:
    # In an App Space the user authorization scopes belong to the space (the app may set only name, description,
    # space and resources): the space must allow "genie", or questions to Genie fail for everyone.
    escopos = (existe(f"/api/2.0/app-spaces/{APP_SPACE}") or {}).get("user_api_scopes", [])
    if "genie" not in escopos:
        print(f"Aviso: o App Space {APP_SPACE} não permite o escopo genie (permitidos: {', '.join(escopos) or 'nenhum'}). Inclua genie em User authorization do space.")
else:
    corpo["user_api_scopes"] = ["genie"]
if app:
    if APP_SPACE and app.get("space") not in (None, APP_SPACE):
        print(f"Aviso: o app {APP_NAME} já existe no App Space {app.get('space')} e não muda de space; para usar {APP_SPACE}, use outro APP_NAME.")
    api("PATCH", f"/api/2.0/apps/{APP_NAME}", corpo)
else:
    # In an App Space the app takes the space's compute: no compute size is sent.
    api("POST", "/api/2.0/apps", {**corpo, "space": APP_SPACE} if APP_SPACE else corpo)
estado_app = lambda: api("GET", f"/api/2.0/apps/{APP_NAME}")
# A micro app may sit idle (scaled to zero) before the first deployment: that also counts as ready to deploy.
app = esperar(estado_app, ok=lambda r: r.get("compute_status", {}).get("state") in ("ACTIVE", "STOPPED") or (APP_SPACE and r.get("compute_status", {}).get("state") not in (None, "STARTING", "UPDATING", "ERROR")),
              falha=lambda r: r.get("compute_status", {}).get("state") == "ERROR", rotulo="Computação do app")
if app["compute_status"]["state"] == "STOPPED" and not APP_SPACE:
    api("POST", f"/api/2.0/apps/{APP_NAME}/start")
    app = esperar(estado_app, ok=lambda r: r.get("compute_status", {}).get("state") == "ACTIVE", rotulo="Início do app")
if APP_SPACE:
    # The Postgres role the postgres resource would create: the app's service principal, with Lakebase OAuth.
    # Superuser of this database only, because the app creates and migrates its own schema (dedicated project).
    sp_app = app.get("service_principal_client_id", "")
    role_id = f"dbrx-apps-{sp_app}"
    if not existe(f"/api/2.0/postgres/{BRANCH}/roles/{role_id}"):
        api("POST", f"/api/2.0/postgres/{BRANCH}/roles", {"spec": {"identity_type": "SERVICE_PRINCIPAL", "postgres_role": sp_app,
            "auth_method": "LAKEBASE_OAUTH_V1", "membership_roles": ["DATABRICKS_SUPERUSER"]}}, query={"role_id": role_id})
        esperar(lambda: existe(f"/api/2.0/postgres/{BRANCH}/roles/{role_id}"), ok=bool, minutos=5, rotulo="Role do app no Lakebase")
    print(f"Lakebase: role {role_id} do app pronta")
    # The app reads the warehouse with its own identity (no sql_warehouse resource in a space): CAN_USE before it starts.
    api("PATCH", f"/api/2.0/permissions/warehouses/{WAREHOUSE_ID}", {"access_control_list": [{"service_principal_name": sp_app, "permission_level": "CAN_USE"}]})
if not c["app_url"]:  # first install: the URL exists only after the app is created
    c["app_url"] = app.get("url", "")
    ic.preparar_app(STAGE, c)
# Files just written through /Workspace take a moment to show up in the workspace API, which the deployment reads.
visivel = lambda: all(existe(f"/api/2.0/workspace/get-status?path={STAGE[len('/Workspace'):]}/{f}") for f in ("app.yaml", "package.json", "client/dist/index.html"))
esperar(visivel, ok=bool, minutos=3, rotulo="Arquivos do app ainda não visíveis no workspace")
for tentativa in (1, 2):
    dep = api("POST", f"/api/2.0/apps/{APP_NAME}/deployments", {"source_code_path": STAGE, "mode": "SNAPSHOT"})
    dep = esperar(lambda: api("GET", f"/api/2.0/apps/{APP_NAME}/deployments/{dep['deployment_id']}"),
                  ok=lambda r: r.get("status", {}).get("state") in ("SUCCEEDED", "FAILED", "CANCELLED"), rotulo="Deploy do app")
    if dep["status"]["state"] == "SUCCEEDED":
        break
    if tentativa == 2 or "No command to run" not in dep["status"].get("message", ""):
        raise RuntimeError(f"Deploy do app falhou: {dep['status'].get('message', '')[:1500]}")
    time.sleep(30)
APP_URL = app.get("url", "")
print(f"App: {APP_URL}")

# COMMAND ----------

print("== 5. Permissões")
SP = app.get("service_principal_client_id", "")
q = lambda nome: f"`{nome}`"
if WIZARD:
    # The wizard creates and replaces the industry tables and updates the program Genie.
    sql([f"GRANT USE CATALOG ON CATALOG {CATALOG} TO {q(SP)}", f"GRANT ALL PRIVILEGES ON SCHEMA {FQ} TO {q(SP)}"], "App no schema (wizard)")
    api("PATCH", f"/api/2.0/permissions/genie/{SPACE_ID}", {"access_control_list": [{"service_principal_name": SP, "permission_level": "CAN_MANAGE"}]})
else:
    sql([f"GRANT USE CATALOG ON CATALOG {CATALOG} TO {q(SP)}", f"GRANT USE SCHEMA ON SCHEMA {FQ} TO {q(SP)}",
         f"GRANT SELECT, MODIFY ON TABLE {FQ}.calendario_missoes TO {q(SP)}"], "App no calendário", tolerante=True)
# "Esta pergunta" card: the app reads the Genie queries each person runs on the warehouse (Query History API needs CAN MONITOR).
try:
    api("PATCH", f"/api/2.0/permissions/warehouses/{WAREHOUSE_ID}", {"access_control_list": [{"service_principal_name": SP, "permission_level": "CAN_MONITOR"}]})
    print("App: vê as consultas do Genie no warehouse (CAN MONITOR), para o custo de cada pergunta")
except Exception as e:
    print(f"Aviso: não foi possível dar CAN MONITOR no warehouse ao app; o custo de cada pergunta fica indisponível: {str(e)[:200]}")
SISTEMA = [f"GRANT USE CATALOG ON CATALOG system TO {q(SP)}"] + [f"GRANT USE SCHEMA ON SCHEMA system.{s} TO {q(SP)}" for s in ("billing", "access", "query")] + \
          [f"GRANT SELECT ON TABLE system.{t} TO {q(SP)}" for t in ("billing.usage", "billing.list_prices", "access.audit", "query.history")]
PENDENTE = []
if not sql(SISTEMA, "Tabelas de sistema", tolerante=True):
    PENDENTE.append("Admin do metastore (abas Uso do Genie e Perfis e custo):\n  " + ";\n  ".join(SISTEMA) + ";")

def acl(objeto, principal, nivel):
    api("PATCH", f"/api/2.0/permissions/{objeto}", {"access_control_list": [{**principal, "permission_level": nivel}]})

if GRUPO:
    UC = ic.grupo_uc(GRUPO)
    sql([f"GRANT USE CATALOG ON CATALOG {CATALOG} TO {q(UC)}", f"GRANT USE SCHEMA, SELECT ON SCHEMA {FQ} TO {q(UC)}"], "Grupo no schema")
    for objeto, nivel in ((f"genie/{SPACE_ID}", "CAN_RUN"), (f"warehouses/{WAREHOUSE_ID}", "CAN_USE"), (f"apps/{APP_NAME}", "CAN_USE")):
        acl(objeto, {"group_name": GRUPO}, nivel)
    print(f"Grupo {GRUPO}: app (CAN USE), Genie (CAN RUN), warehouse (CAN USE); {UC}: SELECT no schema")
for e in [x.strip() for x in EMBAIXADORES.split(",") if x.strip()]:
    try:
        for objeto, nivel in ((f"apps/{APP_NAME}", "CAN_USE"), (f"genie/{SPACE_ID}", "CAN_RUN"), (f"warehouses/{WAREHOUSE_ID}", "CAN_USE")):
            acl(objeto, {"user_name": e}, nivel)
        print(f"Embaixador {e}: app, Genie e warehouse")
    except Exception as ex:
        print(f"Aviso: não foi possível dar acesso a {e} (o usuário existe no workspace?): {str(ex)[:200]}")

# COMMAND ----------

print("== 6. Lembrete")
ALERTA = estado_get("alert_id")
if DESTINO_ALERTA and not ALERTA:
    ALERTA = api("POST", "/api/2.0/alerts", ic.montar_alerta(WAREHOUSE_ID, FQ, APP_URL, DESTINO_ALERTA)).get("id", "")
    estado_set("alert_id", ALERTA)
print(f"Alerta: {ALERTA or 'não configurado'}")

# COMMAND ----------

resumo = f"Pronto. App: {APP_URL}"
if PENDENTE:
    resumo += "\n\nPeça a outros admins:\n" + "\n".join(PENDENTE)
print(resumo)
dbutils.notebook.exit(json.dumps({"app_url": APP_URL, "space_id": SPACE_ID, "pendente": PENDENTE}, ensure_ascii=False))
