# 08 · Instalação

[README](../README.md) · [Visão geral](01-visao-geral.md) · [Arquitetura](02-arquitetura.md) · [Usuários](03-usuarios-e-permissoes.md) · [Dados](04-dados.md) · [Modelos](05-modelos-e-ia.md) · [Telas](06-app-telas.md) · [Código](07-codigo.md) · **Instalação** · [Nova conta](09-nova-conta.md) · [Desenvolvimento](10-desenvolvimento.md) · [Operação](11-operacao.md)

> Versão curta para o admin do cliente: [INSTALL.md](../INSTALL.md). Roteiro de uma página por conta: `Clientes/<Conta>/Programa-Embaixador-Genie/app/roteiro-instalacao-missoes-genie.pdf` (fora do repo).

> Passo a passo do wizard com prints: [12-guia-do-embaixador.md](12-guia-do-embaixador.md#2-configurar-o-programa-wizard). Roteiro completo para o SA que vai replicar numa conta: [13-guia-do-sa.md](13-guia-do-sa.md).

## Dois caminhos

| Caminho | Para quem | Como |
|---|---|---|
| **Pelo workspace** (notebook `Instalar`) | Instalação no cliente, sem nada na máquina | `scripts/empacotar.sh --conta <conta>` (ou sem `--conta`, com wizard). O cliente usa um Git folder (Deploy do bundle e job `instalar`) ou importa o zip e roda o notebook. A lógica comum fica em `scripts/instalador_comum.py` |
| **Pacote e wizard** (`SETUP_MODO=wizard`) | Instalação pela máquina de quem instala | `scripts/empacotar.sh`, depois `./instalar.sh` no ambiente de quem instala e o wizard no primeiro acesso |
| **Arquivo de empresa** (`EMPRESA_JSON`) | Demos no FEVM e instalações antigas | `./install.sh install/<conta>.env`, com `dados/<conta>.json` |

### O que muda no modo template

- **Passo 1 do install.sh:** cria só o schema e a tabela `instalacao`.
- **Passo 2:** cria um Genie mínimo (`GENIE_MINIMO=1`).
- **Passo 5:**
  - dá ao service principal do app `ALL PRIVILEGES` no schema e `CAN_MANAGE` no Genie;
  - passa `SETUP_MODO` e `PARTICIPANTES_GROUP` ao app.
- **No fim do wizard,** `server/setup.ts`:
  - roda o `tabelas.sql` do pacote do setor (`config/setores/<setor>/`) com os valores da empresa, como service principal, que fica dono das tabelas;
  - recria `areas_programa` com as áreas escolhidas;
  - atualiza o Genie com `PATCH /api/2.0/genie/spaces/{id}`.

  O `PATCH` é feito com `fetch`: o cliente da API do SDK só envia corpo em POST e PUT.
- **Gravação:** a empresa fica na tabela `config` do Lakebase (`setup_empresa`, `setup_concluido`) e volta a cada reinício.
- **Para mudar de setor,** basta concluir o wizard de novo. As tabelas são recriadas; o progresso das pessoas, que fica no Lakebase, não muda.

## Pré-requisitos

| Onde | O quê |
|---|---|
| Workspace | Premium, Unity Catalog, Databricks Apps, Lakebase e serverless |
| Workspace | Autorização de usuário nos apps habilitada, com o escopo `genie` (Settings, Development, Apps) |
| Workspace | Um SQL warehouse serverless pequeno, com desligamento automático |
| Identidade | Grupo com os participantes (de preferência do Entra ID, via AIM ou SCIM) e os embaixadores existentes no workspace |
| Unity Catalog | Um catálogo onde quem instala pode criar schema |
| Modelos | Endpoints de serving (ver [05-modelos-e-ia.md](05-modelos-e-ia.md)); no Azure o Gemini exige ativação ADI |
| Tabelas de sistema | `system.billing.usage`, `system.billing.list_prices`, `system.access.audit` e `system.query.history` habilitadas; grant de leitura para o app pelo admin do metastore |
| Teams (opcional) | Destino de notificação do tipo Microsoft Teams apontando para o webhook do canal |
| Máquina de quem instala | Databricks CLI 1.20 ou mais novo, Node 22+ com npm, Python 3, `rsync` |

## O arquivo de instalação (`install/<conta>.env`)

| Variável | Obrigatória | Exemplo | Para quê |
|---|---|---|---|
| `PROFILE` | sim | `cliente-prd` | Perfil do Databricks CLI de quem instala |
| `EMPRESA_JSON` | sim | `dados/<conta>.json` | Arquivo da empresa (ver [09-nova-conta.md](09-nova-conta.md)) |
| `APP_NAME` | sim | `desafio-genie` | Nome do app (até 30 caracteres, minúsculas, números e hífen) |
| `CATALOG`, `SCHEMA` | sim | `main`, `embaixador_genie` | Onde ficam as tabelas sintéticas |
| `WAREHOUSE_ID` | sim | `89e8e8bf...` | Warehouse do Genie do programa, do alerta e das consultas do app |
| `LAKEBASE_PROJECT` | sim | `missoes-genie` | Projeto Lakebase (criado se faltar) |
| `LAKEBASE_DATABASE` | não | | Só se o branch `production` tiver mais de um banco |
| `PG_SCHEMA` | não | `missoes` | Schema do app no Lakebase (um por instalação) |
| `PARTICIPANTES_GROUP` | recomendado | `users` | Grupo que recebe acesso ao app, ao Genie, ao warehouse e ao schema. `users` libera a todos do workspace (no UC vira `account users`) |
| `EMBAIXADORES` | sim | `a@empresa.com,b@empresa.com` | Embaixadores fixos |
| `DESTINO_ALERTA` | não | `dest:<id>` | Lembrete das 9h no dia de abertura de cada missão |
| `MODEL_DEFAULT`, `MODEL_FAST`, `MODEL_STT`, `MODEL_TTS` | não | ver doc 05 | Modelos do Genie Pitch |
| `GENIE_USO_WORKSPACES` | não | vazio | Vazio = toda a conta; ids separados por vírgula limitam a aba Uso do Genie |
| `SIMULACAO_PONTUA` | **nunca no cliente** | `1` só em teste | Data simulada vale pontos |
| `GENIE_USO_DEMO` | **nunca no cliente** | `1` só no FEVM | Pessoas fictícias na aba Uso do Genie |

## O que o install.sh faz

```mermaid
flowchart TD
  A[Lê o .env e confirma o destino] --> B[gerar_dados.py<br/>tabelas.sql, missoes.json, vocabulario.json]
  B --> C[1. Cria o schema e as tabelas sintéticas no UC]
  C --> D[2. Cria ou atualiza o Genie do programa]
  D --> E[3. Lakebase: projeto, branch production, banco]
  E --> F[4. Compila o cliente, monta o staging,<br/>gera databricks.yml e app.yaml, bundle deploy e run]
  F --> G[5. Permissões: grupo, embaixadores,<br/>calendário e tabelas de sistema para o app]
  G --> H[6. Alerta do Teams, se configurado]
  H --> I[Imprime a URL e grava install/.estado/conta.json]
```

| Passo | Detalhe |
|---|---|
| 1 | `CREATE SCHEMA IF NOT EXISTS` e `CREATE OR REPLACE` das tabelas sintéticas |
| 2 | `criar_genie.py` com a descrição da operação fictícia e o vocabulário; guarda o `space_id` no estado |
| 3 | Para se o projeto estiver na lixeira (apagado há menos de 7 dias), se faltar o branch `production` ou se houver mais de um banco sem `LAKEBASE_DATABASE` |
| 4 | `npm ci`, `typecheck`, `build`; staging sem `node_modules`; recursos de modelo vazios são removidos; `npm install --package-lock-only`; `databricks bundle deploy` e `bundle run app` |
| 5 | Grants e ACLs (ver [03-usuarios-e-permissoes.md](03-usuarios-e-permissoes.md)); avisos claros quando algo falha |
| 6 | Cria o alerta uma vez só (`alert_id` no estado) |

Tempos medidos: cerca de 8 minutos na primeira vez e 3 minutos nas atualizações.

### Variações

| Comando | Quando usar |
|---|---|
| `./install.sh install/<conta>.env` | Instalação ou atualização completa (pede confirmação) |
| `./install.sh install/<conta>.env --yes` | Sem confirmação |
| `SO_APP=1 ./install.sh install/<conta>.env --yes` | Republica só o app (mantém dados e Genie; regenera `missoes.json`) |
| `./deploy.sh` | Atalho do item anterior para a demo da Planos |
| `./uninstall.sh install/<conta>.env` | Remove tudo (pede o nome do app); o Lakebase fica 7 dias na lixeira |

O estado de cada instalação (`space_id`, `alert_id`, `app_url`) fica em `install/.estado/<conta>.json` (fora do git). Guarde essa pasta: sem ela, uma reinstalação cria um Genie novo.

## Conferência depois de instalar

Com um embaixador:

- [ ] O app abre com o logo e o nome da empresa; o tour aparece na primeira visita.
- [ ] A primeira pergunta ao Genie do programa recebe resposta e completa o registro.
- [ ] A área dos embaixadores aparece; Personalização com logo e cor.
- [ ] Uso do Genie mostra números (senão, falta o grant das tabelas de sistema).
- [ ] Calendário com as datas certas.
- [ ] Genie Pitch: um treino abre o microfone e a tela, e a banca fala (no computador).
- [ ] "Missões no meu calendário" baixa as 7 missões com o link do app.

Com um participante comum: o app abre, a pergunta funciona e a área dos embaixadores não aparece.

## Demo no FEVM e cliente

| | Demo FEVM (`<conta>-fevm.env`) | Cliente (`<conta>-cliente.env`) |
|---|---|---|
| Workspace | Workspace de demonstração | Workspace do cliente |
| Dados | Só sintéticos; nunca dados de cliente | Sintéticos no app; uso real do Genie na aba Uso do Genie |
| `SIMULACAO_PONTUA` | `1` | vazio |
| `GENIE_USO_DEMO` | `1` | vazio |
| `GENIE_USO_WORKSPACES` | id do workspace de demonstração | vazio |
| Lakebase | um projeto de demonstração, um schema por conta | Projeto do cliente |
| Embaixadores | O SA da Databricks | Os embaixadores da empresa |
