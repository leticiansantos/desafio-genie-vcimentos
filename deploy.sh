#!/usr/bin/env bash
# Republica só o app de uma instalação (dados, Genie e alerta ficam como estão).
# Uso: ./deploy.sh install/<app>.env      Para uma instalação completa: ./install.sh install/<app>.env
set -euo pipefail
cd "$(dirname "$0")"
ENV_FILE="${1:?Informe o arquivo da instalação: ./deploy.sh install/<app>.env}"
SO_APP=1 ./install.sh "$ENV_FILE" --yes
