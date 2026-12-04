# 13 · Guia do SA: replicar o Desafio Genie numa conta

[README](../README.md) · [Instalação](08-instalacao.md) · [Guia do embaixador](12-guia-do-embaixador.md) · [Modelos](05-modelos-e-ia.md) · [Usuários e permissões](03-usuarios-e-permissoes.md) · **Guia do SA**

Este guia é para quem vai levar o programa a uma conta nova usando o pacote (`desafio-genie-<versão>.zip`). Não é preciso clonar o repositório nem escrever código: o SA instala com o admin do cliente, e os embaixadores configuram o resto no próprio app.

## Sumário

1. [O que você está levando](#1-o-que-você-está-levando)
2. [Regras internas](#2-regras-internas)
3. [Pegar o pacote](#3-pegar-o-pacote)
4. [Duas semanas antes: qualificar a conta](#4-duas-semanas-antes-qualificar-a-conta)
5. [Uma semana antes: checklist com o cliente](#5-uma-semana-antes-checklist-com-o-cliente)
6. [Dia da instalação (60 minutos)](#6-dia-da-instalação-60-minutos)
7. [Configuração com os embaixadores (15 minutos)](#7-configuração-com-os-embaixadores-15-minutos)
8. [Conferência antes de divulgar](#8-conferência-antes-de-divulgar)
9. [Durante o programa](#9-durante-o-programa)
10. [Atualizar e desinstalar](#10-atualizar-e-desinstalar)
11. [Materiais do programa](#11-materiais-do-programa)
12. [Demo antes de vender](#12-demo-antes-de-vender)
13. [Problemas comuns](#13-problemas-comuns)

## 1. O que você está levando

| Peça | O que é |
|---|---|
| **Programa Embaixador Genie** | Programa de adoção de 8 semanas (dezembro e janeiro), conduzido por embaixadores da empresa. O mínimo é 200 usuários ativos do Genie em dezembro e 200 em janeiro, e a meta é 300 ou mais |
| **App Desafio Genie** | Databricks App que roda no workspace do cliente. Tem missões semanais com quiz, placar por pessoa e por área, comunidade, vídeos, o Genie Pitch (pitch avaliado por banca de IA) e a área dos embaixadores |
| **Dados do app** | Sintéticos: o próprio programa e uma operação fictícia do setor. O uso real acontece no Genie One de cada área, fora do app |
| **Área dos embaixadores** | Abas Hoje, Uso do Genie (ativos reais do mês, lidos das tabelas de sistema), Perfis e custo, Calendário, Moderação, Pitch, Equipe e Personalização |

Para os detalhes de cada tela, veja [06-app-telas.md](06-app-telas.md). A arquitetura está em [02-arquitetura.md](02-arquitetura.md).

## 2. Regras internas

- **FEVM:** não leva dado de cliente nem usuário externo. Demo no FEVM é só com dados sintéticos; o programa de verdade roda no workspace do cliente.
- **Material do cliente:** não fala do SPIF nem de comissão. O mínimo de 200 aparece como "mínimo do programa".
- **Ofertas de investimento:** fale sempre com os requisitos.
  - Créditos por usuário pedem commit ativo, patrocinador executivo e prontidão verde.
  - A implementação com parceiro (até US$ 40 mil) é sujeita a elegibilidade; o padrão é só para contas Strategic. Confira antes de prometer.
- **Gratuidade:** Genie One e Agents não têm custo de IA para usuários nomeados até 31/01/2027. O warehouse continua cobrado.
- **Tokens:** não leia nem passe tokens do cliente. Quem instala usa o próprio login no CLI.

## 3. Pegar o pacote

O zip não contém nenhum dado de cliente; o próprio script de empacotar barra o pacote se encontrar um. Há duas formas de obtê-lo:

| Forma | Como |
|---|---|
| Release no GitHub | Baixe `desafio-genie-<versão>.zip` em Releases do repositório (privado; peça acesso) |
| Gerar | No repositório: `scripts/empacotar.sh <versão>`, que gera `dist/desafio-genie-<versão>.zip` |

O que vem dentro:

```text
desafio-genie-<versão>/
├── LEIA-ME.md               resumo de uma página
├── instalar.sh              instalação guiada (perguntas e detecção dos modelos)
├── install.sh, uninstall.sh
├── INSTALL.md, docs/        instalação, permissões, modelos, operação
├── app/desafio-genie/       o app (React e Node, AppKit)
├── dados/setores/           os 6 setores de dados sintéticos
└── scripts/                 Genie, SQL, Whisper
```

## 4. Duas semanas antes: qualificar a conta

| Pergunta | Onde ver | Se não |
|---|---|---|
| Quantos usuários de negócio do Genie a conta tem hoje? | Logfood, `main.gtm_comp_projects.biz_user_activated_account_monthly` (mês até o dia 28) | Programa ainda serve, mas a meta exige mais embaixadores |
| A nuvem tem Gemini? (Azure: ativação ADI) | Workspace, endpoint `databricks-gemini-*`; ver [ADI](05-modelos-e-ia.md#contas-sem-gemini) | Planeje o Whisper (30 minutos a mais na instalação) |
| Tem Claude Sonnet e Haiku no workspace? | Serving endpoints | Sem Sonnet, o Genie Pitch fica bloqueado |
| Unity Catalog, Apps, Lakebase e serverless habilitados? | Workspace | Resolva antes, porque são pré-requisitos |
| Há patrocinador executivo e dois embaixadores? | Conversa com o cliente | Sem eles, o programa não decola |

Quem tem commit ativo pode aderir aos créditos por usuário. Leve o material executivo (seção 11) para o patrocinador.

## 5. Uma semana antes: checklist com o cliente

Mande este quadro ao admin de TI:

| # | Item | Quem |
|---|---|---|
| 1 | O workspace do app, que deve ser o mesmo do Genie One das áreas | TI de dados |
| 2 | Um admin do workspace por 60 minutos, no dia da instalação | TI de dados |
| 3 | Na máquina dele: Databricks CLI 1.20 ou mais novo, Node 22 com npm, Python 3, `rsync` e `zip` | TI |
| 4 | Um catálogo onde ele possa criar schema | Dono do catálogo |
| 5 | Um SQL warehouse serverless pequeno, com desligamento automático | TI de dados |
| 6 | O grupo de participantes no workspace (Entra ID via SCIM ou AIM) | Identidade |
| 7 | A autorização de usuário nos apps habilitada, com o escopo `genie` (Settings, Development, Apps) | Admin do workspace |
| 8 | Um admin do metastore para o GRANT das tabelas de sistema (`system.billing`, `system.access.audit`, `system.query.history`) | Admin do metastore |
| 9 | `CAN_MONITOR` no warehouse para o app (o instalador dá, se quem instala for dono ou admin do warehouse): é o que permite mostrar o custo de cada pergunta | TI de dados |
| 10 | Sem Gemini: autorização para servir o Whisper no workspace (o áudio não sai do workspace) | TI e segurança |
| 11 | O e-mail dos embaixadores | Embaixadores |

## 6. Dia da instalação (60 minutos)

O admin do cliente executa, compartilhando a tela; você conduz.

1. **Login no CLI** (5 minutos):

   ```bash
   databricks auth login --host https://<workspace> --profile <perfil-do-cliente>
   ```

2. **Whisper, só se a conta não tiver Gemini** (cerca de 30 minutos, que podem rodar antes):

   ```bash
   python3.10 -m venv /tmp/missoes-stt-venv
   /tmp/missoes-stt-venv/bin/pip install faster-whisper==1.1.1 requests soundfile "mlflow-skinny[databricks]" databricks-sdk pandas
   /tmp/missoes-stt-venv/bin/python scripts/registrar_whisper.py --profile <perfil> --catalog <catálogo> --schema <esquema>
   ```

3. **Instalação guiada** (cerca de 10 minutos):

   ```bash
   unzip desafio-genie-<versão>.zip && cd desafio-genie-<versão>
   ./instalar.sh
   ```

   | Pergunta | Resposta típica |
   |---|---|
   | Perfil do workspace | o do passo 1 |
   | Warehouse | o serverless pequeno do item 5 |
   | Catálogo e schema | `main` e `desafio_genie` |
   | Nome do app | `desafio-genie` |
   | Projeto Lakebase | `desafio-genie` |
   | Grupo de participantes | o do item 6 |
   | Primeiro embaixador | o e-mail de quem vai configurar |

   O instalador detecta os modelos e mostra o que falta. No fim, ele imprime o URL do app.

4. **GRANT das tabelas de sistema:** se o instalador disser "sem acesso às tabelas de sistema", o admin do metastore roda os comandos que ele imprimiu.

5. **Guardar a pasta:** guarde `install/` (o arquivo `.env` gerado e `install/.estado/`). Sem ela, uma atualização cria outro Genie.

## 7. Configuração com os embaixadores (15 minutos)

Com o primeiro embaixador, abra o URL. Na primeira vez, o Databricks pede autorização para o app; clique em **Authorize**. O app abre direto no wizard, que tem seis passos:
1. empresa, logo e cor;
2. setor;
3. áreas e metas;
4. embaixadores;
5. modelos e acessos (clique em "Verificar agora");
6. concluir.

Tela por tela, com prints: [12-guia-do-embaixador.md](12-guia-do-embaixador.md#2-configurar-o-programa-wizard).

Dicas:
- **Setor:** escolha o mais parecido com o negócio. Uma empresa de serviços de TI de um grupo industrial, por exemplo, usa o setor do grupo.
- **Áreas:** as mesmas do organograma que as pessoas reconhecem, com metas que somem a meta do programa.
- **Personalização:** o logo vai em PNG ou SVG com fundo transparente, até 300 KB.

## 8. Conferência antes de divulgar

Com um embaixador:
- [ ] O app abre com o logo e o nome da empresa, e o tour aparece na primeira visita.
- [ ] A primeira pergunta ao Genie do programa recebe resposta e completa o registro (+50 pontos).
- [ ] O Genie responde a pergunta do quiz da M2 do setor com o gabarito, e o quiz aceita a resposta.
- [ ] As abas Uso do Genie e Perfis e custo mostram números (senão, falta o GRANT das tabelas de sistema).
- [ ] No globo do topo, English e Español trocam a tela, as missões e o quiz, e uma pergunta em inglês recebe resposta em inglês.
- [ ] Depois de uma pergunta sobre os dados, o chat mostra "Esta pergunta" com tempo e custo, e a pergunta aparece em Minhas perguntas (senão, falta `CAN_MONITOR` no warehouse).
- [ ] O Calendário tem as datas certas, e "Missões no meu calendário" baixa as 7 missões.
- [ ] No Genie Pitch, um treino abre o microfone e a tela, e a banca fala (no computador).

Com um participante comum:
- [ ] O app abre, a pergunta funciona e a área dos embaixadores não aparece.

## 9. Durante o programa

| Quando | O que o SA faz |
|---|---|
| Toda sexta, 15 minutos | Check-in com os embaixadores: ativos do mês na aba Uso do Genie, áreas abaixo da meta e uma ação |
| Abertura de cada missão | Confere se o aviso saiu e ajuda a tirar dúvidas |
| 19 a 28/01 | Acompanha o Genie Pitch; as 10 maiores notas recebem o kit |
| Fevereiro | Leva ao patrocinador os resultados e a aba Perfis e custo, e abre a conversa de 2027 e dos investimentos |

O número oficial da conta para o mínimo de 200 é o do Logfood. A aba Uso do Genie usa a mesma regra (dia 1 ao 28) e serve para a operação do dia a dia.

## 10. Atualizar e desinstalar

| Ação | Comando | Efeito |
|---|---|---|
| Nova versão do pacote | Descompacte o zip novo, copie a pasta `install/` da versão anterior e rode `SO_APP=1 ./install.sh install/<app>.env --yes` | Republica o app. Dados, Genie e progresso das pessoas ficam |
| Mudar de setor | Concluir o wizard de novo (abra `/configuracao`) | As tabelas do setor são recriadas; o progresso fica |
| Desinstalar | `./uninstall.sh install/<app>.env` | Apaga app, Genie, alerta, schema e Lakebase (que fica 7 dias na lixeira) |

## 11. Materiais do programa

Os materiais por conta ficam fora deste repositório, em `Reutilizaveis/Programa-Embaixador-Genie/`. São gerados a partir de um `conta.json` por `montar_conta.py`:

| Material | Para quem |
|---|---|
| Apresentação do programa (HTML, cerca de 40 slides) | Embaixadores e áreas |
| Material executivo (`modelo-executivo`, 9 slides) | Patrocinador executivo: ponto de partida, programa, gratuidade, perfis, custo por perfil e investimento |
| Roteiro de instalação (MD e PDF de uma página) | Admin de TI |
| Diplomas (participação e Top 10) e kit de reconhecimento (badges, banner) | Participantes e embaixadores |

Os números de partida (usuários de set, out e nov) vêm do Logfood e vão no `conta.json`.

## 12. Demo antes de vender

No FEVM do Process Discovery há demos por conta (`desafio-genie-<conta>`), com pessoas fictícias na aba Uso do Genie (`GENIE_USO_DEMO=1`) e data simulada para mostrar qualquer semana do programa. A demo usa a mesma base de código do pacote. Para criar uma demo de uma conta nova, veja [09-nova-conta.md](09-nova-conta.md).

## 13. Problemas comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| O instalador para: "endpoint de transcrição não existe" | `MODEL_STT=missoes-stt` sem o Whisper criado | Rode o `registrar_whisper.py` (seção 6) |
| O wizard para em "Criando as tabelas do setor" | O app não tem `ALL PRIVILEGES` no schema | Rode o instalador de novo, ou faça o GRANT ao service principal do app |
| O wizard para em "Atualizando o Genie do programa" | O app não tem `CAN_MANAGE` no Genie | Dê `CAN_MANAGE` ao service principal no Genie do programa e conclua de novo |
| As abas Uso e Perfis pedem permissão | Falta o GRANT das tabelas de sistema | O admin do metastore roda os comandos do instalador |
| Participante não consegue perguntar | O grupo não tem acesso ao Genie, ao warehouse ou ao schema | Confira o grupo e rode o instalador de novo |
| Genie Pitch bloqueado | Sem modelo de transcrição | Ativação ADI do Gemini ou Whisper |
| Em inglês ou espanhol, o Genie responde em português | O Genie do programa ainda tem a instrução antiga | Conclua o wizard de novo (`/configuracao`): ele atualiza as instruções do Genie |
| Algum texto do programa continua em português em inglês ou espanhol | O texto não está no catálogo `dados/traducoes/` (por exemplo, numa instalação por arquivo de empresa com textos próprios) | Acrescente a tradução no catálogo e gere o pacote de novo |
| O chat mostra "custo indisponível agora" | O app não vê as consultas no histórico do warehouse | Dê `CAN_MONITOR` no warehouse ao service principal do app |
| "O banco do app não está pronto" | Lakebase iniciando ou sem acesso | Aguarde 1 minuto. Se continuar, veja os logs: `databricks apps logs <app> --profile <perfil>` |

Mais casos em [11-operacao.md](11-operacao.md#problemas-comuns).
