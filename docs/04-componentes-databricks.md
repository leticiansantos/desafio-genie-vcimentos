# 04 · Componentes Databricks de que o app depende

Cada funcionalidade do app, o componente Databricks por trás, quem executa (o **login da pessoa**, OBO, ou o **service principal** do app) e o que acontece se faltar.

| Funcionalidade | Componente | Recurso | Quem executa | Escopo do app | Permissão necessária | Se faltar |
|---|---|---|---|---|---|---|
| Chat do Genie One (passo 1) | Genie One via **AI Gateway** (MCP) | `system.ai.genie_one_mcp`, rota `/ai-gateway/mcp-services/system.ai.genie_one_mcp` | Pessoa | `ai-gateway` | Uso do MCP no Unity Gateway; SELECT nos dados da área | O chat mostra "O Genie One recusou o acesso" |
| Perguntas sugeridas abaixo da resposta (Genie One e modo Agente) | **AI Gateway** com modelo hospedado | `system.ai.llama-4-maverick`, rota `/ai-gateway/mlflow/v1/chat/completions` (variável `MODELO_SUGESTOES`) | Pessoa | `ai-gateway` | Uso do modelo liberado ao grupo na tela do Unity Gateway | As sugestões simplesmente não aparecem (o chat segue) |
| VC em números, modos Chat e Agente (passo 2) | **Genie** (space) e **Genie Agents** | Space `GENIE_GERAL_SPACE_ID`; agente por `/api/2.0/genie/agents/{id}/responses` (SSE) | Pessoa | `genie` | CAN_RUN no space; SELECT em `vc_workshops.vc_geral`; modo Agente habilitado no workspace | O modo Agente mostra "não disponível"; o Chat continua |
| Conectores e SharePoint (passo 3) | **Unity Gateway / MCP** gerenciado | `system.ai.microsoft_365` (e opcionais `google_drive`, `gmail`, `google_calendar`, `slack`) | Pessoa | `ai-gateway` | Consentimento do Entra ID (docs/03); uso do MCP | O cartão mostra o guia para conectar pelo Genie One |
| Minhas planilhas (passo 3) | **SQL Warehouse** + **Unity Catalog Volumes** | `read_files`, `CREATE TABLE`, volume `u_<pessoa>` em `planilhas_<área>`; Files API | Pessoa | `sql`, `files` | CAN_USE no warehouse; CREATE TABLE e CREATE VOLUME no schema (docs/02) | "Você ainda não tem permissão para guardar planilhas…" |
| Banca do Genie Pitch (nota) e resumo do pitch | **Model Serving** (modelo hospedado pela Databricks) | `MODEL_DEFAULT` = `databricks-gpt-oss-120b` | Service principal | (recurso do app) | CAN_QUERY no endpoint | O pitch não é avaliado ("A banca não conseguiu avaliar agora") |
| Descrição das telas do pitch | Model Serving (lê imagens) | `MODEL_FAST` = `databricks-llama-4-maverick` | Service principal | (recurso do app) | CAN_QUERY no endpoint | A banca avalia sem a descrição das telas |
| Transcrição da fala (STT) | Model Serving com **Whisper** do próprio workspace | `MODEL_STT` = `vc-stt`, `MODEL_STT_TIPO=whisper` (criado com `scripts/registrar_whisper.py`) | Service principal | (recurso do app) | CAN_QUERY no endpoint | Sem STT o pitch não abre ("modelo de fala") |
| Voz da banca (TTS, opcional) | Navegador ou Model Serving | `MODEL_TTS` vazio = voz do navegador (padrão) | Pessoa (navegador) ou service principal | (recurso do app) | Nenhuma no padrão; CAN_QUERY se houver `MODEL_TTS` | A banca fala com a voz do navegador ou fica em texto |
| Estado do programa (cadastro, passos, pitches, calendário, CSVs) | **Lakebase** (Postgres) | Projeto `LAKEBASE_PROJECT` | Service principal | (recurso do app) | Criado pelo instalador | O app não inicia |
| Uso do Genie, Perfis e custo | **System tables** + SQL Warehouse | `system.billing.usage`, `list_prices`; views `sys_genie_audit` e `sys_query_metricas` | Service principal | (recurso do app) | SELECT nas tabelas e views; CAN MONITOR no warehouse | As abas pedem os acessos (os comandos aparecem na tela) |
| Mapa dos dados (linhagem) | System tables | `system.access.table_lineage` | Pessoa | `sql` | SELECT | O mapa sai sem linhagem |
| Alerta de prazos no Teams | **Databricks SQL Alerts** + destino de notificação | `lembretes/criar_alerta_jornada.py`, `DESTINO_ALERTA=dest:<id>` | Quem instala | (nenhum) | Destino Microsoft Teams criado pela TI | Sem aviso automático (o embaixador usa "Avisar quem está atrasado") |
| Custo de cada pergunta no chat do programa | **Query History API** + SQL Warehouse | `/api/2.0/sql/history/queries`, `/api/2.0/sql/warehouses/{id}` | Service principal | (recurso do app) | CAN MONITOR no warehouse | O cartão de custo da pergunta fica indisponível |
| Nomes das pessoas em Uso do Genie | **SCIM** do workspace | `/api/2.0/preview/scim/v2/Users` | Service principal | (recurso do app) | Leitura de usuários do workspace | A aba mostra o e-mail no lugar do nome |
| Genie do programa | **Genie** (space) | O próprio "VC em números" (`GENIE_GERAL_SPACE_ID`); `/api/2.0/genie/spaces/{id}` | Service principal | (recurso do app) | CAN_MANAGE no space do programa | O wizard não atualiza o Genie do programa |
| O app em si | **Databricks Apps** (AppKit) | `APP_NAME=desafio-genie-vcimentos` | Pessoa (OBO) e service principal | `genie`, `ai-gateway`, `sql`, `files` | CAN_USE no app para o grupo | Sem acesso ao app |

Observações:
- **AI Gateway / Unity Gateway** é a porta única para o Genie One, os conectores e o modelo das sugestões: tudo passa com o login da pessoa e aparece na governança do gateway (quem chamou, quando, custo).
- O Genie (Genie One e Genie Agents) não tem custo de IA até 31/01/2027. As consultas que ele faz usam o SQL Warehouse, que é cobrado.
- **Sem ADI:** a VC não tem ADI, então não há Claude nem Gemini nesta instalação. Todos os modelos são hospedados pela Databricks ou são o Whisper do próprio workspace.

## Modelos da VC (sem ADI)

| Uso | Variável | Modelo | Observação |
|---|---|---|---|
| Banca e resumo do pitch | `MODEL_DEFAULT` | `databricks-gpt-oss-120b` | Devolve a nota e o resumo em JSON |
| Descrição das telas | `MODEL_FAST` | `databricks-llama-4-maverick` | Lê a imagem das telas |
| Transcrição | `MODEL_STT` = `vc-stt`, `MODEL_STT_TIPO=whisper` | Whisper, em CPU | Ver a seção Whisper abaixo |
| Voz da banca | `MODEL_TTS` | vazio | Vazio = voz do navegador |
| Sugestões de perguntas | `MODELO_SUGESTOES` = `system.ai.llama-4-maverick` | Via AI Gateway | Usa o login da pessoa |

### Teste da banca (06/12/2026)

Em 3 pitches de teste, o GPT-OSS 120B manteve a mesma ordem de notas do Claude Sonnet (modelo da versão base):

| Pitch | GPT-OSS 120B | Claude Sonnet |
|---|---|---|
| Forte | 89 | 73 |
| Médio | 42 | 15 |
| Fraco | 4 | 3 |

O JSON veio válido e com resumo nos 3. O GPT-OSS é mais generoso com pitches médios. Por isso, **os embaixadores devem revisar as 10 primeiras notas antes de divulgar o resultado**. O Qwen 3.5 falhou no JSON do resumo e não foi escolhido.

### Whisper (transcrição)

Crie o endpoint uma vez, na máquina de quem instala, com a Databricks CLI logada:

```bash
python3.10 -m venv /tmp/vc-stt-venv
/tmp/vc-stt-venv/bin/pip install faster-whisper==1.1.1 requests soundfile "mlflow-skinny[databricks]" databricks-sdk pandas
/tmp/vc-stt-venv/bin/python scripts/registrar_whisper.py --profile vc --catalog vc_workshops --schema <esquema, por exemplo desafio_genie> --endpoint vc-stt
```

Depois, em `install/vc.env`: `MODEL_STT=vc-stt` e `MODEL_STT_TIPO=whisper`. Rode `./install.sh install/vc.env` de novo.

- O áudio do pitch vai só para o endpoint, fica dentro do workspace e não é guardado.
- O endpoint roda em CPU e escala a zero quando não é usado. O primeiro pitch depois de um tempo parado demora mais para começar.
- Medido no FEVM em 06/12/2026 (modelo medium, CPU Small): um trecho de 57 s de fala levou 65 s para transcrever, com ótima qualidade em português e espanhol. O limite do app é 90 s por trecho de 60 s, então a folga é pequena com muitos pitches ao mesmo tempo. Se a fila crescer na semana do pitch, aumente o tamanho do endpoint (Medium) na tela de Serving.
- O vocabulário (Genie One, Databricks) vai ao Whisper como uma frase no idioma da fala. Uma lista solta de palavras fazia o Whisper repetir "Genie One" em espanhol e a transcrição de 6 s levava 3 minutos.
- O app transcreve no máximo 2 trechos ao mesmo tempo (os outros esperam na fila) e não reenvia um trecho que estourou o tempo, para não dobrar a carga do endpoint. Uma resposta igual à frase de vocabulário é descartada (é eco do Whisper em trecho silencioso).
- **Na semana do Genie Pitch**, deixe o endpoint sempre ligado e, se houver muitos pitches ao mesmo tempo, maior: rode de novo `scripts/registrar_whisper.py ... --version <versão registrada> --sempre-ligado --workload Medium`. Ao fim da janela, rode sem `--sempre-ligado` e com `--workload Small` para voltar ao normal (escala a zero, sem custo parado).
- Antes de abrir a janela, faça 3 pitches de teste ao mesmo tempo e confira nos logs do app se nenhum trecho passou do limite (`não respondeu em`).

## Checklist de ativação (na ordem)

1. ☐ Modelos `databricks-gpt-oss-120b` e `databricks-llama-4-maverick` disponíveis no workspace (modelos hospedados pela Databricks, sem ADI).
2. ☐ Endpoint Whisper `vc-stt` criado com `scripts/registrar_whisper.py` (seção Whisper).
3. ☐ Endpoints de Model Serving para `MODEL_DEFAULT`, `MODEL_FAST` e `MODEL_STT` (e `MODEL_TTS` só se quiser voz de Model Serving).
4. ☐ Uso de `system.ai.genie_one_mcp` e `system.ai.llama-4-maverick` liberado ao grupo de participantes no Unity Gateway.
5. ☐ Genie One e Genie Agents (modo Agente) habilitados no workspace.
6. ☐ Consentimento do Microsoft 365 (docs/03).
7. ☐ SQL Warehouse serverless com CAN_USE para o grupo.
8. ☐ Lakebase disponível na região do workspace.
9. ☐ Databricks Apps habilitado; OAuth de usuário (escopos) permitido pela política da conta.
10. ☐ Destino de notificação do Teams (Configurações → Destinos de notificação → Microsoft Teams) com o webhook do canal do programa.
11. ☐ Admin da conta disponível para o REVOKE das tabelas de sistema (docs/02).

## Custos

| Item | Como é cobrado |
|---|---|
| SQL Warehouse | Tempo ligado (as perguntas ao Genie e as planilhas usam o warehouse) |
| Modelos (banca, telas, STT, sugestões) | Tokens ou tempo do endpoint, no consumo da VC |
| Endpoint Whisper (CPU) | Tempo ligado; escala a zero quando não é usado |
| Databricks Apps | Tempo em que o app fica ligado |
| Lakebase | Capacidade do projeto (pequena: só o estado do programa) |
| Genie One e Genie Agents | Sem custo de IA até 31/01/2027 |
