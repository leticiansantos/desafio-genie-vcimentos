"""Gera o SQL de schemas e acessos do Desafio Genie Votorantim Cimentos a partir de vc/areas.json (docs/02-dados-e-acessos.md).

Uso: python3 -I scripts/gerar_acessos_vc.py "<grupo dos participantes>" [arquivo de áreas] > vc/acessos.sql
O time de dados revisa e roda (dono do catálogo ou admin do metastore). Regras:
- vc_geral ("VC em números"): todos os participantes leem.
- Dados de cada área (schemas_dados): só quem é da área lê; o grupo da área entra no lugar de <grupo da área ...>.
- Planilhas (schema_planilhas de cada área): todos os participantes criam tabela e volume, mas NINGUÉM recebe SELECT nem
  READ VOLUME no schema: cada pessoa é dona só do que criou, então ninguém lê a planilha de outra pessoa.
"""
import json, os, sys

grupo = sys.argv[1] if len(sys.argv) > 1 else "<grupo dos participantes>"
raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
a = json.load(open(sys.argv[2] if len(sys.argv) > 2 else os.path.join(raiz, "vc", "areas.json"), encoding="utf-8"))
cita = lambda fq: ".".join(f"`{p}`" for p in fq.split("."))
cat = a["catalogo_geral"].split(".")[0]
out = [f"-- Desafio Genie Votorantim Cimentos: schemas e acessos (gerado de areas.json). Participantes: {grupo}",
       f"GRANT USE CATALOG ON CATALOG {cita(cat)} TO `{grupo}`;",
       f"-- VC em números (dados públicos): crie as tabelas com vc/vc-geral/vc-geral.sql",
       f"GRANT USE SCHEMA, SELECT ON SCHEMA {cita(a['catalogo_geral'])} TO `{grupo}`;"]
planilhas = sorted({x["schema_planilhas"] for x in a["areas"] if x.get("schema_planilhas")} | ({a["schema_planilhas_padrao"]} if a.get("schema_planilhas_padrao") else set()))
out.append("-- Planilhas privadas: criar tabela e volume, sem SELECT nem READ VOLUME no schema.")
for s in planilhas:
    out.append(f"CREATE SCHEMA IF NOT EXISTS {cita(s)} COMMENT 'Desafio Genie: planilhas privadas dos participantes (cada pessoa vê só as suas).';")
    out.append(f"GRANT USE SCHEMA, CREATE TABLE, CREATE VOLUME ON SCHEMA {cita(s)} TO `{grupo}`;")
out.append("-- Dados das áreas (vindos dos workshops): troque o grupo pelo grupo de cada área (Entra ID ou grupo da conta).")
for x in a["areas"]:
    for s in x.get("schemas_dados") or []:
        out.append(f"GRANT USE SCHEMA, SELECT ON SCHEMA {cita(s)} TO `<grupo da área {x['nome']}>`;")
out.append("-- Modelos, Genie One e conectores: dê a permissão de uso ao grupo pela tela do Unity Gateway (docs/04-componentes-databricks.md):")
for m in ["system.ai.genie_one_mcp (MCP)", "system.ai.llama-4-maverick (modelo das sugestões, sem ADI)", "system.ai.microsoft_365 (MCP do SharePoint)"]:
    out.append(f"--   {m} -> {grupo}")
print("\n".join(out))
