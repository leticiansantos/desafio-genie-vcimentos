# Desafio Genie Votorantim Cimentos · kit de instalação

App Databricks do **Desafio Genie** da Votorantim Cimentos (VC): a jornada "Seus dados", em que cada pessoa encontra os próprios dados no Genie One, pergunta ao agente "VC em números", sobe uma planilha ou usa um arquivo do SharePoint e, no fim, grava um **Genie Pitch** avaliado por uma banca de IA.

A instalação acontece **dentro do workspace Databricks**, sem nada na máquina de quem instala. O passo a passo completo, para a sessão com a VC, está em [docs/passo-a-passo-instalacao.pdf](docs/passo-a-passo-instalacao.pdf).

## Instalar

| Como o kit chega | O que fazer |
|---|---|
| **Git folder** (recomendado) | Workspace → Create → Git folder com a URL deste repositório. Abra `databricks.yml`, preencha `warehouse_id` (e `catalog`, se não for `vc_workshops`), clique em **Deploy** e rode o job **Desafio Genie VC · instalar** em *Bundle resources*. |
| **Zip** (quando a rede bloqueia o GitHub) | Workspace → sua pasta → ⋮ → **Import** → o `.zip`. Abra o notebook **Instalar**, conecte em **Serverless**, preencha `WAREHOUSE_ID` e clique em **Run all**. |

Os valores padrão estão em [install/vc-cliente.env](install/vc-cliente.env): catálogo `vc_workshops`, schema `desafio_genie`, app `desafio-genie-vcimentos` como **micro app** no App Space `desafio-genie`, grupo `users` (vira `account users` nos GRANTs do Unity Catalog) e os embaixadores Thiago Strobilius de Morais e Ari de Paula. Para instalar como app normal (compute próprio), use `-` no campo `APP_SPACE`.

## O que a instalação faz

1. Cria o schema do programa e as 6 tabelas públicas do "VC em números" (`vc_workshops.vc_geral`, dados do RI da VC).
2. Cria o agente "VC em números" (Genie) e o usa como Genie do programa.
3. Dá aos participantes o acesso ao "VC em números" e aos schemas de planilhas privadas.
4. Cria a transcrição do Genie Pitch: Whisper em CPU (notebook **Whisper**), endpoint `vc-stt`, que fica pronto em segundo plano.
5. Cria o banco do app (Lakebase), publica o app e dá as permissões (app, warehouse, tabelas de sistema por views filtradas).
6. Cria o alerta diário de prazos no Teams, se houver destino.

No fim, o notebook mostra o link do app e a lista do que pede outros admins (dados de cada área, Unity Gateway, Microsoft 365, tabelas de sistema), com o comando exato.

Pode rodar de novo quando quiser: atualiza o que existe e não apaga os dados das pessoas.

## Conteúdo

| Pasta ou arquivo | O quê |
|---|---|
| `Instalar.py`, `Whisper.py`, `databricks.yml` | Instalação pelo workspace (notebooks e bundle) |
| `app/desafio-genie` | O app (Express em TypeScript, React já compilado) |
| `vc/` | Configuração da VC: áreas, casos dos workshops, marca, agente e dados do "VC em números" |
| `dados/`, `scripts/`, `lembretes/` | Textos do programa, módulo do instalador e utilitários |
| `docs/` | Documentação da VC: instalação, dados e acessos, conectores, componentes, operação, comunicação e privacidade |
| `install.sh`, `install/vc.env.exemplo` | Instalação local pela Databricks CLI (alternativa para a equipe Databricks) |

## Semana do Genie Pitch

Rode o notebook **Whisper** com `SEMPRE_LIGADO` = `sim` e `WORKLOAD` = `Medium` antes de abrir a janela, e de novo com `não` e `Small` quando ela fechar.
