"""Gera os dados SINTÉTICOS do Programa Embaixador Genie para uma empresa.

Uso: python3 gerar_dados.py dados/planos.json saida/ <catalogo>.<schema>
Saídas:
  saida/tabelas.sql   CREATE OR REPLACE TABLE ... para o Unity Catalog
  saida/missoes.json  missões, quizzes e gabarito (vai para o app, não para o Unity Catalog)
"""
import json, random, sys, datetime as dt, os
from collections import defaultdict

cfg = json.load(open(sys.argv[1], encoding="utf-8"))
out = sys.argv[2]
fq = sys.argv[3]
os.makedirs(out, exist_ok=True)
rnd = random.Random(cfg["seed"])
EMP = cfg["empresa"]
# Fictitious operation used to train questions (steel plant, cement plant, mine...). Defaults keep the original package.
ROT = cfg.get("usina", {}).get("rotulo", "usina fictícia")
EXEMPLO_PITCH = cfg.get("exemplo_pitch", "")
# Vocabulary of the fictitious operation: table and column names and the quiz and Genie wording.
# The defaults are the industrial ones (lines, tons, yield); other industries override them (e.g. toll roads).
_v = cfg.get("usina", {}).get("vocabulario", {})
TB = {"producao": "producao_diaria", "desvios": "qualidade_desvios", "seguranca": "seguranca_registros", "entregas": "entregas_clientes", **_v.get("tabelas", {})}
CO = {"linha": "linha", "produto": "produto", "medida": "toneladas", "rendimento": "rendimento_pct", "tipo_desvio": "tipo_desvio",
      "cliente": "cliente", "segmento": "segmento", "entrega_medida": "toneladas", "no_prazo": "no_prazo", **_v.get("colunas", {})}
TX = {"resumo": "produção diária por linha, desvios de qualidade, registros de segurança e entregas a clientes",
      "pergunta_exemplo": "Qual linha produziu mais toneladas em novembro?",
      "pergunta_entregas": "Qual o percentual de entregas no prazo por segmento?",
      "formulas": f"Percentual de entregas no prazo = entregas com {CO['no_prazo']} verdadeiro dividido pelo total de entregas. Rendimento médio = média de {CO['rendimento']}.",
      "m2": f"Na {ROT}, qual linha produziu mais toneladas em novembro de 2026?", "m2_dica": "Pergunte ao Genie: 'qual linha produziu mais toneladas em novembro?'",
      "m3": "Qual linha teve o maior rendimento médio de 24 a 30/11/2026?", "m3_dica": "Pergunte ao Genie: 'rendimento médio por linha entre 24 e 30 de novembro'",
      "m4": "Em novembro, qual segmento de cliente teve o maior percentual de entregas no prazo?", "m4_dica": "Pergunte ao Genie: 'percentual de entregas no prazo por segmento em novembro'",
      "m5": "Qual tipo de desvio de qualidade mais se repetiu em novembro?", "m5_dica": "Pergunte ao Genie: 'quais desvios mais se repetiram em novembro?'",
      "ilustracao": "com a maior tonelagem",
      # Learn area: pairs of questions (before and after) that teach how to ask for business value. Industrial defaults.
      "boas_perguntas": [
        {"ruim": "Como está a produção?", "bom": "Quantas toneladas cada linha produziu em novembro, comparado com outubro?",
         "porque": "Tem métrica, período, recorte e comparação: a resposta já mostra onde cresceu e onde caiu."},
        {"ruim": "Tem problema de qualidade?", "bom": "Quais os 3 tipos de desvio de qualidade que mais se repetiram em novembro, por linha?",
         "porque": "Pede um ranking curto e o recorte certo para decidir onde agir primeiro."},
        {"ruim": "Me mostre as entregas", "bom": "Qual o percentual de entregas no prazo por segmento de cliente em novembro? Destaque os abaixo de 85%.",
         "porque": "Liga o número a uma meta, o que transforma a resposta numa decisão."},
        {"ruim": "Por que caiu?", "bom": "O rendimento médio por linha caiu entre 24 e 30/11? Compare com a semana anterior, por dia.",
         "porque": "Dá contexto (o quê, onde, quando) para o Genie investigar a causa."},
        {"ruim": "Segurança", "bom": "Quantos quase acidentes houve por área em novembro, e em qual área eles cresceram em relação a outubro?",
         "porque": "Uma palavra solta não diz o que medir; a versão boa aponta onde reforçar a prevenção."},
      ], **_v.get("textos", {})}

def q(v):
    if v is None: return "NULL"
    if isinstance(v, bool): return "TRUE" if v else "FALSE"
    if isinstance(v, (int, float)): return repr(v)
    if isinstance(v, dt.date): return f"DATE'{v.isoformat()}'"
    # Spark SQL literals: escape backslash first, then quotes; ";\n" never appears inside a literal (run_sql.py splits on it).
    return "'" + str(v).replace("\\", "\\\\").replace("'", "''").replace(";\n", "; ") + "'"

sql = []
def table(name, cols, rows, comment):
    colsql = ", ".join(f"{c} {t}" for c, t in cols)
    sql.append(f"CREATE OR REPLACE TABLE {fq}.{name} ({colsql}) COMMENT {q('SINTÉTICO. ' + comment)};")
    for i in range(0, len(rows), 400):
        vals = ",\n".join("(" + ", ".join(q(v) for v in r) + ")" for r in rows[i:i+400])
        sql.append(f"INSERT INTO {fq}.{name} VALUES\n{vals};")

D = dt.date
META = int(cfg.get("meta", 300))  # active users per month the program aims for (300+ since 02/12/2026)
# ---------- programa ----------
missoes = [
  # codigo, titulo, abre, fecha, janela, tema, pontos_missao, pontos_quiz
  ("M1", "Registro e primeira pergunta", D(2026,12,8), D(2026,12,12), "Dezembro", "Entrar no programa e entender o que conta como usuário ativo", 20, 10),
  ("M2", "Genie no bolso", D(2026,12,15), D(2026,12,19), "Dezembro", "Instalar o app Genie no celular e criar uma tarefa agendada semanal no Genie One", 20, 10),
  ("M3", "Desafio de fim de ano", D(2026,12,22), D(2027,1,2), "Dezembro e janeiro", f"Quiz bônus da {ROT} durante o recesso", 25, 0),
  ("M4", "Volta com Genie", D(2027,1,5), D(2027,1,9), "Janeiro", "Primeira pergunta do ano; o placar do mês recomeça", 20, 10),
  ("M5", "Ideia para o Genie Pitch", D(2027,1,12), D(2027,1,16), "Janeiro", "Enviar a ideia para o Genie Pitch: problema, pergunta e resultado", 20, 10),
  ("M6", "Treino do pitch", D(2027,1,19), D(2027,1,28), "Janeiro", "Treinar o pitch com a banca de IA, sem nota, e responder o quiz das regras", 20, 10),
  ("M7", "Genie Pitch", D(2027,1,19), D(2027,1,28), "Janeiro", "Pitch de até 5 minutos avaliado pela banca de IA, com a tela do Genie One; vale a maior nota", 30, 0),
]
table("calendario_missoes", [("codigo","STRING"),("titulo","STRING"),("abre","DATE"),("fecha","DATE"),("janela","STRING"),("tema","STRING"),("pontos_missao","INT"),("pontos_quiz","INT")],
      [list(m) for m in missoes], f"Calendário de missões do Programa Embaixador Genie da {EMP}.")
regras = [
  ("Registro e primeira pergunta no app", 50, "Obrigatório para participar"),
  ("Missão concluída", 20, "M1, M2, M4, M5 e M6"),
  ("Quiz certo na missão", 10, "Resposta descoberta perguntando ao Genie"),
  ("Pergunta no Genie One da sua área", 15, "Uma vez por mês"),
  ("Tarefa agendada no Genie One", 15, "Na M2"),
  ("Bônus de recesso", 25, "M3, de 22/12 a 02/01"),
  ("Todas as missões de dezembro", 30, "M1 e M2"),
  ("Todas as missões de janeiro", 30, "M4, M5 e M6"),
  ("Ideia enviada para o Genie Pitch", 30, "Na M5, até 16/01"),
  ("Destaque da semana na comunidade", 20, "Publicação escolhida pelos embaixadores"),
  ("Primeiro Genie Pitch avaliado", 30, "No app, de 19 a 28/01"),
  ("Nota do pitch", 50, "Metade da maior nota, até 50"),
  ("1º lugar no Genie Pitch", 150, "Maior nota quando o Genie Pitch fecha, em 28/01"),
  ("2º lugar no Genie Pitch", 120, "Segunda maior nota em 28/01"),
  ("3º lugar no Genie Pitch", 100, "Terceira maior nota em 28/01"),
  ("4º ao 10º lugar no Genie Pitch", 60, "Da quarta à décima maior nota em 28/01"),
]
table("regras_pontuacao", [("acao","STRING"),("pontos","INT"),("observacao","STRING")], [list(r) for r in regras], "Regras de pontuação do ranking.")
programa = [
  ("Mínimo do programa", "200 usuários ativos do Genie em dezembro e 200 em janeiro; abaixo disso, o programa não se qualifica"),
  ("Meta de usuários ativos por mês", f"{META} ou mais pessoas usando o Genie em dezembro e em janeiro"),
  ("Último dia que conta em dezembro", "28/12/2026"),
  ("Último dia que conta em janeiro", "28/01/2027"),
  ("O que conta como usuário ativo", "Uma pergunta ao Genie ou acesso ao Genie One no mês; abrir só dashboards não conta"),
  ("Data do Genie Pitch", "De 19/01 a 28/01/2027, no app; o top 10 fecha em 28/01"),
  ("Formato do Genie Pitch", "Pitch de até 5 minutos no app, com a tela do Genie One compartilhada, avaliado por uma banca de IA de 0 a 100 (dor, caso de uso, resultados, demonstração e clareza); treino livre e vale a maior nota"),
  ("Fim da gratuidade do Genie", "31/01/2027"),
  ("Embaixadores", " e ".join(cfg["embaixadores"])),
  ("Canal do programa no Teams", cfg["canal_teams"]),
  ("Prêmio do 1º ao 10º lugar do Genie Pitch", "Kit Databricks: mochila de nylon 20 litros e garrafa térmica 900 ml em aço inox, badge Top 10 e diploma com o badge Top 10"),
  ("Diploma de participação", "Para quem concluir o registro e usar o Genie em dezembro e em janeiro"),
]
table("programa", [("item","STRING"),("valor","STRING")], [list(r) for r in programa], "Informações gerais do programa.")
dicas_txt = [
  "Diga o período na pergunta: 'em novembro', 'nos últimos 3 meses'.",
  "Diga o recorte: 'por linha', 'por cliente', 'por área'.",
  # Follow-up example with a line of this industry's fictitious operation (not a steel line in a cement plant).
  f"Continue a conversa: 'e só para {((cfg.get('usina', {}).get('linhas') or [{}, {}])[1:2] or [{}])[0].get('linha', 'Galvanização')}?'.",
  "Peça um gráfico: 'mostre em gráfico de barras'.",
  "Clique para ver a consulta SQL que o Genie usou.",
  "Instale o app Genie no celular e pergunte no turno.",
  "Crie uma tarefa agendada: 'toda segunda, resumo da minha área'.",
  "Antes de abrir um chamado, pergunte ao Genie primeiro.",
  "Compare períodos: 'este mês contra o mês passado'.",
  "Peça o top 5: 'quais os 5 clientes com maior volume?'.",
]
dicas = []
d0 = D(2026,12,1)
for i in range(70):
    dicas.append((d0 + dt.timedelta(days=i), dicas_txt[i % len(dicas_txt)]))
table("dicas_genie", [("data","DATE"),("dica","STRING")], [list(r) for r in dicas], "Uma dica de uso do Genie por dia.")
table("areas_programa", [("area","STRING"),("meta_participantes","INT")], [[a["area"], a["meta"]] for a in cfg["areas"]], "Áreas participantes e meta de pessoas.")
table("perguntas_exemplo", [("area","STRING"),("pergunta","STRING")], [[a["area"], p] for a in cfg["areas"] for p in a["perguntas"]], "Perguntas de exemplo por área.")
faq = [
  ("Tem custo?", "O Genie não tem custo para usuários nomeados até 31/01/2027; o processamento do SQL warehouse é controlado pela TI."),
  ("Vou ver dados que não deveria?", "Não. O Genie respeita as permissões do Unity Catalog."),
  ("Os embaixadores veem quem usa o Genie?", "Sim, só para o programa: nome, área, dias de uso e número de perguntas no mês, para convidar e lembrar colegas. O conteúdo das perguntas não aparece."),
  ("Os dados deste app são reais?", f"Não. São sintéticos, sobre o programa e uma {ROT}."),
  ("O que conta para o placar da minha área?", "Cada pessoa da área que faz pelo menos uma pergunta no Genie no mês."),
  ("Preciso saber SQL?", "Não. Basta perguntar como a um colega."),
  ("Preciso instalar algo ou pedir licença?", "Não. Basta o acesso ao Databricks One liberado pela TI para o programa. Se este app abriu, você já tem."),
  ("Funciona no celular?", "Sim. O app abre no navegador do celular, e o Genie One também funciona no app Databricks para iOS e Android."),
  ("O que é o Genie One?", "É a entrada do Databricks para quem usa dados no dia a dia: você escolhe o Genie da sua área e pergunta em português."),
  ("Por que o quiz da missão está bloqueado?", "O quiz libera depois da sua primeira pergunta ao Genie dentro da missão aberta. Faça a pergunta no chat e volte ao quiz."),
  ("Perdi uma missão, e agora?", "Cada missão vale só nas suas datas, mas a próxima conta normalmente, e o uso do Genie One da sua área vale todo mês."),
  ("Como funciona o Genie Pitch?", "Não tem dia de evento: de 19 a 28/01/2027 você faz o pitch na página Pitch do app, em até 5 minutos, compartilhando a tela do Genie One. Uma banca de IA dá nota de 0 a 100. Você pode treinar sem nota e repetir a avaliação quantas vezes quiser; vale a maior nota. As 10 maiores notas em 28/01 ganham pontos extras e prêmios."),
  ("O pitch é gravado?", "Não. O áudio vira texto e é descartado, e a tela vira uma descrição curta. Ficam guardados só a transcrição e a avaliação, que os embaixadores podem ler."),
  ("O que a banca de IA avalia no pitch?", "Dor do negócio (25%), caso de uso com o Genie (20%), resultados alcançados com números (25%), demonstração no Genie One explicando a pergunta e o resultado (15%) e clareza com próximo passo (15%). Sem a tela do Genie One, a demonstração vale no máximo 20."),
  ("Quem vê meu nome e minhas perguntas?", "O placar e a comunidade mostram seu nome, sua área e seus pontos, com o aceite que você deu no cadastro. O texto das perguntas fica visível só para os embaixadores."),
  ("Onde aprendo mais sobre o Genie?", "Na página Aprenda do app: vídeos curtos da Databricks (em inglês, com legendas automáticas) e cursos gratuitos da Databricks Academy. Marque 3 vídeos como assistidos para ganhar o badge Aprendiz Genie."),
  ("Como publico na comunidade?", "Na página Comunidade, conte uma descoberta com o Genie ou uma ideia. A publicação aparece depois que um embaixador aprova. As escolhidas como destaque da semana valem +20 pontos. Não publique dados confidenciais."),
  ("Como o uso do Genie One entra nos pontos?", "Você declara em cada missão o que perguntou no Genie One da sua área. Os embaixadores podem conferir."),
]
table("faq", [("pergunta","STRING"),("resposta","STRING")], [list(r) for r in faq], "Perguntas frequentes do programa.")

# ---------- usina fictícia ----------
u = cfg["usina"]
ini = dt.date.fromisoformat(u["inicio"]); fim = dt.date.fromisoformat(u["fim"])
dias = [(ini + dt.timedelta(days=i)) for i in range((fim - ini).days + 1)]
prod = []
for d in dias:
    for l in u["linhas"]:
        sazon = 1.0 + (0.04 if d.month == 11 else 0) - (0.06 if d.weekday() == 6 else 0)
        ton = round(l["ton_dia"] * sazon * rnd.uniform(0.86, 1.10), 1)
        rend = round(min(99.5, l["rend"] + rnd.uniform(-1.6, 1.4)), 2)
        prod.append((d, l["linha"], l["produto"], ton, rend))
table(TB["producao"], [("data","DATE"),(CO["linha"],"STRING"),(CO["produto"],"STRING"),(CO["medida"],"DOUBLE"),(CO["rendimento"],"DOUBLE")], [list(r) for r in prod],
      _v.get("comentarios", {}).get("producao", f"Produção diária por linha de uma {ROT} (dados inventados)."))
desv = []
for d in dias:
    for l in u["linhas"]:
        for t in u["desvios"]:
            if rnd.random() < 0.35:
                desv.append((d, l["linha"], t, rnd.randint(1, 9)))
table(TB["desvios"], [("data","DATE"),(CO["linha"],"STRING"),(CO["tipo_desvio"],"STRING"),("quantidade","INT")], [list(r) for r in desv], _v.get("comentarios", {}).get("desvios", f"Desvios de qualidade da {ROT}."))
seg = []
for d in dias:
    for a in u["areas_seguranca"]:
        for t in u["tipos_seguranca"]:
            if rnd.random() < 0.18:
                seg.append((d, a, t, rnd.randint(1, 3)))
table(TB["seguranca"], [("data","DATE"),("area","STRING"),("tipo","STRING"),("quantidade","INT")], [list(r) for r in seg], f"Registros de segurança da {ROT}.")
ent = []
prazo_base = {"Automotivo": 0.93, "Linha branca": 0.88, "Construção civil": 0.84, "Distribuição": 0.90, "Embalagens": 0.86, "Máquinas e equipamentos": 0.81}
prazo_base.update(u.get("prazo_segmentos", {}))  # segments of other industries
for d in dias:
    for c in u["clientes"]:
        if d.weekday() < 6 and rnd.random() < 0.55:
            ent.append((d, c["cliente"], c["segmento"], round(rnd.uniform(80, 900), 1), rnd.random() < prazo_base[c["segmento"]]))
table(TB["entregas"], [("data","DATE"),(CO["cliente"],"STRING"),(CO["segmento"],"STRING"),(CO["entrega_medida"],"DOUBLE"),(CO["no_prazo"],"BOOLEAN")], [list(r) for r in ent], _v.get("comentarios", {}).get("entregas", "Entregas a clientes fictícios."))

# ---------- gabarito dos quizzes (calculado dos mesmos dados) ----------
nov = [p for p in prod if p[0].month == 11]
tot = defaultdict(float)
for p in nov: tot[p[1]] += p[3]
top_linha_nov = max(tot, key=tot.get)
ult = [p for p in prod if p[0] >= D(2026,11,24)]
rs = defaultdict(list)
for p in ult: rs[p[1]].append(p[4])
top_rend = max(rs, key=lambda k: sum(rs[k]) / len(rs[k]))
seg_nov = defaultdict(lambda: [0, 0])
for e in ent:
    if e[0].month == 11:
        seg_nov[e[2]][0] += 1; seg_nov[e[2]][1] += 1 if e[4] else 0
top_seg = max(seg_nov, key=lambda k: seg_nov[k][1] / seg_nov[k][0])
desv_nov = defaultdict(int)
for x in desv:
    if x[0].month == 11: desv_nov[x[2]] += x[3]
top_desv = max(desv_nov, key=desv_nov.get)
linhas = [l["linha"] for l in u["linhas"]]
def opts(correct, pool):
    o = [correct] + [p for p in pool if p != correct][:3]
    rnd.shuffle(o); return o
quizzes = {
  "M1": {"pergunta": "Qual é o último dia de dezembro que conta para a meta do programa?", "dica": "Pergunte ao Genie: 'qual o último dia que conta em dezembro?'",
         "opcoes": ["28/12/2026", "31/12/2026", "19/12/2026", "15/12/2026"], "resposta": "28/12/2026"},
  "M2": {"pergunta": TX["m2"], "dica": TX["m2_dica"],
         "opcoes": opts(top_linha_nov, linhas), "resposta": top_linha_nov},
  "M3": {"pergunta": TX["m3"], "dica": TX["m3_dica"],
         "opcoes": opts(top_rend, linhas), "resposta": top_rend},
  "M4": {"pergunta": TX["m4"], "dica": TX["m4_dica"],
         "opcoes": opts(top_seg, list(prazo_base)), "resposta": top_seg},
  "M5": {"pergunta": TX["m5"], "dica": TX["m5_dica"],
         "opcoes": opts(top_desv, u["desvios"]), "resposta": top_desv},
  "M6": {"pergunta": "Quantos minutos tem o Genie Pitch?", "dica": "Pergunte ao Genie: 'como funciona o Genie Pitch?'",
         "opcoes": ["5 minutos", "3 minutos", "10 minutos", "15 minutos"], "resposta": "5 minutos"},
}
regulamento = [
  f"Participam pessoas da {EMP} com acesso ao Databricks One.",
  "O registro é pessoal e fica completo com a primeira pergunta respondida pelo Genie no app.",
  "Os pontos de cada missão só contam dentro das datas dela.",
  "As janelas do programa vão até 28/12/2026 (dezembro) e até 28/01/2027 (janeiro).",
  "O uso do Genie One da área é declarado pela pessoa e pode ser conferido pelos embaixadores.",
  "O Genie Pitch é um pitch de até 5 minutos feito no app entre 19 e 28/01/2027, com a tela do Genie One compartilhada, avaliado por uma banca de IA. Vale a maior nota de cada pessoa.",
  "O top 10 é definido pelas maiores notas às 23h59 de 28/01/2027; em caso de empate, vence quem chegou primeiro à nota. Os embaixadores podem anular um pitch com conteúdo impróprio ou dado confidencial.",
  "As publicações da comunidade passam pela aprovação dos embaixadores antes de aparecer.",
  "Os embaixadores podem corrigir pontos em caso de erro ou uso indevido.",
  "As 10 maiores notas do Genie Pitch recebem o mesmo prêmio: o kit Databricks com mochila e garrafa térmica, o badge Top 10 e o diploma com o badge Top 10.",
  "Recebe o diploma de participação quem concluir o registro e usar o Genie em dezembro e em janeiro.",
  "Para convidar e lembrar colegas, os embaixadores veem, só para o programa, quem usou o Genie na empresa no mês (nome, área, dias de uso e perguntas), a partir das tabelas de sistema do workspace.",
  f"Os prêmios seguem a política de brindes da {EMP}.",
  "Você pode sair do programa a qualquer momento pelo menu do seu nome: seus dados no app (cadastro, perguntas, pitches e publicações) são apagados.",
  "Os dados do app são apagados até 90 dias depois do fim do programa.",
]
sobre = {
  "objetivo": f"Levar o Genie ao dia a dia da {EMP}: que {META} ou mais pessoas façam perguntas aos dados em dezembro e em janeiro, e que as melhores ideias cheguem ao Genie Pitch.",
  "premios": [
    {"titulo": "Mochila", "texto": "Mochila de nylon 20 litros Databricks.", "imagem": "/premios/mochila.jpg"},
    {"titulo": "Garrafa térmica", "texto": "Garrafa térmica 900 ml em aço inox Databricks.", "imagem": "/premios/garrafa.jpg"},
    {"titulo": "1º ao 10º lugar", "texto": "O kit Databricks completo (mochila e garrafa térmica), o badge Top 10 e o diploma com o badge Top 10."},
    {"titulo": "Todos os participantes", "texto": "Badges no app a cada conquista, lugar no ranking da sua área e diploma de participação para quem usar o Genie em dezembro e em janeiro."},
  ],
  "canal_teams": cfg.get("canal_teams", ""),
}
# ---------- área Aprenda: vídeos curtos (YouTube oficial Databricks) e cursos da Databricks Academy ----------
VIDEOS_PADRAO = [
  {"id": "lAE99RigAk0", "titulo": "Genie One Beginner's Guide: Explore Data & Automate Tasks", "nivel": "Começar", "minutos": 6,
   "resumo": "O básico do Genie One: explorar os dados da empresa, montar gráficos, criar documentos e automatizar tarefas repetitivas."},
  {"id": "a5vy8IKvreQ", "titulo": "How to Build Custom Skills in Genie One in Minutes", "nivel": "Começar", "minutos": 3,
   "resumo": "Transforme um modelo de relatório que você já usa numa skill pronta para rodar no Genie One, em poucos minutos."},
  {"id": "bbd-GpsqvbE", "titulo": "Create a Genie Agent from Genie One", "nivel": "Ir além", "minutos": 5,
   "resumo": "Crie um Genie Agent a partir de uma conversa no Genie One, para fluxos que se repetem e temas da sua área."},
  {"id": "a1mlu933jB4", "titulo": "Prepare for meetings with Genie One", "nivel": "Ir além", "minutos": 4,
   "resumo": "Junte notas de reunião e outros textos a um Genie Agent para ele responder com citações, ao lado dos dados estruturados."},
  {"id": "JknKHKDMYpM", "titulo": "How Genie Ontology Enhances AI Cowork", "nivel": "Ir além", "minutos": 15,
   "resumo": "Demonstração da Genie Ontology: o contexto da empresa que deixa as respostas e as ações da IA mais precisas."},
]
CURSOS_PADRAO = [
  {"titulo": "Answering Business Questions with Databricks Genie", "publico": "Quem usa dados no dia a dia", "duracao": "3 h",
   "detalhe": "Introdução ao Genie One para negócio, sem SQL.", "gratuito": True,
   "url": "https://www.databricks.com/training/catalog/answering-business-questions-with-databricks-genie-7559"},
  {"titulo": "Databricks AI/BI for Self-Service Analytics", "publico": "Negócio e analistas", "duracao": "2 h",
   "detalhe": "Painéis e perguntas ao Genie, numa versão mais curta.", "gratuito": True,
   "url": "https://customer-academy.databricks.com/learn/courses/3478/databricks-aibi-for-self-service-analytics"},
  {"titulo": "Building Reliable Conversational Agents with Genie", "publico": "Embaixadores e quem cria salas Genie", "duracao": "cerca de 2 h (autoguiado)",
   "detalhe": "Como montar e melhorar um Genie Agent: exemplos, benchmarks e governança. A versão autoguiada é gratuita; a turma com instrutor é paga.", "gratuito": True,
   "url": "https://www.databricks.com/training/catalog/building-reliable-conversational-agents-with-genie-5217"},
]
videos = cfg.get("videos", VIDEOS_PADRAO)
cursos = cfg.get("cursos", CURSOS_PADRAO)
table("aprenda", [("tipo","STRING"),("titulo","STRING"),("nivel_ou_publico","STRING"),("duracao","STRING"),("resumo","STRING"),("link","STRING")],
      [["video", v["titulo"], v["nivel"], f'{v.get("minutos", "")} min', v["resumo"], f'https://www.youtube.com/watch?v={v["id"]}'] for v in videos]
      + [["curso", c["titulo"], c["publico"], c["duracao"], c["detalhe"], c["url"]] for c in cursos],
      "Vídeos curtos e cursos recomendados na área Aprenda do app. Vídeos e cursos em inglês.")

cal = [{"codigo": m[0], "titulo": m[1], "abre": m[2].isoformat(), "fecha": m[3].isoformat(), "janela": m[4], "tema": m[5],
        "pontos_missao": m[6], "pontos_quiz": m[7], "quiz": quizzes.get(m[0])} for m in missoes]
json.dump({"tabelas": TB, "resumo": TX["resumo"], "perguntas": [TX["pergunta_exemplo"], TX["pergunta_entregas"]], "formulas": TX["formulas"]}, open(os.path.join(out, "vocabulario.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
json.dump({"empresa": EMP, "empresa_curta": cfg["empresa_curta"], "embaixadores": cfg["embaixadores"], "areas": [a["area"] for a in cfg["areas"]],
           "missoes": cal, "tabelas": f"{fq}", "programa": [{"item": a, "valor": b} for a, b in programa],
           "regras": [{"acao": a, "pontos": b, "observacao": c} for a, b, c in regras], "faq": [{"pergunta": a, "resposta": b} for a, b in faq],
           "regulamento": regulamento, "sobre": sobre, "videos": videos, "cursos": cursos, "meta": META,
           "operacao": {"rotulo": ROT, "linha_exemplo": top_linha_nov, "pergunta_exemplo": TX["pergunta_exemplo"], "ilustracao": TX["ilustracao"]}, "exemplo_pitch": EXEMPLO_PITCH, "boas_perguntas": TX["boas_perguntas"], "uso_demo": cfg.get("uso_demo", {})}, open(os.path.join(out, "missoes.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
# English and Spanish: the prose fields listed in dados/traducoes/campos.json become {"pt", "en", "es"} when the catalog
# (dados/traducoes/parte*.json, keyed by the Portuguese text) has both translations; the rest stays a plain Portuguese string.
def traduzir_config(caminho):
    import glob as _glob
    base = os.path.join(os.path.dirname(os.path.abspath(__file__)), "traducoes")
    if not os.path.exists(os.path.join(base, "campos.json")):
        return 0, 0
    campos = set(json.load(open(os.path.join(base, "campos.json"), encoding="utf-8")))
    cat = {}
    for f in sorted(_glob.glob(os.path.join(base, "parte*.json"))):
        cat.update({k: v for k, v in json.load(open(f, encoding="utf-8")).items() if v.get("en") and v.get("es")})
    cont = [0, 0]
    # Quiz options and answers that are values of the fictitious data (line, defect, client names) stay as in the data,
    # because Genie answers with the value in the tables.
    dados = set()
    def junta(o):
        if isinstance(o, dict):
            for v in o.values(): junta(v)
        elif isinstance(o, list):
            for v in o: junta(v)
        elif isinstance(o, str):
            dados.add(o)
    junta(cfg.get("usina", {}))
    QUIZ = {".missoes[].quiz.opcoes[]", ".missoes[].quiz.resposta"}
    def walk(o, path):
        if isinstance(o, dict):
            return {k: walk(v, f"{path}.{k}") for k, v in o.items()}
        if isinstance(o, list):
            return [walk(v, f"{path}[]") for v in o]
        if isinstance(o, str) and path in campos and o.strip() and not (path in QUIZ and o in dados):
            cont[1] += 1
            t = cat.get(o)
            # Install by company file: the text already carries the company name, while the catalog keeps the
            # sector-pack form with markers. Look it up with the markers and put the real values back.
            trocas = [(v, m) for v, m in ((EMP, "__EMPRESA__"), (cfg.get("empresa_curta", ""), "__EMPRESA_CURTA__"),
                                          (cfg.get("canal_teams", ""), "__CANAL__")) if v and not v.startswith("__")]
            if not t:
                for v, m in sorted(trocas, key=lambda x: -len(x[0])):
                    t = cat.get(o.replace(v, m))
                    if t:
                        t = {k: t[k].replace(m, v) for k in ("en", "es")}
                        break
            if t:
                cont[0] += 1
                return {"pt": o, "en": t["en"], "es": t["es"]}
        return o
    d = json.load(open(caminho, encoding="utf-8"))
    json.dump(walk(d, ""), open(caminho, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return cont[0], cont[1]

trad, total = traduzir_config(os.path.join(out, "missoes.json"))
print(f"ok: {len(sql)} comandos; produção {len(prod)}, desvios {len(desv)}, segurança {len(seg)}, entregas {len(ent)}; traduzidos {trad} de {total} textos")
print("gabarito:", {k: v["resposta"] for k, v in quizzes.items()})
# Last: every table() above, including the learn area, goes into the SQL file.
open(os.path.join(out, "tabelas.sql"), "w", encoding="utf-8").write("\n".join(sql) + "\n")
