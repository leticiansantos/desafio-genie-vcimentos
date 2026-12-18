# Databricks notebook source
# MAGIC %md
# MAGIC # Desafio Genie Votorantim Cimentos · instalação
# MAGIC
# MAGIC Instala o app **neste workspace**, sem nada na sua máquina. Há dois jeitos de rodar:
# MAGIC
# MAGIC | Como o kit chegou | O que fazer |
# MAGIC |---|---|
# MAGIC | **Git folder** | Abra o `databricks.yml`, clique em **Deploy** e rode o job **Desafio Genie VC · instalar** (▶ em *Bundle resources*). |
# MAGIC | **Zip importado** (Workspace → Import) | Preencha os campos no topo deste notebook e clique em **Run all**. |
# MAGIC
# MAGIC Campos vazios usam `install/vc-cliente.env`. Pode rodar de novo quando quiser: a instalação atualiza o que existe e não
# MAGIC apaga os dados das pessoas (ficam no Lakebase).
# MAGIC
# MAGIC **Quem roda** precisa criar schema no catálogo, criar app, projeto Lakebase e endpoint de Model Serving, e dar
# MAGIC permissões no warehouse (normalmente um admin do workspace). O que pede outro admin aparece no fim, com o comando exato.
# MAGIC Detalhes: `docs/01-instalacao.md`, `docs/02-dados-e-acessos.md` e `docs/04-componentes-databricks.md`.

# COMMAND ----------

CAMPOS = [
    ("CATALOG", "Catálogo (precisa existir)"),
    ("SCHEMA", "Schema do programa"),
    ("WAREHOUSE_ID", "ID do SQL warehouse serverless"),
    ("APP_NAME", "Nome do app"),
    ("APP_SPACE", "App Space do micro app (- = app normal)"),
    ("LAKEBASE_PROJECT", "Projeto Lakebase"),
    ("PARTICIPANTES_GROUP", "Grupo de participantes (users = todos)"),
    ("EMBAIXADORES", "E-mails dos embaixadores (vírgula)"),
    ("DESTINO_ALERTA", "Alerta de prazos: dest:<id> do Teams (opcional)"),
    ("GENIE_GERAL_SPACE_ID", "Agente VC em números (vazio = cria)"),
]
for nome, rotulo in CAMPOS:
    dbutils.widgets.text(nome, "", rotulo)

# COMMAND ----------

import glob, json, os, re, shutil, subprocess, sys, tempfile, time
from databricks.sdk import WorkspaceClient

w = WorkspaceClient()
NB = dbutils.notebook.entry_point.getDbutils().notebook().getContext().notebookPath().get()
ROOT = "/Workspace" + os.path.dirname(NB)
sys.path.insert(0, f"{ROOT}/scripts")
import importlib, instalador_vc as ic
importlib.reload(ic)

EU = w.current_user.me().user_name
HOST = w.config.host.rstrip("/")
WORKSPACE_ID = str(w.get_workspace_id())
envs = sorted(glob.glob(f"{ROOT}/install/*-cliente.env"))
ENV = ic.ler_env(envs[0]) if envs else {}

def cfg(nome, padrao=""):
    v = dbutils.widgets.get(nome).strip() if nome in dict(CAMPOS) else ""
    return v or ENV.get(nome, "").strip() or padrao

def api(metodo, caminho, corpo=None, query=None):
    return w.api_client.do(metodo, caminho, body=corpo, query=query) or {}

def existe(caminho, query=None):
    try:
        return api("GET", caminho, query=query)
    except Exception as e:
        if any(s in str(e).lower() for s in ("does not exist", "not found", "404")):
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

ler = lambda rel: open(f"{ROOT}/{rel}", encoding="utf-8").read()
CATALOG = cfg("CATALOG", ic.CATALOGO_VC)
SCHEMA = cfg("SCHEMA", "desafio_genie")
FQ, FQS = f"{CATALOG}.{SCHEMA}", f"{CATALOG}.{SCHEMA}_sistema"
APP_NAME = cfg("APP_NAME", "desafio-genie-vcimentos")
# "-" (or "nenhum") in the field overrides the kit's App Space: normal app with its own compute (plan B).
APP_SPACE = "" if cfg("APP_SPACE").lower() in ("-", "nenhum", "none") else cfg("APP_SPACE")
LAKEBASE_PROJECT = cfg("LAKEBASE_PROJECT", APP_NAME)
PG_SCHEMA = ENV.get("PG_SCHEMA") or "desafio"
GRUPO = cfg("PARTICIPANTES_GROUP", "users")
EMBAIXADORES = cfg("EMBAIXADORES", EU)
DESTINO_ALERTA = cfg("DESTINO_ALERTA")
EMPRESA_JSON = f"{ROOT}/{ENV.get('EMPRESA_JSON') or 'dados/vc.json'}"
AREAS = json.loads(ic.trocar_catalogo(ler(ENV.get("AREAS_JSON") or "vc/areas.json"), CATALOG))
VC_GERAL = AREAS["catalogo_geral"]

WAREHOUSE_ID = cfg("WAREHOUSE_ID")
if not WAREHOUSE_ID:
    whs = sorted(api("GET", "/api/2.0/sql/warehouses").get("warehouses", []), key=lambda x: (not x.get("enable_serverless_compute"), x.get("name", "")))
    assert whs, "Nenhum SQL warehouse neste workspace: crie um serverless pequeno e informe o ID."
    WAREHOUSE_ID = whs[0]["id"]

# Models without ADI (docs/04): only models hosted by Databricks and the Whisper of this workspace.
# Each endpoint is checked by name: the endpoint list may leave out the models hosted by Databricks.
EPS = {}
def endpoint(nome):
    if nome and nome not in EPS:
        EPS[nome] = existe(f"/api/2.0/serving-endpoints/{nome}")
    return EPS.get(nome) if nome else None
primeiro = lambda *ns: next((n for n in ns if endpoint(n)), "")
MODELOS = {
    "default": primeiro(ENV.get("MODEL_DEFAULT"), "databricks-gpt-oss-120b"),
    "fast": primeiro(ENV.get("MODEL_FAST"), "databricks-llama-4-maverick"),
    "stt": ENV.get("MODEL_STT") or "vc-stt",
    "tts": primeiro(ENV.get("MODEL_TTS")),
}
for k in ("default", "fast"):
    if not MODELOS[k]:
        print(f"Aviso: modelo {ENV.get('MODEL_' + k.upper())} não existe neste workspace; a banca do Genie Pitch fica sem ele (docs/04).")

print(f"Workspace: {HOST} (id {WORKSPACE_ID})\nDestino: {FQ} · app {APP_NAME} · Lakebase {LAKEBASE_PROJECT} · warehouse {WAREHOUSE_ID}")
print(f"Implantação: {'micro app no App Space ' + APP_SPACE if APP_SPACE else 'app normal (compute próprio)'}")
print(f"Grupo: {GRUPO} · embaixadores: {EMBAIXADORES}")
print("Modelos: " + ", ".join(f"{k}={v or '—'}" for k, v in MODELOS.items()))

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

def sql_parametros(stmt, parametros):
    """One parameterized statement, waiting until it finishes; any state other than SUCCEEDED is an error (never an empty result)."""
    r = api("POST", "/api/2.0/sql/statements/", {"statement": stmt, "warehouse_id": WAREHOUSE_ID, "wait_timeout": "50s",
                                                  "on_wait_timeout": "CONTINUE", "parameters": parametros})
    while r.get("status", {}).get("state") in ("PENDING", "RUNNING"):
        time.sleep(3)
        r = api("GET", f"/api/2.0/sql/statements/{r['statement_id']}")
    if r.get("status", {}).get("state") != "SUCCEEDED":
        raise RuntimeError(f"Estado da instalação: {json.dumps(r.get('status', r))[:800]}")
    return r

def estado_get(item):
    r = sql_parametros(f"SELECT valor FROM {FQ}.instalacao_estado WHERE item = :item", [{"name": "item", "value": item}])
    linhas = r.get("result", {}).get("data_array") or []
    return linhas[0][0] if linhas else ""

def estado_set(item, valor):
    sql_parametros(f"MERGE INTO {FQ}.instalacao_estado t USING (SELECT :item AS item, :valor AS valor) s ON t.item = s.item "
                   "WHEN MATCHED THEN UPDATE SET valor = s.valor WHEN NOT MATCHED THEN INSERT *",
                   [{"name": "item", "value": item}, {"name": "valor", "value": valor}])

PENDENTE = []
def pendencia(texto):
    """Records a step for another admin and prints it right away: an error later in the notebook must not hide it."""
    PENDENTE.append(texto)
    print("PENDÊNCIA (outro admin):\n- " + texto)

# COMMAND ----------

print("== 1. Schema do programa e dados do VC em números")
OUT = tempfile.mkdtemp()
# Only missoes.json is used (the app's program texts): the VC install has no synthetic plant.
gerar = subprocess.run([sys.executable, "-I", f"{ROOT}/dados/gerar_dados.py", EMPRESA_JSON, OUT, FQ], capture_output=True, text=True)
if gerar.returncode != 0:
    raise RuntimeError(f"gerar_dados.py falhou (código {gerar.returncode}):\n{(gerar.stderr or gerar.stdout)[-1500:]}")
sql([f"CREATE SCHEMA IF NOT EXISTS {FQ} COMMENT 'Desafio Genie: tabelas do programa'",
     f"CREATE TABLE IF NOT EXISTS {FQ}.instalacao (item STRING, valor STRING) COMMENT 'Desafio Genie Votorantim Cimentos'",
     f"CREATE TABLE IF NOT EXISTS {FQ}.instalacao_estado (item STRING, valor STRING) COMMENT 'Desafio Genie: ids da instalação (agente, alerta)'"], "Schema")
# Public investor relations data of VC (3Q26 results and 2025 Integrated Report): 6 tables in <catalog>.vc_geral.
sql(ic.dividir_sql(ic.trocar_catalogo(ler("vc/vc-geral/vc-geral.sql"), CATALOG)), "VC em números")

# COMMAND ----------

print("== 2. Agente VC em números (Genie do programa)")
espaco, titulo, desc = ic.montar_agente(json.loads(ler("vc/agente-vc-em-numeros.json")), VC_GERAL)
SPACE_ID = cfg("GENIE_GERAL_SPACE_ID") or estado_get("space_id")
if SPACE_ID and existe(f"/api/2.0/genie/spaces/{SPACE_ID}"):
    # The title is not sent on update (renaming fails when another space has the same title in the folder).
    api("PATCH", f"/api/2.0/genie/spaces/{SPACE_ID}", {"serialized_space": espaco, "description": desc})
else:
    SPACE_ID = api("POST", "/api/2.0/genie/spaces", {"warehouse_id": WAREHOUSE_ID, "serialized_space": espaco, "title": titulo, "description": desc})["space_id"]
estado_set("space_id", SPACE_ID)
print(f"space_id={SPACE_ID} ({titulo})")

# COMMAND ----------

print("== 3. Acessos dos participantes no Unity Catalog")
UC_GRUPO = ic.grupo_uc(GRUPO)
agora, por_area = ic.sql_acessos(UC_GRUPO, AREAS)
if not sql(agora, f"VC em números e planilhas ({UC_GRUPO})", tolerante=True):
    pendencia("Dono do catálogo (VC em números e planilhas):\n  " + ";\n  ".join(agora) + ";")
if por_area:
    pendencia("Time de dados (dados de cada área para o grupo da área no Entra ID, docs/02):\n  " + ";\n  ".join(por_area) + ";")
pendencia(f"Admin do workspace, na tela do Unity Gateway (docs/04): liberar ao grupo {UC_GRUPO} o uso de system.ai.genie_one_mcp, "
                f"{ENV.get('MODELO_SUGESTOES') or 'system.ai.llama-4-maverick'} e system.ai.microsoft_365; consentimento do Microsoft 365 no Entra ID (docs/03).")

# COMMAND ----------

print("== 4. Transcrição do Genie Pitch (Whisper em CPU)")
STT_TIPO = ENV.get("MODEL_STT_TIPO") or "whisper"
if not endpoint(MODELOS["stt"]):
    try:
        r = json.loads(dbutils.notebook.run("./Whisper", 3600, {"CATALOG": CATALOG, "SCHEMA": SCHEMA, "ENDPOINT": MODELOS["stt"]}))
        print(f"Endpoint {r['endpoint']} criado ({r['modelo']} v{r['versao']}); fica pronto em 10 a 30 minutos, em segundo plano.")
    except Exception as e:
        print(f"Aviso: não foi possível criar o endpoint {MODELOS['stt']}: {str(e)[:400]}")
        pendencia(f"Quem instala: rodar o notebook Whisper (CATALOG={CATALOG}, SCHEMA={SCHEMA}) e depois este de novo; até lá o Genie Pitch fica bloqueado.")
        MODELOS["stt"] = ""
else:
    st = endpoint(MODELOS["stt"]).get("state", {})
    print(f"Endpoint {MODELOS['stt']}: {st.get('ready')} ({st.get('config_update')})")

# COMMAND ----------

print("== 5. Lakebase")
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
    raise RuntimeError(f"O branch {BRANCH} tem {len(dbs)} bancos: informe LAKEBASE_DATABASE no install/vc-cliente.env.")
print(f"{BRANCH} · {DATABASE}")
LAKEBASE_APP = None
if APP_SPACE:
    # Micro app: postgres is not allowed as an app resource in an App Space, so the app gets the endpoint, host and
    # database as plain values and the installer creates its Postgres role (step 6).
    # Right after the project is created the branch shows up before its endpoint (and the endpoint before its host).
    leitura_escrita = lambda: [e for e in api("GET", f"/api/2.0/postgres/{BRANCH}/endpoints").get("endpoints", [])
                               if (e.get("status") or {}).get("endpoint_type", "ENDPOINT_TYPE_READ_WRITE") == "ENDPOINT_TYPE_READ_WRITE"
                               and ((e.get("status") or {}).get("hosts") or {}).get("host")]
    eps = esperar(leitura_escrita, ok=bool, minutos=10, rotulo=f"O branch {BRANCH} ainda não tem endpoint de leitura e escrita com host")
    pg_db = (api("GET", f"/api/2.0/postgres/{DATABASE}").get("status") or {}).get("postgres_database") or "databricks_postgres"
    LAKEBASE_APP = {"endpoint": eps[0]["name"], "host": eps[0]["status"]["hosts"]["host"], "database": pg_db}

# COMMAND ----------

print("== 6. App")
APP_SRC = f"{ROOT}/app/desafio-genie"
assert os.path.exists(f"{APP_SRC}/client/dist/index.html"), "O kit não tem o app compilado (client/dist): gere o kit de novo com scripts/empacotar-vc.sh."
STAGE = f"/Workspace/Users/{EU}/.desafio-genie/{APP_NAME}/app"
shutil.copytree(APP_SRC, STAGE, ignore=shutil.ignore_patterns("node_modules", ".databricks", ".env", "databricks.yml"), dirs_exist_ok=True)
shutil.rmtree(f"{STAGE}/dist", ignore_errors=True)  # server build output, rebuilt by the platform
shutil.copy(f"{OUT}/missoes.json", f"{STAGE}/config/missoes.json")
# VC configuration that travels with the app (same files as install.sh): areas, workshop cases, brand, program picture, prize.
open(f"{STAGE}/config/areas.json", "w", encoding="utf-8").write(json.dumps(AREAS, ensure_ascii=False, indent=1))
casos = json.loads(ic.trocar_catalogo(ler(ENV.get("CASOS_JSON") or "vc/casos.json"), CATALOG))
assert casos.get("casos") and casos.get("workshops"), "casos.json sem casos ou workshops"
open(f"{STAGE}/config/casos.json", "w", encoding="utf-8").write(json.dumps(casos, ensure_ascii=False, indent=1))
for chave, padrao, destino in (("MARCA_LOGO", "vc/marca.png", "marca-logo.png"), ("MARCA_LOGO_ESCURO", "vc/marca-escuro.png", "marca-logo-escuro.png"), ("PROGRAMA_IMAGEM", "vc/mais-ia-logo.png", "programa.png"),
                               ("PROGRAMA_IMAGEM_EN", "vc/mais-ai-logo.png", "programa-en.png"),
                               ("PREMIO_CAMISETA", "vc/premio-camiseta.jpg", "premio-camiseta.jpg")):
    shutil.copy(f"{ROOT}/{ENV.get(chave) or padrao}", f"{STAGE}/config/{destino}")
print(f"Config: {len(AREAS['areas'])} áreas, {len(casos['casos'])} casos, marca, imagem do programa e prêmio")

app = existe(f"/api/2.0/apps/{APP_NAME}")
c = {"app": APP_NAME, "host": HOST, "branch": BRANCH, "database": DATABASE, "space": SPACE_ID, "pg": PG_SCHEMA, "emb": EMBAIXADORES,
     "grupo": GRUPO, "warehouse_id": WAREHOUSE_ID, "uc_schema": FQ, "uc_schema_sistema": FQS, "app_url": (app or {}).get("url", ""),
     "modelos": MODELOS, "stt_tipo": STT_TIPO if MODELOS["stt"] else "", "lakebase": LAKEBASE_APP,
     "jornada": ENV.get("JORNADA") or "dados", "dados_abas": ENV.get("DADOS_ABAS") or "casos,chat", "marca_cor": ENV.get("MARCA_COR") or "#14224A",
     "genie_geral_space_id": SPACE_ID, "modelo_sugestoes": ENV.get("MODELO_SUGESTOES") or "system.ai.llama-4-maverick",
     "genie_one_workspace_id": WORKSPACE_ID, "uso_workspaces": ENV.get("GENIE_USO_WORKSPACES") or WORKSPACE_ID}
ESCOPOS = ["genie", "ai-gateway", "sql", "files"]
corpo = {"name": APP_NAME, "description": "Desafio Genie Votorantim Cimentos: jornada Seus dados e Genie Pitch",
         "resources": ic.preparar_app(STAGE, c)}
if APP_SPACE:
    # In an App Space the user authorization scopes belong to the space (the app may set only name, description,
    # space and resources).
    permitidos = (existe(f"/api/2.0/app-spaces/{APP_SPACE}") or {}).get("user_api_scopes", [])
    faltam = [s for s in ESCOPOS if s not in permitidos and not (s == "sql" and "sql:restricted-query" in permitidos)]
    if faltam:
        print(f"Aviso: o App Space {APP_SPACE} não permite {', '.join(faltam)} (permitidos: {', '.join(permitidos) or 'nenhum'}). "
              "Sem genie o VC em números falha; sem ai-gateway, o Genie One e o SharePoint; sem files e sql, as planilhas.")
else:
    corpo["user_api_scopes"] = ESCOPOS
if app:
    if APP_SPACE and app.get("space") not in (None, APP_SPACE):
        print(f"Aviso: o app {APP_NAME} já existe no App Space {app.get('space')} e não muda de space; para usar {APP_SPACE}, use outro APP_NAME.")
    if app.get("space"):
        # Apps in a space take changes only through an app update (the legacy PATCH is refused), and only these fields.
        api("POST", f"/api/2.0/apps/{APP_NAME}/update", {"update_mask": "description,resources",
                                                        "app": {"description": corpo["description"], "resources": corpo["resources"]}})
        esperar(lambda: api("GET", f"/api/2.0/apps/{APP_NAME}/update"), ok=lambda r: r.get("status", {}).get("state") == "SUCCEEDED",
                falha=lambda r: r.get("status", {}).get("state") == "FAILED", minutos=10, rotulo="Atualização do app no space")
    else:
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
SP = app.get("service_principal_client_id", "")
if APP_SPACE:
    # The Postgres role the postgres resource would create: the app's service principal, with Lakebase OAuth.
    # Superuser of this database only, because the app creates and migrates its own schema (dedicated project).
    role_id = f"dbrx-apps-{SP}"
    if not existe(f"/api/2.0/postgres/{BRANCH}/roles/{role_id}"):
        api("POST", f"/api/2.0/postgres/{BRANCH}/roles", {"spec": {"identity_type": "SERVICE_PRINCIPAL", "postgres_role": SP,
            "auth_method": "LAKEBASE_OAUTH_V1", "membership_roles": ["DATABRICKS_SUPERUSER"]}}, query={"role_id": role_id})
        esperar(lambda: existe(f"/api/2.0/postgres/{BRANCH}/roles/{role_id}"), ok=bool, minutos=5, rotulo="Role do app no Lakebase")
    print(f"Lakebase: role {role_id} do app pronta")
    # The app reads the warehouse with its own identity (no sql_warehouse resource in a space): CAN_USE before it starts.
    api("PATCH", f"/api/2.0/permissions/warehouses/{WAREHOUSE_ID}", {"access_control_list": [{"service_principal_name": SP, "permission_level": "CAN_USE"}]})
if not c["app_url"]:  # first install: the URL exists only after the app is created
    c["app_url"] = app.get("url", "")
    ic.preparar_app(STAGE, c)
# Files just written through /Workspace take a moment to show up in the workspace API, which the deployment reads.
visivel = lambda: all(existe("/api/2.0/workspace/get-status", query={"path": f"{STAGE[len('/Workspace'):]}/{f}"}) for f in ("app.yaml", "package.json", "client/dist/index.html", "config/casos.json"))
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

print("== 7. Permissões")
q = lambda nome: f"`{nome}`"
APP_GRANTS = [f"GRANT USE CATALOG ON CATALOG {CATALOG} TO {q(SP)}", f"GRANT USE SCHEMA ON SCHEMA {FQ} TO {q(SP)}",
              f"GRANT USE SCHEMA, SELECT ON SCHEMA {VC_GERAL} TO {q(SP)}"]
if not sql(APP_GRANTS, "App no schema do programa e no VC em números", tolerante=True):
    pendencia("Dono do catálogo (o app lê o schema do programa e o VC em números):\n  " + ";\n  ".join(APP_GRANTS) + ";")
# The VC em números agent is the program Genie: the app reads it and updates nothing, so CAN_RUN is enough for the app.
api("PATCH", f"/api/2.0/permissions/genie/{SPACE_ID}", {"access_control_list": [{"service_principal_name": SP, "permission_level": "CAN_RUN"}]})
# "Esta pergunta" card: the app reads the Genie queries each person runs on the warehouse (Query History API needs CAN MONITOR).
try:
    api("PATCH", f"/api/2.0/permissions/warehouses/{WAREHOUSE_ID}", {"access_control_list": [{"service_principal_name": SP, "permission_level": "CAN_MONITOR"}]})
    print("App: vê as consultas do Genie no warehouse (CAN MONITOR), para o custo de cada pergunta")
except Exception as e:
    print(f"Aviso: sem CAN MONITOR no warehouse para o app; o custo de cada pergunta fica indisponível: {str(e)[:200]}")
SISTEMA = [f"GRANT USE CATALOG ON CATALOG system TO {q(SP)}"] + [f"GRANT USE SCHEMA ON SCHEMA system.{s} TO {q(SP)}" for s in ("billing", "access", "query")] + \
          [f"GRANT SELECT ON TABLE system.{t} TO {q(SP)}" for t in ("billing.usage", "billing.list_prices", "access.audit", "query.history")]
if not sql(SISTEMA, "Tabelas de sistema", tolerante=True):
    pendencia("Admin do metastore (abas Uso do Genie e Perfis e custo):\n  " + ";\n  ".join(SISTEMA) + ";")
# Least privilege: the app reads two filtered views (Genie question events; query metrics without the SQL text) in a schema
# apart from the participants' one, and the direct SELECT on audit and query history is revoked.
if sql(ic.sql_views_sistema(FQ, FQS, SP), "Views filtradas do sistema", tolerante=True):
    REVOKE = [f"REVOKE SELECT ON TABLE system.access.audit FROM {q(SP)}", f"REVOKE SELECT ON TABLE system.query.history FROM {q(SP)}"]
    if sql(REVOKE, "Sem acesso direto à auditoria", tolerante=True):
        print(f"App: lê só as views {FQS}.sys_genie_audit e sys_query_metricas")
    else:
        pendencia("Admin da conta ou do metastore (o app já lê só as views filtradas):\n  " + ";\n  ".join(REVOKE) + ";")

# Permission levels, low to high: a PATCH replaces the person's direct level, so it must never lower a higher one
# (an ambassador who manages the warehouse, the installer who owns the app).
NIVEL = {"CAN_VIEW": 1, "CAN_READ": 1, "CAN_USE": 2, "CAN_RUN": 2, "CAN_QUERY": 2, "CAN_MONITOR": 3, "CAN_EDIT": 3, "CAN_MANAGE": 4, "IS_OWNER": 5}

def acl(objeto, principal, nivel):
    """Gives `nivel` on the object unless the principal already has that level or a higher one. Returns True if it changed."""
    chave, alvo = next(iter(principal.items()))
    atual = 0
    for entrada in api("GET", f"/api/2.0/permissions/{objeto}").get("access_control_list", []):
        if entrada.get(chave) == alvo:
            atual = max([NIVEL.get(x.get("permission_level"), 0) for x in entrada.get("all_permissions", [])] + [atual])
    if atual >= NIVEL[nivel]:
        return False
    api("PATCH", f"/api/2.0/permissions/{objeto}", {"access_control_list": [{**principal, "permission_level": nivel}]})
    return True

def acl_todos(principal, rotulo, objetos):
    """Each object on its own: one that fails does not skip the others. Returns the ones that failed."""
    falhas = []
    for objeto, nivel in objetos:
        try:
            acl(objeto, principal, nivel)
        except Exception as ex:
            falhas.append(objeto)
            print(f"Aviso: {rotulo} sem {nivel} em {objeto}: {str(ex)[:200]}")
    return falhas

if GRUPO:
    # USE CATALOG for the group was already requested in step 3 (pending when the installer does not own the catalog).
    GRUPO_SQL = [f"GRANT USE SCHEMA, SELECT ON SCHEMA {FQ} TO {q(UC_GRUPO)}"]
    if not sql(GRUPO_SQL, "Grupo no schema do programa", tolerante=True):
        pendencia("Dono do catálogo (participantes leem o schema do programa):\n  " + ";\n  ".join(GRUPO_SQL) + ";")
    falhas = acl_todos({"group_name": GRUPO}, f"grupo {GRUPO}", ((f"genie/{SPACE_ID}", "CAN_RUN"), (f"warehouses/{WAREHOUSE_ID}", "CAN_USE"), (f"apps/{APP_NAME}", "CAN_USE")))
    if falhas:
        pendencia(f"Admin do workspace: dar ao grupo {GRUPO} CAN_RUN no VC em números, CAN_USE no warehouse e CAN_USE no app (falhou em: {', '.join(falhas)}).")
    print(f"Grupo {GRUPO}: app (CAN USE), VC em números (CAN RUN), warehouse (CAN USE); {UC_GRUPO}: SELECT no schema do programa")
for e in [x.strip() for x in EMBAIXADORES.split(",") if x.strip()]:
    falhas = acl_todos({"user_name": e}, f"embaixador {e}", ((f"apps/{APP_NAME}", "CAN_USE"), (f"genie/{SPACE_ID}", "CAN_RUN"), (f"warehouses/{WAREHOUSE_ID}", "CAN_USE")))
    print(f"Embaixador {e}: " + ("app, VC em números e warehouse" if not falhas else f"sem acesso em {', '.join(falhas)} (o usuário existe no workspace?)"))

# COMMAND ----------

print("== 8. Alerta de prazos")
ALERTA = estado_get("alert_id")
if DESTINO_ALERTA and not ALERTA:
    datas = [ENV.get(k) or p for k, p in (("FASE1_FIM", "2026-12-24"), ("FASE2_INICIO", "2027-01-05"), ("FASE2_FIM", "2027-01-27"))]
    try:
        ALERTA = api("POST", "/api/2.0/alerts", ic.montar_alerta_jornada(WAREHOUSE_ID, APP_URL, DESTINO_ALERTA, *datas)).get("id", "")
        estado_set("alert_id", ALERTA)
    except Exception as ex:
        ALERTA = ""
        pendencia(f"Quem instala: o alerta de prazos não foi criado ({str(ex)[:300]}). Confira DESTINO_ALERTA ({DESTINO_ALERTA}) e rode este notebook de novo.")
print(f"Alerta: {ALERTA or 'não configurado'}")

# COMMAND ----------

resumo = f"Pronto. App: {APP_URL}"
if PENDENTE:
    resumo += "\n\nPeça a outros admins:\n- " + "\n- ".join(PENDENTE)
print(resumo)
dbutils.notebook.exit(json.dumps({"app_url": APP_URL, "space_id": SPACE_ID, "pendente": PENDENTE}, ensure_ascii=False))
