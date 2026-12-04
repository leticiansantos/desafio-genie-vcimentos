"""Cria (ou atualiza) o Genie space "Assistente do Programa Embaixador".

Uso: python3 scripts/criar_genie.py <perfil> <warehouse_id> <catalogo.schema> <empresa_curta> [space_id_existente]
Imprime o space_id.
"""
import json, os, subprocess, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from instalador_comum import montar_genie  # noqa: E402

profile, wh, fq, emp = sys.argv[1:5]
existing = sys.argv[5] if len(sys.argv) > 5 else ""
# Vocabulary of the fictitious operation written by gerar_dados.py (defaults: industrial plant).
V = json.load(open(os.environ["VOC_JSON"], encoding="utf-8")) if os.environ.get("VOC_JSON") else {}
space, title, desc = montar_genie(fq, emp, V, os.environ.get("GENIE_MINIMO") == "1",
                                  os.environ.get("OPERACAO_DESC", "usina siderúrgica"), os.environ.get("OPERACAO_ROTULO", "usina fictícia"))
if existing:
    # The title is not sent on update: the workspace renames the space file, which fails when another space with the
    # same title sits in the same folder (for example a test and a production install side by side).
    cmd = ["databricks", "genie", "update-space", existing, "--serialized-space", space, "--description", desc, "--profile", profile, "-o", "json"]
else:
    cmd = ["databricks", "genie", "create-space", wh, space, "--title", title, "--description", desc, "--profile", profile, "-o", "json"]
r = subprocess.run(cmd, capture_output=True, text=True)
if r.returncode != 0:
    raise SystemExit(r.stderr[:3000])
print(json.loads(r.stdout).get("space_id", existing))
