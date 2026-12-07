"""Cria o alerta SQL que avisa no dia de abertura de cada missão.

Uso: python3 lembretes/criar_alerta.py <perfil> <warehouse_id> <catalogo.schema> <app_url> <destino>
  <destino>: e-mail de um usuário (teste) ou id de um destino de notificação (Teams), prefixado com "dest:".
O alerta roda todo dia às 9h (America/Sao_Paulo) e só dispara quando há missão abrindo no dia.
"""
import json, subprocess, sys
prof, wh, fq, app_url, destino = sys.argv[1:6]
q = (f"SELECT COUNT(*) AS missoes_hoje, MAX(codigo) AS missao, MAX(titulo) AS titulo, MAX(tema) AS tema, "
     f"date_format(MAX(fecha), 'dd/MM') AS fecha FROM {fq}.calendario_missoes WHERE abre = current_date()")
sub = {"destination_id": destino[5:]} if destino.startswith("dest:") else {"user_email": destino}
evaluation = {"source": {"name": "missoes_hoje", "aggregation": "MAX"}, "comparison_operator": "GREATER_THAN",
              "threshold": {"value": {"double_value": 0}}, "empty_result_state": "OK",
              "notification": {"subscriptions": [sub], "notify_on_ok": False}}
schedule = {"quartz_cron_schedule": "0 0 9 * * ?", "timezone_id": "America/Sao_Paulo", "pause_status": "UNPAUSED"}
summary = "Desafio Genie: nova missão aberta hoje"
desc = ("Abriu hoje uma nova missão do Programa Embaixador Genie.\n\n{{QUERY_RESULT_TABLE}}\n\n"
        f"Entre no app Desafio Genie, faça a sua pergunta ao Genie e garanta os pontos: {app_url}\n\n"
        "Lembrete: o que conta é usar o Genie no mês (até o dia 28). Pergunte também na sala Genie da sua área.")
body = {"display_name": "Desafio Genie · abertura de missão", "query_text": q, "warehouse_id": wh, "evaluation": evaluation, "schedule": schedule,
        "custom_summary": summary, "custom_description": desc}
cmd = ["databricks", "alerts-v2", "create-alert", "--json", json.dumps(body, ensure_ascii=False), "--profile", prof, "-o", "json"]
r = subprocess.run(cmd, capture_output=True, text=True)
if r.returncode:
    raise SystemExit(r.stderr[:2000])
print(json.loads(r.stdout).get("id"))
