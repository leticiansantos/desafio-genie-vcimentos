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
  echo "O endpoint de transcrição $MODEL_STT não existe neste workspace. Crie-o uma vez com scripts/registrar_whisper.py (ver docs/05-modelos-e-ia.md) ou deixe MODEL_STT vazio." >&2
  exit 1
fi

OUT="$(mktemp -d)"
py "$ROOT/dados/gerar_dados.py" "$ROOT/$EMPRESA_JSON" "$OUT" "$FQ" >/dev/null
if [ "${SO_APP:-}" = "1" ]; then
SPACE_ID="$(state_get space_id)"; : "${SPACE_ID:?SO_APP=1 precisa de uma instalação completa antes (space_id no estado)}"
echo "== 1 e 2. Dados e Genie: mantidos (space_id=$SPACE_ID)"
else
echo "== 1. Dados sintéticos do programa"
printf "CREATE SCHEMA IF NOT EXISTS %s COMMENT 'SINTÉTICO. Programa Embaixador Genie (dados de demonstração)';\n" "$FQ" > "$OUT/schema.sql"
py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/schema.sql"
if [ "${SETUP_MODO:-}" = "wizard" ]; then
  # Template install: the industry tables are created by the app (its service principal owns them) when the wizard ends.
  printf "CREATE TABLE IF NOT EXISTS %s.instalacao (item STRING, valor STRING) COMMENT 'Desafio Genie: instalação pelo template, configuração no app';\nINSERT INTO %s.instalacao SELECT 'situacao', 'aguardando a configuração no app' WHERE NOT EXISTS (SELECT 1 FROM %s.instalacao);\n" "$FQ" "$FQ" "$FQ" > "$OUT/instalacao.sql"
  py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/instalacao.sql" | tail -1
  export GENIE_MINIMO=1
else
  py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/tabelas.sql" | tail -1
fi

echo "== 2. Genie do programa"
EMP_CURTA="$(py -c 'import json,sys; print(json.load(open(sys.argv[1]))["empresa_curta"])' "$ROOT/$EMPRESA_JSON")"
SPACE_ID="$(state_get space_id)"
export OPERACAO_DESC="$(py -c 'import json,sys; print(json.load(open(sys.argv[1])).get("usina",{}).get("descricao","usina siderúrgica"))' "$ROOT/$EMPRESA_JSON")"
export OPERACAO_ROTULO="$(py -c 'import json,sys; print(json.load(open(sys.argv[1])).get("usina",{}).get("rotulo","usina fictícia"))' "$ROOT/$EMPRESA_JSON")"
export VOC_JSON="$OUT/vocabulario.json"
SPACE_ID="$(py "$ROOT/scripts/criar_genie.py" "$PROFILE" "$WAREHOUSE_ID" "$FQ" "$EMP_CURTA" ${SPACE_ID:+"$SPACE_ID"})"
state_set space_id "$SPACE_ID"; echo "space_id=$SPACE_ID"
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
GENIE_USO_DEMO="${GENIE_USO_DEMO:-}" GENIE_USO_WORKSPACES="${GENIE_USO_WORKSPACES:-}" WAREHOUSE_ID="$WAREHOUSE_ID" UC_SCHEMA="$FQ" APP_URL_ANTERIOR="$(state_get app_url)" SIMULACAO_PONTUA="${SIMULACAO_PONTUA:-}" MODEL_DEFAULT="${MODEL_DEFAULT:-}" MODEL_FAST="${MODEL_FAST:-}" PG_COPIAR_DE="${PG_COPIAR_DE:-}" SETUP_MODO="${SETUP_MODO:-}" PARTICIPANTES_GROUP="${PARTICIPANTES_GROUP:-}" MODEL_STT="${MODEL_STT:-}" MODEL_STT_TIPO="${MODEL_STT_TIPO:-}" MODEL_TTS="${MODEL_TTS:-}" \
py - "$STAGE" "$APP_NAME" "$HOST" "$BRANCH" "$DATABASE" "$SPACE_ID" "$PG_SCHEMA" "${EMBAIXADORES:-}" "$ROOT/scripts" <<'PYEOF'
import os, sys
stage, app, host, branch, database, space, pg, emb, scripts = sys.argv[1:10]
sys.path.insert(0, scripts)
from instalador_comum import MODELOS, preparar_app
e = os.environ.get
preparar_app(stage, {"app": app, "host": host, "branch": branch, "database": database, "space": space, "pg": pg, "emb": emb,
                     "warehouse_id": e("WAREHOUSE_ID", ""), "uc_schema": e("UC_SCHEMA", ""), "app_url": e("APP_URL_ANTERIOR", ""),
                     "simulacao": e("SIMULACAO_PONTUA", ""), "pg_copiar_de": e("PG_COPIAR_DE", ""), "setup_modo": e("SETUP_MODO", ""),
                     "grupo": e("PARTICIPANTES_GROUP", ""), "uso_workspaces": e("GENIE_USO_WORKSPACES", ""), "uso_demo": e("GENIE_USO_DEMO", ""),
                     "stt_tipo": e("MODEL_STT_TIPO", ""), "modelos": {k: e(v, "") for k, v in MODELOS.items()}})
PYEOF
( cd "$STAGE" && npm install --package-lock-only --no-audit --no-fund >/dev/null && db bundle deploy >/dev/null && db bundle run app >/dev/null )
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
fi
if [ -n "${PARTICIPANTES_GROUP:-}" ]; then
  # "users" (everyone in the workspace) is workspace-local and Unity Catalog does not accept it: its UC equivalent is "account users".
  UC_GROUP="$PARTICIPANTES_GROUP"; [ "$PARTICIPANTES_GROUP" = "users" ] && UC_GROUP="account users"
  printf "GRANT USE CATALOG ON CATALOG %s TO \`%s\`;\nGRANT USE SCHEMA, SELECT ON SCHEMA %s TO \`%s\`;\n" "$CATALOG" "$UC_GROUP" "$FQ" "$UC_GROUP" > "$OUT/grants.sql"
  py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/grants.sql" >/dev/null
  acl() { db api patch "/api/2.0/permissions/$1" --json "{\"access_control_list\":[{\"group_name\":\"$PARTICIPANTES_GROUP\",\"permission_level\":\"$2\"}]}" >/dev/null; }
  acl "genie/$SPACE_ID" CAN_RUN
  acl "warehouses/$WAREHOUSE_ID" CAN_USE
  acl "apps/$APP_NAME" CAN_USE
  echo "Grupo $PARTICIPANTES_GROUP: app (CAN USE), Genie (CAN RUN), warehouse (CAN USE); $UC_GROUP: SELECT no schema"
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
  ALERT_ID="$(py "$ROOT/lembretes/criar_alerta.py" "$PROFILE" "$WAREHOUSE_ID" "$FQ" "$APP_URL" "$DESTINO_ALERTA")"
  state_set alert_id "$ALERT_ID"; echo "alerta=$ALERT_ID"
else
  echo "Alerta: $( [ -n "$(state_get alert_id)" ] && echo "já existe ($(state_get alert_id))" || echo "não configurado")"
fi
rm -rf "$OUT"
echo "Pronto. App: $APP_URL"
