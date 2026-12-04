# 03 · Usuários e permissões

[README](../README.md) · [Visão geral](01-visao-geral.md) · [Arquitetura](02-arquitetura.md) · **Usuários** · [Dados](04-dados.md) · [Modelos](05-modelos-e-ia.md) · [Telas](06-app-telas.md) · [Código](07-codigo.md) · [Instalação](08-instalacao.md) · [Nova conta](09-nova-conta.md) · [Desenvolvimento](10-desenvolvimento.md) · [Operação](11-operacao.md)

## Papéis

| Papel | Quem é | Como é definido |
|---|---|---|
| Participante | Qualquer pessoa da empresa com acesso ao app | Grupo `PARTICIPANTES_GROUP`: `users` (todos do workspace, o padrão) ou um grupo específico |
| Embaixador fixo | Quem conduz o programa | E-mails em `EMBAIXADORES` no `.env`; não pode ser removido pelo app |
| Embaixador do app | Embaixador incluído depois | Aba Equipe da área dos embaixadores (tabela `embaixador`) |
| Admin do workspace | Instala e atualiza | Roda o `install.sh` com o login dele |
| Admin do metastore | Dá leitura das tabelas de sistema | Necessário só para a aba Uso do Genie |
| Service principal do app | Identidade técnica do app | Criado pela plataforma ao criar o app |

A identidade de quem usa vem dos cabeçalhos `x-forwarded-email` e `x-forwarded-user` que a plataforma de Apps injeta. Em produção, chamada sem esse cabeçalho recebe 401.

## Matriz de acesso

| Recurso | Participante | Embaixador | Service principal |
|---|---|---|---|
| Páginas do app (Início, Missões, Pitch, Ranking, Comunidade, Aprenda, Sobre, FAQ) | Sim | Sim | |
| Área dos embaixadores e rotas `/api/admin/*` | 403 | Sim | |
| Data simulada `?hoje=` | Ignorada | Sim (só visual; vale ponto só com `SIMULACAO_PONTUA=1`) | |
| Genie do programa | CAN RUN (pelo grupo) | CAN RUN | |
| SQL warehouse | CAN USE (pelo grupo) | CAN USE | CAN USE (recurso do app) e CAN MONITOR (custo de cada pergunta) |
| Schema sintético no UC | USE + SELECT (pelo grupo) | USE + SELECT | SELECT, MODIFY em `calendario_missoes` |
| Lakebase | | | CAN_CONNECT_AND_CREATE (recurso do app) |
| `system.billing.usage`, `system.billing.list_prices`, `system.access.audit`, `system.query.history` | | | SELECT (grant do admin do metastore) |
| Endpoints de modelo | | | CAN_QUERY (recursos do app) |

## O que o install.sh concede

| Para | Permissão |
|---|---|
| Grupo de participantes | `CAN_USE` no app, `CAN_RUN` no Genie do programa, `CAN_USE` no warehouse, `USE CATALOG`, `USE SCHEMA` e `SELECT` no schema sintético |
| Cada embaixador fixo | `CAN_USE` no app, `CAN_RUN` no Genie, `CAN_USE` no warehouse |
| Service principal do app | `CAN_MONITOR` no warehouse, para ler na API de histórico as consultas que o Genie roda com a identidade de cada pessoa (custo de cada pergunta); `USE CATALOG`, `USE SCHEMA`, `SELECT` e `MODIFY` na tabela `calendario_missoes`; tenta também `SELECT` em `system.billing.usage`, `system.billing.list_prices`, `system.access.audit` e `system.query.history` (se falhar, imprime os GRANTs para o admin do metastore) |

### Liberar para todos do workspace

Com `PARTICIPANTES_GROUP=users`, ninguém recebe permissão individual, e quem entrar depois no workspace já tem acesso:

| Onde | Grupo usado | Por quê |
|---|---|---|
| App, Genie e warehouse (ACLs do workspace) | `users` | Grupo nativo com todos os usuários do workspace |
| Catálogo e schema (Unity Catalog) | `account users` | O UC não aceita o grupo local `users`; o `install.sh` troca sozinho |

O Genie roda com a identidade de quem pergunta (escopo `genie`), por isso o warehouse precisa estar liberado para o grupo. Use um warehouse serverless pequeno e só do programa, com desligamento automático. Como `account users` vale para a conta inteira, vincule o catálogo só ao workspace do cliente se ele for compartilhado.

Pré-requisito do workspace: **autorização de usuário nos apps** habilitada (Settings, Development, Apps), com o escopo `genie` permitido.

## Privacidade

| Tema | Como funciona |
|---|---|
| Aceite | No cadastro a pessoa aceita aparecer no placar e na comunidade |
| O que fica guardado | Nome, área, eventos (perguntas feitas no app, missões, quizzes), pitches (texto transcrito, descrições de tela e avaliação), publicações e reações |
| O que não fica | Áudio e imagens do Genie Pitch |
| Uso do Genie na empresa | Os embaixadores veem nome, área, dias de uso e número de perguntas no mês; o conteúdo das perguntas feitas fora do app não aparece |
| Sair do programa | Menu do nome, "Sair do programa e apagar meus dados": apaga tudo o que identifica a pessoa no app |
| Retenção | Regulamento: os dados do app são apagados até 90 dias depois do fim do programa (`uninstall.sh`) |
| CSV | Células que começam com `= + - @` recebem `'` para não virarem fórmula |
