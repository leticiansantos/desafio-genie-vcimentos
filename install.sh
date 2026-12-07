#!/usr/bin/env bash
# Instala ou atualiza o app Desafio Genie num workspace. Uso: ./install.sh install/<empresa>.env [--yes]
# Idempotente: pode rodar de novo para atualizar dados, Genie, app e permissões.
# SO_APP=1 ./install.sh ... republica só o app (pula dados e Genie; usa o space_id já instalado).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="${1:?Informe o arquivo install/<empresa>.env}"
YES="${2:-}"
# shellcheck disable=SC1090
source "$ENV_FILE"
: "${PROFILE:?PROFILE vazio}" "${CATALOG:?CATALOG vazio}" "${SCHEMA:?SCHEMA vazio}" "${WAREHOUSE_ID:?WAREHOUSE_ID vazio}"
: "${APP_NAME:?APP_NAME vazio}" "${LAKEBASE_PROJECT:?LAKEBASE_PROJECT vazio}" "${EMPRESA_JSON:?EMPRESA_JSON vazio}"
PG_SCHEMA="${PG_SCHEMA:-missoes}"
FQ="$CATALOG.$SCHEMA"
# The filtered system views live apart: participants get SELECT on the program schema, never on these views.
FQS="${FQ}_sistema"
STATE_DIR="$ROOT/install/.estado"; mkdir -p "$STATE_DIR"
STATE="$STATE_DIR/$(basename "$ENV_FILE" .env).json"
db() { databricks "$@" --profile "$PROFILE"; }
py() { python3 -I "$@"; }
state_get() { [ -f "$STATE" ] && py -c 'import json,sys; print(json.load(open(sys.argv[1])).get(sys.argv[2],""))' "$STATE" "$1" || true; }
state_set() { py -c 'import json,sys,os; p=sys.argv[1]; d=json.load(open(p)) if os.path.exists(p) else {}; d[sys.argv[2]]=sys.argv[3]; json.dump(d,open(p,"w"),indent=1)' "$STATE" "$1" "$2"; }

HOST="$(db auth describe -o json | py -c 'import json,sys; print(json.load(sys.stdin)["details"]["host"].rstrip("/"))')"
echo "Workspace: $HOST"
echo "Empresa: $(py -c 'import json,sys; print(json.load(open(sys.argv[1]))["empresa"])' "$ROOT/$EMPRESA_JSON")"
echo "Destino: $FQ · app $APP_NAME · Lakebase $LAKEBASE_PROJECT · grupo ${PARTICIPANTES_GROUP:-(nenhum)}"
if [ "$YES" != "--yes" ]; then read -r -p "Continuar? [s/N] " r; [ "$r" = "s" ] || exit 1; fi
# Whisper served in the workspace (accounts without Gemini): the endpoint must exist before the bundle points to it.
if [ "${MODEL_STT_TIPO:-}" = "whisper" ] && [ -n "${MODEL_STT:-}" ] && ! db serving-endpoints get "$MODEL_STT" >/dev/null 2>&1; then
  echo "O endpoint de transcrição $MODEL_STT não existe neste workspace. Crie-o uma vez com scripts/registrar_whisper.py (ver docs/04-componentes-databricks.md) ou deixe MODEL_STT vazio." >&2
  exit 1
fi

OUT="$(mktemp -d)"
py "$ROOT/dados/gerar_dados.py" "$ROOT/$EMPRESA_JSON" "$OUT" "$FQ" >/dev/null
if [ "${SO_APP:-}" = "1" ]; then
SPACE_ID="$(state_get space_id)"; : "${SPACE_ID:?SO_APP=1 precisa de uma instalação completa antes (space_id no estado)}"
echo "== 1 e 2. Dados e Genie: mantidos (space_id=$SPACE_ID)"
else
echo "== 1. Schema do programa"
printf "CREATE SCHEMA IF NOT EXISTS %s COMMENT 'Desafio Genie: tabelas do programa';\n" "$FQ" > "$OUT/schema.sql"
py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/schema.sql"
if [ "${JORNADA:-}" = "dados" ]; then
  # Company install: no synthetic plant. The schema only keeps the program tables (calendar, views); the program Genie is the
  # "VC em números" agent over the public investor relations data (GENIE_GERAL_SPACE_ID).
  printf "CREATE TABLE IF NOT EXISTS %s.instalacao (item STRING, valor STRING) COMMENT 'Desafio Genie Votorantim Cimentos';\n" "$FQ" > "$OUT/instalacao.sql"
  py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/instalacao.sql" | tail -1
elif [ "${SETUP_MODO:-}" = "wizard" ]; then
  # Template install: the industry tables are created by the app (its service principal owns them) when the wizard ends.
  printf "CREATE TABLE IF NOT EXISTS %s.instalacao (item STRING, valor STRING) COMMENT 'Desafio Genie: instalação pelo template, configuração no app';\nINSERT INTO %s.instalacao SELECT 'situacao', 'aguardando a configuração no app' WHERE NOT EXISTS (SELECT 1 FROM %s.instalacao);\n" "$FQ" "$FQ" "$FQ" > "$OUT/instalacao.sql"
  py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/instalacao.sql" | tail -1
  export GENIE_MINIMO=1
else
  py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/tabelas.sql" | tail -1
fi

echo "== 2. Genie do programa"
if [ "${JORNADA:-}" = "dados" ]; then
  : "${GENIE_GERAL_SPACE_ID:?Crie o agente VC em números (scripts/criar_agente_vc.py) e preencha GENIE_GERAL_SPACE_ID}"
  SPACE_ID="$GENIE_GERAL_SPACE_ID"; state_set space_id "$SPACE_ID"; echo "space_id=$SPACE_ID (VC em números)"
else
EMP_CURTA="$(py -c 'import json,sys; print(json.load(open(sys.argv[1]))["empresa_curta"])' "$ROOT/$EMPRESA_JSON")"
SPACE_ID="$(state_get space_id)"
export OPERACAO_DESC="$(py -c 'import json,sys; print(json.load(open(sys.argv[1])).get("usina",{}).get("descricao","usina siderúrgica"))' "$ROOT/$EMPRESA_JSON")"
export OPERACAO_ROTULO="$(py -c 'import json,sys; print(json.load(open(sys.argv[1])).get("usina",{}).get("rotulo","usina fictícia"))' "$ROOT/$EMPRESA_JSON")"
export VOC_JSON="$OUT/vocabulario.json"
SPACE_ID="$(py "$ROOT/scripts/criar_genie.py" "$PROFILE" "$WAREHOUSE_ID" "$FQ" "$EMP_CURTA" ${SPACE_ID:+"$SPACE_ID"})"
state_set space_id "$SPACE_ID"; echo "space_id=$SPACE_ID"
fi
fi

echo "== 3. Lakebase"
if ! PROJ="$(db postgres get-project "projects/$LAKEBASE_PROJECT" -o json 2>/dev/null)"; then db postgres create-project "$LAKEBASE_PROJECT" >/dev/null
elif [ -n "$(printf '%s' "$PROJ" | py -c 'import json,sys; print(json.load(sys.stdin).get("delete_time",""))')" ]; then
  # An uninstalled project stays in the trash for 7 days under the same name.
  echo "O projeto Lakebase $LAKEBASE_PROJECT foi apagado e ainda está na lixeira. Recupere com" >&2
  echo "  databricks postgres undelete-project projects/$LAKEBASE_PROJECT --profile $PROFILE" >&2
  echo "ou use outro LAKEBASE_PROJECT no arquivo de instalação." >&2; exit 1
fi
# Never guess: without the production branch, or with more than one database, stop and ask the admin.
BRANCH="$(db postgres list-branches "projects/$LAKEBASE_PROJECT" -o json | py -c 'import json,sys; b=[x["name"] for x in json.load(sys.stdin) if x["name"].endswith("/production")]; print(b[0] if b else "")')"
[ -n "$BRANCH" ] || { echo "O projeto Lakebase $LAKEBASE_PROJECT não tem o branch production. Crie ou ajuste antes de instalar." >&2; exit 1; }
DATABASE="${LAKEBASE_DATABASE:-$(db postgres list-databases "$BRANCH" -o json | py -c 'import json,sys; d=json.load(sys.stdin); print(d[0]["name"] if len(d) == 1 else "")')}"
[ -n "$DATABASE" ] || { echo "O branch $BRANCH tem mais de um banco: informe LAKEBASE_DATABASE no arquivo de instalação." >&2; exit 1; }
echo "$BRANCH · $DATABASE"

echo "== 4. App"
# O client é compilado aqui e vai pronto: o proxy npm da plataforma não tem todos os pacotes só do client
# (mesmo padrão do Process Discovery). O .env local nunca sai da máquina.
APP_SRC="$ROOT/app/desafio-genie"
( cd "$APP_SRC" && npm ci --no-audit --no-fund >/dev/null && npm run typecheck >/dev/null && npm run build >/dev/null )
[ -f "$APP_SRC/client/dist/index.html" ] || { echo "client/dist/index.html não foi gerado" >&2; exit 1; }
STAGE="$(mktemp -d)/app"
rsync -a --exclude node_modules --exclude /dist --exclude /.databricks --exclude /.env "$APP_SRC/" "$STAGE/"
cp "$OUT/missoes.json" "$STAGE/config/missoes.json"
# "Seus dados" journey (JORNADA=dados): the company areas and, optionally, the brand logo travel with the install (files outside the repository).
copiar_cfg() { [ -n "$1" ] || return 0; case "$1" in /*) A="$1" ;; *) A="$ROOT/$1" ;; esac; [ -f "$A" ] || { echo "Arquivo não encontrado: $A" >&2; exit 1; }; cp "$A" "$STAGE/config/$2"; echo "Config: $2 de $(basename "$A")"; }
copiar_cfg "${AREAS_JSON:-}" areas.json
case "${MARCA_LOGO:-}" in *.png|*.PNG) copiar_cfg "$MARCA_LOGO" marca-logo.png ;; *) copiar_cfg "${MARCA_LOGO:-}" marca-logo.svg ;; esac
# Picture of the company program shown on the home page and About (optional).
copiar_cfg "${PROGRAMA_IMAGEM:-}" programa.png
copiar_cfg "${PREMIO_CAMISETA:-}" premio-camiseta.jpg
# "Seus casos" (only with CHAT_DADOS=1): the company's workshop case catalog stays outside the repository and comes from CASOS_JSON.
if [ -n "${CASOS_JSON:-}" ]; then
  case "$CASOS_JSON" in /*) CASOS_ARQ="$CASOS_JSON" ;; *) CASOS_ARQ="$ROOT/$CASOS_JSON" ;; esac
  [ -f "$CASOS_ARQ" ] || { echo "CASOS_JSON não encontrado: $CASOS_ARQ" >&2; exit 1; }
  py -c 'import json,sys; d=json.load(open(sys.argv[1], encoding="utf-8")); assert d.get("casos") and d.get("workshops"), "casos.json sem casos ou workshops"' "$CASOS_ARQ"
  cp "$CASOS_ARQ" "$STAGE/config/casos.json"; echo "Casos: $(py -c 'import json,sys; print(len(json.load(open(sys.argv[1], encoding="utf-8"))["casos"]))' "$CASOS_ARQ") casos de $(basename "$CASOS_ARQ")"
fi
GENIE_USO_DEMO="${GENIE_USO_DEMO:-}" GENIE_USO_WORKSPACES="${GENIE_USO_WORKSPACES:-}" WAREHOUSE_ID="$WAREHOUSE_ID" UC_SCHEMA="$FQ" UC_SCHEMA_SISTEMA="$FQS" APP_URL_ANTERIOR="$(state_get app_url)" SIMULACAO_PONTUA="${SIMULACAO_PONTUA:-}" MODEL_DEFAULT="${MODEL_DEFAULT:-}" MODEL_FAST="${MODEL_FAST:-}" PG_COPIAR_DE="${PG_COPIAR_DE:-}" SETUP_MODO="${SETUP_MODO:-}" PARTICIPANTES_GROUP="${PARTICIPANTES_GROUP:-}" MODEL_STT="${MODEL_STT:-}" MODEL_STT_TIPO="${MODEL_STT_TIPO:-}" MODEL_TTS="${MODEL_TTS:-}" CHAT_DADOS="${CHAT_DADOS:-}" DADOS_ABAS="${DADOS_ABAS:-}" JORNADA="${JORNADA:-}" MARCA_COR="${MARCA_COR:-}" GENIE_GERAL_SPACE_ID="${GENIE_GERAL_SPACE_ID:-}" MODELO_SUGESTOES="${MODELO_SUGESTOES:-}" GENIE_ONE_WORKSPACE_ID="${GENIE_ONE_WORKSPACE_ID:-}" \
py - "$STAGE" "$APP_NAME" "$HOST" "$BRANCH" "$DATABASE" "$SPACE_ID" "$PG_SCHEMA" "${EMBAIXADORES:-}" <<'PYEOF'
import sys, re, json, os
stage, app, host, branch, database, space, pg, emb = sys.argv[1:9]
url = os.environ.get('APP_URL_ANTERIOR', ''); sim = '1' if os.environ.get('SIMULACAO_PONTUA') == '1' else ''
pk = json.load(open(f"{stage}/package.json", encoding="utf-8"))
for dep in ("@fontsource-variable/dm-sans",):  # só do client, já compilado em client/dist
    pk["dependencies"].pop(dep, None)
pk["scripts"]["build"] = "npm run build:server"
json.dump(pk, open(f"{stage}/package.json", "w", encoding="utf-8"), indent=2)
assert "client/dist/**" in open(f"{stage}/databricks.yml", encoding="utf-8").read(), "databricks.yml precisa de sync.include client/dist/**"
y = open(f"{stage}/databricks.yml", encoding="utf-8").read()
y = re.sub(r'(?m)^  name: .*$', f'  name: {app}', y, count=1)
y = re.sub(r'(?m)^      name: ".*"$', f'      name: "{app}"', y, count=1)
y = re.sub(r'(?m)^      host: .*$', f'      host: {host}', y)
y = re.sub(r'(?m)^      postgres_branch: .*$', f'      postgres_branch: {branch}', y)
y = re.sub(r'(?m)^      postgres_database: .*$', f'      postgres_database: {database}', y)
y = y.replace("__WAREHOUSE_ID__", os.environ["WAREHOUSE_ID"])
# Model endpoints of the pitch: written when set, block removed when empty (the app then disables that part).
modelos = {"default": "MODEL_DEFAULT", "fast": "MODEL_FAST", "stt": "MODEL_STT", "tts": "MODEL_TTS"}
env_modelos = ""
envname = {"default": "DATABRICKS_SERVING_ENDPOINT_NAME", "fast": "DATABRICKS_SERVING_ENDPOINT_FAST", "stt": "DATABRICKS_SERVING_ENDPOINT_STT", "tts": "DATABRICKS_SERVING_ENDPOINT_TTS"}
for k, var in modelos.items():
    nome = os.environ.get(var, "").strip()
    if nome:
        y = y.replace(f"__{var}__", nome)
        env_modelos += f"  - name: {envname[k]}\n    valueFrom: model-{k}\n"
        if k == "stt" and os.environ.get("MODEL_STT_TIPO", "").strip():
            env_modelos += f"  - name: DATABRICKS_SERVING_ENDPOINT_STT_TIPO\n    value: \"{os.environ['MODEL_STT_TIPO'].strip()}\"\n"
    else:
        y = re.sub(rf"[ \t]*# >>> model:{k}.*?# <<< model:{k}[^\n]*\n", "", y, flags=re.S)
assert "__MODEL_" not in y, "modelo sem nome no databricks.yml"
# Experiment "Pergunte aos seus dados" (CHAT_DADOS=1): Genie One MCP (ai-gateway) and the data map (sql), both with the person's login.
chat_dados = os.environ.get("CHAT_DADOS") == "1"
if chat_dados:
    assert "      user_api_scopes:\n        - genie\n" in y, "databricks.yml sem user_api_scopes genie"
    y = y.replace("      user_api_scopes:\n        - genie\n", "      user_api_scopes:\n        - genie\n        - ai-gateway\n        - sql\n" + ("        - files\n" if os.environ.get("JORNADA") == "dados" else ""), 1)
    env_modelos += "  - name: CHAT_DADOS\n    value: \"1\"\n"
    for var in ("JORNADA", "MARCA_COR", "GENIE_GERAL_SPACE_ID", "MODELO_SUGESTOES"):
        if os.environ.get(var, "").strip():
            env_modelos += f"  - name: {var}\n    value: \"" + os.environ[var].strip() + "\"\n"
    if os.environ.get("DADOS_ABAS", "").strip():
        env_modelos += "  - name: DADOS_ABAS\n    value: \"" + os.environ["DADOS_ABAS"].strip() + "\"\n"
    env_modelos += "  - name: GENIE_ONE_WORKSPACE_ID\n    value: \"" + os.environ.get("GENIE_ONE_WORKSPACE_ID", "") + "\"\n"
open(f"{stage}/databricks.yml", "w", encoding="utf-8").write(y)
a = f"""command: ['npm', 'run', 'start']
env:
  - name: DATABRICKS_GENIE_SPACE_ID
    value: {space}
  - name: LAKEBASE_ENDPOINT
    valueFrom: postgres
  - name: PG_SCHEMA
    value: {pg}
  - name: PG_COPIAR_DE
    value: "{os.environ.get('PG_COPIAR_DE', '')}"
  - name: SETUP_MODO
    value: "{os.environ.get('SETUP_MODO', '')}"
  - name: PARTICIPANTES_GROUP
    value: "{os.environ.get('PARTICIPANTES_GROUP', '')}"
  - name: EMBAIXADORES
    value: "{emb}"
  - name: GENIE_ONE_URL
    value: {host}/one
  - name: APP_URL
    value: "{url}"
  - name: SIMULACAO_PONTUA
    value: "{sim}"
  - name: DATABRICKS_WAREHOUSE_ID
    valueFrom: sql-warehouse
  - name: UC_SCHEMA
    value: {os.environ['UC_SCHEMA']}
  - name: UC_SCHEMA_SISTEMA
    value: {os.environ['UC_SCHEMA_SISTEMA']}
  - name: GENIE_USO_WORKSPACES
    value: "{os.environ.get('GENIE_USO_WORKSPACES', '')}"
  - name: GENIE_USO_DEMO
    value: "{'1' if os.environ.get('GENIE_USO_DEMO') == '1' else ''}"
""" + env_modelos
open(f"{stage}/app.yaml", "w", encoding="utf-8").write(a)
PYEOF
( cd "$STAGE" && npm install --package-lock-only --no-audit --no-fund >/dev/null && db bundle deploy ${FORCE_LOCK:+--force-lock} >/dev/null && db bundle run app >/dev/null )
APP_URL="$(db apps get "$APP_NAME" -o json | py -c 'import json,sys; print(json.load(sys.stdin)["url"])')"
state_set app_url "$APP_URL"; echo "App: $APP_URL"

echo "== 5. Permissões"
# The app's service principal updates the mission calendar in Unity Catalog when ambassadors change dates.
SP_ID="$(db apps get "$APP_NAME" -o json | py -c 'import json,sys; print(json.load(sys.stdin).get("service_principal_client_id",""))')"
if [ -n "$SP_ID" ]; then
  if [ "${SETUP_MODO:-}" = "wizard" ]; then
    # The wizard creates and replaces the industry tables: the app gets every privilege on the schema and manages the program Genie.
    printf "GRANT USE CATALOG ON CATALOG %s TO \`%s\`;\nGRANT ALL PRIVILEGES ON SCHEMA %s TO \`%s\`;\n" "$CATALOG" "$SP_ID" "$FQ" "$SP_ID" > "$OUT/grants_app.sql"
    db api patch "/api/2.0/permissions/genie/$SPACE_ID" --json "{\"access_control_list\":[{\"service_principal_name\":\"$SP_ID\",\"permission_level\":\"CAN_MANAGE\"}]}" >/dev/null \
      && echo "App: gerencia o Genie do programa (CAN MANAGE)" || echo "Aviso: não foi possível dar CAN MANAGE no Genie ao app; o wizard não vai conseguir atualizar o Genie." >&2
  else
  printf "GRANT USE CATALOG ON CATALOG %s TO \`%s\`;\nGRANT USE SCHEMA ON SCHEMA %s TO \`%s\`;\nGRANT SELECT, MODIFY ON TABLE %s.calendario_missoes TO \`%s\`;\n" "$CATALOG" "$SP_ID" "$FQ" "$SP_ID" "$FQ" "$SP_ID" > "$OUT/grants_app.sql"
  fi
  py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/grants_app.sql" >/dev/null && echo "App: $( [ "${SETUP_MODO:-}" = "wizard" ] && echo "cria as tabelas do setor em $FQ (wizard)" || echo "pode atualizar $FQ.calendario_missoes" )" || echo "Aviso: não foi possível dar ao app acesso ao calendário no UC; datas mudadas no app não chegam ao Genie do programa." >&2
  # "Esta pergunta" card: the app reads the Genie queries each person runs on the warehouse (Query History API needs CAN MONITOR).
  db api patch "/api/2.0/permissions/warehouses/$WAREHOUSE_ID" --json "{\"access_control_list\":[{\"service_principal_name\":\"$SP_ID\",\"permission_level\":\"CAN_MONITOR\"}]}" >/dev/null \
    && echo "App: vê as consultas do Genie no warehouse (CAN MONITOR), para o custo de cada pergunta" \
    || echo "Aviso: não foi possível dar CAN MONITOR no warehouse ao app; o custo de cada pergunta fica indisponível." >&2
  # "Uso do Genie" tab: the app reads who used Genie in the month from the system tables (needs a metastore admin).
  printf "GRANT USE CATALOG ON CATALOG system TO \`%s\`;\nGRANT USE SCHEMA ON SCHEMA system.billing TO \`%s\`;\nGRANT USE SCHEMA ON SCHEMA system.access TO \`%s\`;\nGRANT USE SCHEMA ON SCHEMA system.query TO \`%s\`;\nGRANT SELECT ON TABLE system.billing.usage TO \`%s\`;\nGRANT SELECT ON TABLE system.billing.list_prices TO \`%s\`;\nGRANT SELECT ON TABLE system.access.audit TO \`%s\`;\nGRANT SELECT ON TABLE system.query.history TO \`%s\`;\n" "$SP_ID" "$SP_ID" "$SP_ID" "$SP_ID" "$SP_ID" "$SP_ID" "$SP_ID" "$SP_ID" > "$OUT/grants_sistema.sql"
  py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/grants_sistema.sql" >/dev/null && echo "App: pode ler system.billing (uso e preços), system.access.audit e system.query.history (abas Uso do Genie e Perfis e custo)" \
    || { echo "Aviso: sem acesso às tabelas de sistema. Peça ao admin do metastore para rodar:" >&2; cat "$OUT/grants_sistema.sql" >&2; }
  # Least privilege: two filtered views in the app schema (Genie question events; query metrics without the SQL text). The app
  # reads them instead of the whole audit log and query history, and the direct SELECT on those two tables is revoked.
  cat > "$OUT/views_sistema.sql" <<SQL
CREATE SCHEMA IF NOT EXISTS $FQS COMMENT 'Desafio Genie: views filtradas das tabelas de sistema, lidas só pelo app (nunca pelos participantes)';
CREATE OR REPLACE VIEW $FQS.sys_genie_audit COMMENT 'Desafio Genie: só eventos de pergunta ao Genie (sem o resto do log de auditoria)' AS
  SELECT event_date, event_time, workspace_id, action_name, response, user_identity FROM system.access.audit
  WHERE action_name IN ('genieStartConversationMessage', 'genieCreateConversationMessage', 'createConversationMessage', 'regenerateConversationMessage', 'createGenieChatResponse');
CREATE OR REPLACE VIEW $FQS.sys_query_metricas COMMENT 'Desafio Genie: métricas das consultas, sem o texto do SQL' AS
  SELECT statement_id, start_time, workspace_id, compute, executed_by, total_duration_ms, query_source, client_application FROM system.query.history;
GRANT USE SCHEMA ON SCHEMA $FQS TO \`$SP_ID\`;
GRANT SELECT ON VIEW $FQS.sys_genie_audit TO \`$SP_ID\`;
GRANT SELECT ON VIEW $FQS.sys_query_metricas TO \`$SP_ID\`;
DROP VIEW IF EXISTS $FQ.sys_genie_audit;
DROP VIEW IF EXISTS $FQ.sys_query_metricas;
SQL
  if py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/views_sistema.sql" >/dev/null; then
    printf "REVOKE SELECT ON TABLE system.access.audit FROM \`%s\`;\nREVOKE SELECT ON TABLE system.query.history FROM \`%s\`;\n" "$SP_ID" "$SP_ID" > "$OUT/revoke_sistema.sql"
    py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/revoke_sistema.sql" >/dev/null \
      && echo "App: lê só as views filtradas $FQS.sys_genie_audit e $FQS.sys_query_metricas, fora do schema dos participantes (sem acesso direto a system.access.audit e system.query.history)" \
      || { echo "Aviso: views criadas (o app já lê só elas), mas revogar o acesso direto às tabelas de sistema pede um admin da conta/metastore. Peça para rodar:" >&2; cat "$OUT/revoke_sistema.sql" >&2; }
  else
    echo "Aviso: não consegui criar as views filtradas; o app continua lendo as tabelas de sistema." >&2
  fi
fi
if [ -n "${PARTICIPANTES_GROUP:-}" ]; then
  printf "GRANT USE CATALOG ON CATALOG %s TO \`%s\`;\nGRANT USE SCHEMA, SELECT ON SCHEMA %s TO \`%s\`;\n" "$CATALOG" "$PARTICIPANTES_GROUP" "$FQ" "$PARTICIPANTES_GROUP" > "$OUT/grants.sql"
  py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/grants.sql" >/dev/null
  acl() { db api patch "/api/2.0/permissions/$1" --json "{\"access_control_list\":[{\"group_name\":\"$PARTICIPANTES_GROUP\",\"permission_level\":\"$2\"}]}" >/dev/null; }
  acl "genie/$SPACE_ID" CAN_RUN
  acl "warehouses/$WAREHOUSE_ID" CAN_USE
  acl "apps/$APP_NAME" CAN_USE
  echo "Grupo $PARTICIPANTES_GROUP: app (CAN USE), Genie (CAN RUN), warehouse (CAN USE), SELECT no schema"
else
  echo "Sem PARTICIPANTES_GROUP: compartilhe o app, o Genie e o warehouse manualmente."
fi
# The fixed ambassadors always get the app (and the Genie and warehouse it uses), with or without the group.
for e in $(printf '%s' "${EMBAIXADORES:-}" | tr ',' ' '); do
  for alvo in "apps/$APP_NAME CAN_USE" "genie/$SPACE_ID CAN_RUN" "warehouses/$WAREHOUSE_ID CAN_USE"; do
    set -- $alvo
    db api patch "/api/2.0/permissions/$1" --json "{\"access_control_list\":[{\"user_name\":\"$e\",\"permission_level\":\"$2\"}]}" >/dev/null \
      || echo "Aviso: não foi possível dar $2 em $1 para $e (confira se o usuário existe no workspace)." >&2
  done
  echo "Embaixador $e: app, Genie e warehouse"
done

echo "== 6. Lembrete"
if [ -n "${DESTINO_ALERTA:-}" ] && [ -z "$(state_get alert_id)" ]; then
  if [ "${JORNADA:-}" = "dados" ]; then
    ALERT_ID="$(py "$ROOT/lembretes/criar_alerta_jornada.py" "$PROFILE" "$WAREHOUSE_ID" "$APP_URL" "$DESTINO_ALERTA" ${FASE1_FIM:-2026-12-24} ${FASE2_INICIO:-2027-01-05} ${FASE2_FIM:-2027-01-27})"
  else
    ALERT_ID="$(py "$ROOT/lembretes/criar_alerta.py" "$PROFILE" "$WAREHOUSE_ID" "$FQ" "$APP_URL" "$DESTINO_ALERTA")"
  fi
  state_set alert_id "$ALERT_ID"; echo "alerta=$ALERT_ID"
else
  echo "Alerta: $( [ -n "$(state_get alert_id)" ] && echo "já existe ($(state_get alert_id))" || echo "não configurado")"
fi
rm -rf "$OUT"
echo "Pronto. App: $APP_URL"
