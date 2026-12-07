"""Cria (ou atualiza) o Genie space "Assistente do Programa Embaixador".

Uso: python3 scripts/criar_genie.py <perfil> <warehouse_id> <catalogo.schema> <empresa_curta> [space_id_existente]
Imprime o space_id.
"""
import json, os, subprocess, sys, uuid

profile, wh, fq, emp = sys.argv[1:5]
existing = sys.argv[5] if len(sys.argv) > 5 else ""
# Vocabulary of the fictitious operation written by gerar_dados.py (defaults: industrial plant).
V = json.load(open(os.environ["VOC_JSON"], encoding="utf-8")) if os.environ.get("VOC_JSON") else {}
TB = V.get("tabelas", {"producao": "producao_diaria", "desvios": "qualidade_desvios", "seguranca": "seguranca_registros", "entregas": "entregas_clientes"})
tables = ["areas_programa", "calendario_missoes", "dicas_genie", "faq", "perguntas_exemplo", "programa", "regras_pontuacao"] + list(TB.values())
# Template install (GENIE_MINIMO=1): only the bootstrap table exists; the app's wizard sets the real tables later.
MINIMO = os.environ.get("GENIE_MINIMO") == "1"
if MINIMO:
    tables = ["instalacao"]
def i(): return uuid.uuid4().hex
samples = ["Quantos dias faltam para o Genie Pitch?", "Qual é a missão desta semana?", "Quantos pontos vale cada ação do programa?",
           "Qual a dica de hoje?"] + V.get("perguntas", ["Qual linha produziu mais toneladas em novembro?", "Qual o percentual de entregas no prazo por segmento?"])
instr = (f"Você é o assistente do Programa Embaixador Genie da {emp}. Responda no idioma da pergunta (português, inglês ou espanhol; na dúvida, português do Brasil), em poucas frases, para uma pessoa de negócio, "
         "sem citar nomes de tabelas ou colunas. Nomes vindos dos dados (linhas, praças, áreas, clientes) ficam como estão nos dados, sem traduzir. Escreva datas como dd/mm/aaaa e não use travessões. Há dois assuntos: (1) o programa: missões, datas, regras de pontuação, prêmios, dicas, áreas e perguntas frequentes; "
         f"(2) uma {os.environ.get('OPERACAO_DESC', 'usina siderúrgica')} FICTÍCIA usada para treinar perguntas: {V.get('resumo', 'produção diária por linha, desvios de qualidade, registros de segurança e entregas a clientes')}. "
         "Todos os dados são sintéticos, inventados para o programa: diga isso quando perguntarem de onde vêm ou se são reais. "
         "Para 'hoje' use CURRENT_DATE(). A missão desta semana é a de calendario_missoes em que CURRENT_DATE() está entre abre e fecha; se não houver, diga qual é a próxima. "
         + V.get("formulas", "Percentual de entregas no prazo = entregas com no_prazo verdadeiro dividido pelo total de entregas. Rendimento médio = média de rendimento_pct.") + " "
         "Datas que contam para a meta (último dia que conta em cada mês), meta de usuários, fim da gratuidade e data do Genie Pitch estão na tabela programa: use-a para essas perguntas, não o calendário de missões. "
         "Não invente informações que não estão nos dados.")
examples = [
  ("Quantos dias faltam para o Genie Pitch?", f"SELECT DATEDIFF(abre, CURRENT_DATE()) AS dias_para_abrir_o_pitch, DATEDIFF(fecha, CURRENT_DATE()) AS dias_para_fechar FROM {fq}.calendario_missoes WHERE codigo = 'M7'"),
  ("Qual é a missão desta semana?", f"SELECT codigo, titulo, tema, abre, fecha FROM {fq}.calendario_missoes WHERE CURRENT_DATE() BETWEEN abre AND fecha UNION ALL SELECT codigo, titulo, tema, abre, fecha FROM (SELECT * FROM {fq}.calendario_missoes WHERE abre > CURRENT_DATE() ORDER BY abre LIMIT 1) WHERE NOT EXISTS (SELECT 1 FROM {fq}.calendario_missoes WHERE CURRENT_DATE() BETWEEN abre AND fecha)"),
  ("Qual o último dia que conta em dezembro?", f"SELECT valor FROM {fq}.programa WHERE item = 'Último dia que conta em dezembro'"),
  ("Qual a dica de hoje?", f"SELECT dica FROM {fq}.dicas_genie WHERE data = CURRENT_DATE()"),
]
if MINIMO:
    samples, examples = ["O programa já foi configurado?"], []
    instr = "O Desafio Genie desta empresa ainda está sendo configurado pelos embaixadores no app. Responda que o programa abre em breve."
space = {"version": 2,
  "config": {"sample_questions": sorted([{"id": i(), "question": [q]} for q in samples], key=lambda d: d["id"])},
  "data_sources": {"tables": [{"identifier": f"{fq}.{t}"} for t in sorted(tables)]},
  "instructions": {"text_instructions": [{"id": i(), "content": [instr]}],
                   "example_question_sqls": sorted([{"id": i(), "question": [q], "sql": [s]} for q, s in examples], key=lambda d: d["id"])}}
title = f"Assistente do Programa Embaixador · {emp}"
desc = f"Perguntas sobre o Programa Embaixador Genie e uma {os.environ.get('OPERACAO_ROTULO', 'usina fictícia')} (dados sintéticos)."
if existing:
    # The title is not sent on update: the workspace renames the space file, which fails when another space with the
    # same title sits in the same folder (for example a test and a production install side by side).
    cmd = ["databricks", "genie", "update-space", existing, "--serialized-space", json.dumps(space, ensure_ascii=False), "--description", desc, "--profile", profile, "-o", "json"]
else:
    cmd = ["databricks", "genie", "create-space", wh, json.dumps(space, ensure_ascii=False), "--title", title, "--description", desc, "--profile", profile, "-o", "json"]
r = subprocess.run(cmd, capture_output=True, text=True)
if r.returncode != 0:
    raise SystemExit(r.stderr[:3000])
print(json.loads(r.stdout).get("space_id", existing))
