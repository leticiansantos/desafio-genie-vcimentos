"""Cria o alerta SQL dos prazos da jornada "Seus dados" (Fase 1 e Genie Pitch).

Uso: python3 lembretes/criar_alerta_jornada.py <perfil> <warehouse_id> <app_url> <destino> [fase1_fim fase2_inicio fase2_fim]
  <destino>: e-mail de um usuário (teste) ou id de um destino de notificação (Teams), prefixado com "dest:".
  Datas em AAAA-MM-DD; o padrão é o do app (24/12/2026, 05/01/2027 e 27/01/2027).
O alerta roda todo dia às 9h (America/Sao_Paulo) e só dispara quando há aviso no dia. A consulta não lê tabela nenhuma: as datas
e os textos vão na própria consulta, então nada de nome ou e-mail sai do app.
"""
import json, subprocess, sys
from datetime import date, timedelta

prof, wh, app_url, destino = sys.argv[1:5]
f1, f2i, f2f = (sys.argv[5:8] + ["2026-12-24", "2027-01-05", "2027-01-27"][len(sys.argv[5:8]):])
d = lambda s: date.fromisoformat(s)
br = lambda x: x.strftime("%d/%m")
AVISOS = [
    (d(f1) - timedelta(days=3), f"Faltam 3 dias para a Fase 1 do Desafio Genie fechar ({br(d(f1))}): faça os 4 passos e inscreva-se no Genie Pitch."),
    (d(f1), "Hoje é o último dia da Fase 1 do Desafio Genie: termine os 4 passos e garanta a sua inscrição no Genie Pitch."),
    (d(f2i), f"O Genie Pitch abriu hoje e vai até {br(d(f2f))}: grave o seu pitch com os seus dados. A maior nota é a que conta."),
    (d(f2f) - timedelta(days=5), f"Faltam 5 dias para o Genie Pitch fechar ({br(d(f2f))}): grave ou melhore o seu pitch."),
    (d(f2f), "Hoje é o último dia do Genie Pitch: grave o seu pitch até a meia-noite. O resultado sai hoje no app e os prêmios chegam em até 15 dias."),
]
esc = lambda s: s.replace("'", "''")
valores = ", ".join(f"(DATE'{dia.isoformat()}', '{esc(txt)}')" for dia, txt in AVISOS)
q = (f"SELECT COUNT(*) AS avisos_hoje, MAX(aviso) AS aviso FROM (VALUES {valores}) AS t(dia, aviso) "
     f"WHERE dia = to_date(from_utc_timestamp(current_timestamp(), 'America/Sao_Paulo'))")
sub = {"destination_id": destino[5:]} if destino.startswith("dest:") else {"user_email": destino}
evaluation = {"source": {"name": "avisos_hoje", "aggregation": "MAX"}, "comparison_operator": "GREATER_THAN",
              "threshold": {"value": {"double_value": 0}}, "empty_result_state": "OK",
              "notification": {"subscriptions": [sub], "notify_on_ok": False}}
schedule = {"quartz_cron_schedule": "0 0 9 * * ?", "timezone_id": "America/Sao_Paulo", "pause_status": "UNPAUSED"}
body = {"display_name": "Desafio Genie · prazos da jornada", "query_text": q, "warehouse_id": wh, "evaluation": evaluation, "schedule": schedule,
        "custom_summary": "Desafio Genie: aviso de prazo",
        "custom_description": "{{QUERY_RESULT_TABLE}}\n\n" + f"Entre no app Desafio Genie: {app_url}"}
if "--so-consulta" in sys.argv:
    print(q); raise SystemExit(0)
cmd = ["databricks", "alerts-v2", "create-alert", "--json", json.dumps(body, ensure_ascii=False), "--profile", prof, "-o", "json"]
r = subprocess.run(cmd, capture_output=True, text=True)
if r.returncode:
    raise SystemExit(r.stderr[:2000])
print(json.loads(r.stdout).get("id"))
