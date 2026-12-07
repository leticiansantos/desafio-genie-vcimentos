# 01 · Instalação passo a passo

Roteiro para instalar o **Desafio Genie Votorantim Cimentos** (`desafio-genie-vcimentos`) no workspace Databricks da VC. Leva de 1 a 2 horas com os acessos em mãos. Cada item com ☐ é uma conferência.

## 0. Quem precisa estar junto

| Papel | Para quê |
|---|---|
| Admin do workspace Databricks | Criar o app, o Lakebase, o warehouse, os modelos, o endpoint Whisper e dar os acessos |
| Dono do catálogo `vc_workshops` (ou admin do metastore) | Criar `vc_geral`, os schemas de planilhas e de dados e os GRANTs (docs/02) |
| Admin da conta Databricks | Revogar o acesso direto às tabelas de sistema (docs/04) |
| Admin do Entra ID (Cloud Application Administrator) | Consentimento do conector Microsoft 365 (docs/03) |
| TI de colaboração | Destino do canal do Teams para o alerta (docs/05) |

## 1. Pré-requisitos na máquina de quem instala

- Databricks CLI 1.20 ou mais nova, Node 22+ com npm, Python 3, `zip` e `unzip`.
- Para o Whisper (docs/04): Python 3.10 para criar o venv.
- `databricks auth login --host https://<url do workspace da VC> --profile vc`
- ☐ `databricks current-user me --profile vc` responde com o seu e-mail.

## 2. Habilitar os componentes Databricks (docs/04)

Siga o **Checklist de ativação** de [04-componentes-databricks.md](04-componentes-databricks.md): modelos hospedados (GPT-OSS 120B e Llama 4 Maverick), o endpoint Whisper, Genie One, Genie Agents, AI Gateway, Lakebase, SQL Warehouse serverless e Databricks Apps. A VC não usa ADI: não há Claude nem Gemini nesta instalação.

## 3. Dados e acessos no Unity Catalog (docs/02)

1. Crie as tabelas do "VC em números": rode `vc/vc-geral/vc-geral.sql` no SQL Editor (cria `vc_workshops.vc_geral` com 6 tabelas públicas da VC).
2. Gere o SQL de acessos com o grupo dos participantes e revise:
   ```bash
   python3 -I scripts/gerar_acessos_vc.py "<grupo dos participantes>" > vc/acessos.sql
   ```
   Troque os `<grupo da área ...>` pelos grupos do Entra ID de cada área e rode no SQL Editor.
3. ☐ O schema `vc_workshops.logistica` tem as tabelas do workshop de Logística (24/09/2026). Confirme os nomes com o time da Lorena. No FEVM (teste), o schema sintético `ws_vc_logistica`, gerado por `scripts/gerar_logistica_sintetica.py`, faz esse papel.
4. ☐ Os schemas `vc_workshops.planilhas_<área>` e `planilhas_outras` foram criados pelo SQL de acessos.

## 4. Agente "VC em números"

```bash
python3 -I scripts/criar_agente_vc.py vc <warehouse_id> vc_workshops.vc_geral
```

Guarde o `space_id` impresso e cole em `GENIE_GERAL_SPACE_ID` no `install/vc.env`. A definição do agente está em `vc/agente-vc-em-numeros.json`. ☐ Abra o agente no Genie e faça uma das perguntas de exemplo.

## 5. Conectores MCP e SharePoint (docs/03)

O admin do Entra ID faz o consentimento organizacional em `system.ai.microsoft_365`. ☐ Um usuário de teste conecta e encontra um arquivo do SharePoint.

## 6. Configurar e instalar o app

```bash
cp install/vc.env.exemplo install/vc.env     # preencha os <...> (warehouse, grupo, embaixadores, space_id, destino Teams)
./install.sh install/vc.env
```

O instalador, nesta ordem: cria o schema do programa e usa o agente "VC em números" como Genie do programa (passos 1 e 2, sem dados fictícios), cria o Lakebase (3), gera e publica o app com os escopos de usuário (4), dá as permissões ao app e aos participantes, cria as views filtradas das tabelas de sistema (5) e cria o alerta de prazos (6). No fim mostra a URL do app.

Se `MODEL_STT_TIPO=whisper` e o endpoint `vc-stt` não existir, o instalador para e pede que você crie o endpoint antes (docs/04).

Para só republicar o app depois de uma mudança: `./deploy.sh install/vc.env`.

Se algum passo pedir um admin (por exemplo "Peça ao admin do metastore para rodar"), o instalador imprime o SQL exato: passe para quem tem o acesso e rode de novo.

## 7. Primeiro acesso

1. Abra a URL do app com um dos `EMBAIXADORES`. Não há wizard: a empresa, a marca e as áreas já vêm de `dados/vc.json` e `vc/`. O cadastro de cada pessoa (nome e área, com a opção "Outra" livre) acontece no Início.
2. Embaixadores → Calendário: confira as datas (Fase 1 até 24/12, pitch de 05/01 a 27/01).
3. Embaixadores → Equipe: inclua os outros embaixadores.

## 8. Conferência antes de abrir para todos

- ☐ Início: o cadastro pede a área; depois aparecem os 4 passos e o chat do Genie One.
- ☐ Genie One responde a uma pergunta da área com o login da pessoa (e as sugestões aparecem abaixo da resposta).
- ☐ VC em números responde nos modos Chat e Agente.
- ☐ Meus dados → Minhas planilhas: subir uma planilha, ver as tabelas, perguntar e excluir.
- ☐ Meus dados → SharePoint: aparece o OneDrive, a busca acha um arquivo e "Analisar com o Genie One" funciona.
- ☐ Genie Pitch com o **modo teste** (Calendário → Modo teste + "Preencher para abrir o pitch hoje" → Salvar): gravar um pitch, ver a transcrição, a nota e o resumo em Embaixadores → Pitch. Depois "Voltar às datas da instalação". O primeiro pitch depois de um tempo parado demora mais: o endpoint Whisper sobe sob demanda.
- ☐ Embaixadores → Uso do Genie mostra o uso do mês (pode levar algumas horas para as tabelas de sistema atualizarem).

## Trocar datas, desinstalar, atualizar

- **Datas:** Embaixadores → Calendário (vale em até 1 minuto, sem republicar). Os textos do regulamento e do FAQ mostram as datas oficiais.
- **Atualizar a versão:** baixe o zip novo, copie o seu `install/vc.env` para dentro e rode `./deploy.sh install/vc.env`. O banco (Lakebase) é mantido.
- **Desinstalar:** `./uninstall.sh install/vc.env`.
