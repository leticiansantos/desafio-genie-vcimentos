#!/usr/bin/env bash
# Remove tudo o que o install.sh criou: app, Genie space, alerta, projeto Lakebase (com os dados dos participantes)
# e o schema sintético no Unity Catalog. Uso: ./uninstall.sh install/<empresa>.env
# Irreversível: pede para digitar o nome do app. Exporte o ranking e os CSVs antes.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="${1:?Informe o arquivo install/<empresa>.env}"
# shellcheck disable=SC1090
source "$ENV_FILE"
: "${PROFILE:?}" "${CATALOG:?}" "${SCHEMA:?}" "${WAREHOUSE_ID:?}" "${APP_NAME:?}" "${LAKEBASE_PROJECT:?}"
STATE="$ROOT/install/.estado/$(basename "$ENV_FILE" .env).json"
db() { databricks "$@" --profile "$PROFILE"; }
state_get() { [ -f "$STATE" ] && python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1])).get(sys.argv[2],""))' "$STATE" "$1" || true; }
SPACE_ID="$(state_get space_id)"; ALERT_ID="$(state_get alert_id)"

echo "Vai apagar, sem volta:"
echo "  app            $APP_NAME"
echo "  Genie space    ${SPACE_ID:-(não está no estado)}"
echo "  alerta         ${ALERT_ID:-(nenhum)}"
echo "  Lakebase       projects/$LAKEBASE_PROJECT (participantes, pontos, pitches, comunidade)"
echo "  schema UC      $CATALOG.$SCHEMA (dados sintéticos)"
read -r -p "Digite o nome do app para confirmar: " r
[ "$r" = "$APP_NAME" ] || { echo "Cancelado."; exit 1; }

falhas=0
passo() { local nome="$1"; shift; if "$@" >/dev/null 2>&1; then echo "ok    $nome"; else echo "falha $nome (confira à mão)"; falhas=$((falhas + 1)); fi; }
passo "app $APP_NAME" db apps delete "$APP_NAME"
[ -n "$SPACE_ID" ] && passo "Genie space $SPACE_ID" db genie trash-space "$SPACE_ID"
[ -n "$ALERT_ID" ] && passo "alerta $ALERT_ID" db alerts delete "$ALERT_ID"
passo "Lakebase $LAKEBASE_PROJECT" db postgres delete-project "projects/$LAKEBASE_PROJECT"
SQL="$(mktemp -d)/drop.sql"; printf 'DROP SCHEMA IF EXISTS %s.%s CASCADE;\nDROP SCHEMA IF EXISTS %s.%s_sistema CASCADE;\n' "$CATALOG" "$SCHEMA" "$CATALOG" "$SCHEMA" > "$SQL"
passo "schema $CATALOG.$SCHEMA" python3 -I "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$SQL"
if [ "$falhas" -eq 0 ]; then rm -f "$STATE"; echo "Pronto: instalação removida."; else echo "$falhas item(ns) com falha; o estado foi mantido em $STATE."; exit 1; fi
