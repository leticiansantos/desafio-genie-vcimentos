"""Executa um arquivo SQL (comandos separados por ';' no fim da linha) num SQL warehouse.

Uso: python3 scripts/run_sql.py <perfil> <warehouse_id> <arquivo.sql>
Usa o Databricks CLI do perfil informado; não lê nem grava tokens.
"""
import json, subprocess, sys, time

profile, wh, path = sys.argv[1:4]
text = open(path, encoding="utf-8").read()
stmts = [s.strip() for s in text.split(";\n") if s.strip()]

def call(args, body=None):
    cmd = ["databricks", "api"] + args + ["--profile", profile]
    if body is not None:
        cmd += ["--json", json.dumps(body)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise SystemExit(r.stderr[:2000])
    return json.loads(r.stdout or "{}")

for i, s in enumerate(stmts, 1):
    res = call(["post", "/api/2.0/sql/statements/"], {"statement": s.rstrip(";"), "warehouse_id": wh, "wait_timeout": "50s", "on_wait_timeout": "CONTINUE"})
    sid = res.get("statement_id")
    while res.get("status", {}).get("state") in ("PENDING", "RUNNING"):
        time.sleep(3)
        res = call(["get", f"/api/2.0/sql/statements/{sid}"])
    st = res.get("status", {})
    if st.get("state") != "SUCCEEDED":
        raise SystemExit(f"[{i}/{len(stmts)}] falhou: {json.dumps(st)[:1500]}\n{s[:300]}")
    print(f"[{i}/{len(stmts)}] ok {s.splitlines()[0][:90]}")
