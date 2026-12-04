"""Cria o alerta SQL que avisa no dia de abertura de cada missão.

Uso: python3 lembretes/criar_alerta.py <perfil> <warehouse_id> <catalogo.schema> <app_url> <destino>
  <destino>: e-mail de um usuário (teste) ou id de um destino de notificação (Teams), prefixado com "dest:".
O alerta roda todo dia às 9h (America/Sao_Paulo) e só dispara quando há missão abrindo no dia.
"""
import json, os, subprocess, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "scripts"))
from instalador_comum import montar_alerta  # noqa: E402

prof, wh, fq, app_url, destino = sys.argv[1:6]
body = montar_alerta(wh, fq, app_url, destino)
cmd = ["databricks", "alerts-v2", "create-alert", "--json", json.dumps(body, ensure_ascii=False), "--profile", prof, "-o", "json"]
r = subprocess.run(cmd, capture_output=True, text=True)
if r.returncode:
    raise SystemExit(r.stderr[:2000])
print(json.loads(r.stdout).get("id"))
