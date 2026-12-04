# 12 · Guia do embaixador

[README](../README.md) · [Visão geral](01-visao-geral.md) · [Telas](06-app-telas.md) · [Instalação](08-instalacao.md) · [Operação](11-operacao.md) · **Guia do embaixador**

O passo a passo de quem conduz o programa na empresa, da configuração ao encerramento. Os prints são de instalações de demonstração, com pessoas e dados fictícios.

## Sumário

1. [Antes de começar](#1-antes-de-começar)
2. [Configurar o programa (wizard)](#2-configurar-o-programa-wizard)
3. [O que o participante vê](#3-o-que-o-participante-vê)
4. [Primeiro dia: divulgar](#4-primeiro-dia-divulgar)
5. [A rotina, começando pela aba Hoje](#5-a-rotina-começando-pela-aba-hoje)
6. [Dia de abertura de missão](#6-dia-de-abertura-de-missão)
7. [Lembrar, convidar e trazer de volta](#7-lembrar-convidar-e-trazer-de-volta)
8. [Comunidade e moderação](#8-comunidade-e-moderação)
9. [Genie Pitch](#9-genie-pitch-19-a-2801)
10. [Perfis e custo](#10-perfis-e-custo)
11. [Perguntar bem e o custo de cada pergunta](#11-perguntar-bem-e-o-custo-de-cada-pergunta)
12. [Encerramento](#12-encerramento)

## 1. Antes de começar

| Item | Quem providencia |
|---|---|
| O app instalado (`./instalar.sh`) e o seu e-mail como primeiro embaixador | TI de dados, com o SA da Databricks |
| Um grupo de participantes no workspace (de preferência vindo do Entra ID) | TI ou identidade |
| O Genie One de cada área, com dados reais e compartilhado com a área | Donos dos dados de cada área |
| O canal do programa no Teams | Embaixadores |
| A mensagem de abertura do patrocinador | Patrocinador executivo |

Na primeira vez que você abre o app, o Databricks pede autorização para o app usar o Genie com a sua identidade. Clique em **Authorize**. Isso acontece uma vez por pessoa.

## 2. Configurar o programa (wizard)

Só existe nas instalações pelo pacote. Enquanto o wizard não termina, o app de todo mundo mostra "O Desafio Genie está sendo preparado".

### Passo 1. Empresa

Nome completo e nome curto (é o que aparece no app). Logo, cor de destaque, recado da tela inicial e canal do Teams, com a pré-visualização ao lado.


### Passo 2. Setor

O setor define a **operação fictícia** usada para treinar perguntas e os quizzes:
- aços planos;
- aços longos;
- cimento;
- mineração e metalurgia;
- alumínio;
- concessões rodoviárias.

As respostas dos quizzes saem dos próprios dados do setor.


### Passo 3. Áreas

As áreas aparecem no cadastro e no placar por área. A meta é o número de pessoas esperado de cada uma. A opção "Outra" entra sozinha.


### Passo 4. Embaixadores

Inclua as outras pessoas que conduzem o programa. Cada uma precisa estar no grupo de participantes, ou ter acesso ao app, ao Genie e ao warehouse.


### Passo 5. Modelos e acessos

Mostra se os modelos do Genie Pitch estão disponíveis e verifica os acessos do app. O que faltar fica explicado para cada admin.

| Item | Sem ele |
|---|---|
| Transcrição (Gemini ou Whisper) | O Genie Pitch fica bloqueado. No Azure, peça a ativação ADI ou o Whisper |
| Tabelas de sistema | As abas Uso do Genie e Perfis e custo ficam vazias |
| Grupo no app, no Genie e no warehouse | As pessoas não conseguem entrar ou perguntar |


### Passo 6. Concluir

O app cria as tabelas do setor, atualiza o Genie do programa e libera o cadastro para todos. Leva de 1 a 3 minutos; pode deixar a página aberta.




Depois, tudo continua editável nas abas dos embaixadores: Personalização, Calendário e Equipe. Para trocar de setor, conclua o wizard de novo. As tabelas são recriadas e o progresso das pessoas fica.

## 3. O que o participante vê

### Antes da configuração


### Na primeira visita: boas-vindas em 4 telas

Abre sozinho e explica, em quatro telas:
1. o programa;
2. as 7 missões;
3. como se ganha pontos;
4. o cadastro.

Pode ser revisto pelo menu do nome, em "Como funciona o programa".




### Cadastro e primeira pergunta

Dois passos: nome, área e o aceite de aparecer no placar, e depois a **primeira pergunta ao Genie do programa**. O registro só fica completo com a resposta do Genie e vale 50 pontos.



### Tour na tela

Logo depois do registro, um tour destaca cada parte da tela inicial:
- o próximo passo;
- a missão da vez;
- o chat;
- os pontos;
- o menu;
- a ajuda;
- o menu do nome.

A cada missão nova, um tour curto mostra os passos dela.



### Em inglês ou espanhol

Quem mora fora ou prefere outro idioma troca no globo do topo (PT, EN, ES). As telas, as missões, os quizzes, o FAQ, o regulamento e o Genie Pitch mudam de idioma, e o Genie do programa responde no idioma da pergunta. A área dos embaixadores continua em português. No regulamento traduzido aparece o aviso de que vale o texto em português.

### Toda vez que volta

O painel **Seu próximo passo**, no topo da tela inicial, diz o que fazer agora e o que mudou desde a última visita.


## 4. Primeiro dia: divulgar

1. **Recado na tela inicial:** coloque-o em Personalização, por exemplo "Bem-vindos! Esta semana vale a M1".
2. **Convite:** copie-o na aba **Hoje**. O link leva ao tour do programa (`/?tour=1`).
3. **Envio:** mande o convite no canal do Teams e por e-mail, junto com a mensagem do patrocinador.
4. **Calendário:** peça a cada pessoa para adicionar as missões ao calendário (menu do nome, "Missões no meu calendário"). O lembrete chega às 9h do dia em que cada uma abre.

## 5. A rotina, começando pela aba Hoje

A aba **Hoje** abre por padrão e lista o que fazer no dia, cada item com o botão que resolve. Ela vale como sua lista de tarefas.


| Quando | O quê | Onde |
|---|---|---|
| Todo dia, 5 min | Resolver os itens da aba Hoje | Hoje |
| Todo dia | Aprovar ou recusar publicações | Moderação |
| Dia de abertura | Avisar no Teams (texto pronto) e, no modo manual, "Abrir agora" | Hoje, Calendário |
| Depois da abertura | Lembrar quem ainda não fez a missão | Hoje, Lembretes |
| Toda sexta, 15 min | Placar da semana, áreas abaixo da meta, uma ação concreta | Uso do Genie, Participantes |
| Semanal | Convidar quem usa o Genie e não está no programa | Uso do Genie, filtro "convidar" |
| Início de janeiro | Trazer de volta quem usou em dezembro | Uso do Genie, filtro "trazer de volta" |

O mínimo do programa é **200 usuários ativos do Genie em dezembro e 200 em janeiro**, e a meta é 300 ou mais. Conta quem pergunta ao Genie ou usa o Genie One no mês, até o dia 28. O número oficial é o da aba **Uso do Genie**, que lê o uso real do workspace, e não só o cadastro no app.

## 6. Dia de abertura de missão

- **Automático (padrão):** a missão abre sozinha no dia. Mande o aviso no Teams com o texto pronto da aba Hoje.
- **Manual:** a missão fica "aguardando abertura" até alguém clicar em **Abrir agora** no Calendário. Serve para abrir junto com um comunicado.
- **Mudar as datas:** no Calendário. O Genie do programa e o lembrete passam a usar as datas novas.


Se você quiser ver o app como ele vai ficar num dia futuro, use a **data simulada** no chip do topo e clique em **Ver**. Ela só muda o que você vê.

## 7. Lembrar, convidar e trazer de volta

| Filtro na aba Uso do Genie | Para quem | Ação |
|---|---|---|
| Usa o Genie e não está no programa | Já conta para a meta | Convide para o app, que puxa a área |
| No programa e sem uso no mês | Entrou e parou | Lembre com a missão da semana |
| Usou no mês anterior e ainda não neste | Uso de dezembro não vale para janeiro | Traga de volta em janeiro |

Cada filtro baixa um CSV, que você pode usar para um e-mail ou uma mensagem. A aba **Lembretes** baixa, por missão, a lista de quem ainda não a concluiu.



## 8. Comunidade e moderação

As publicações só aparecem depois de aprovadas. Toda semana, escolha um **destaque**, que vale pontos e um badge. Recuse com motivo o que tiver dado confidencial.


## 9. Genie Pitch (19 a 28/01)

O pitch é feito no próprio app, no computador, com a tela do Genie One compartilhada. Uma banca de IA dá nota de 0 a 100, vale a maior nota e as 10 maiores são premiadas.

O que o embaixador faz:
- acompanha o ranking;
- lê as transcrições e as avaliações;
- anula um pitch, com motivo, se for preciso, por exemplo quando a pessoa não mostrou o Genie;
- lembra que o celular não serve para o pitch.


## 10. Perfis e custo

Mostra quem usa por intensidade (ocasional, regular, intenso) e por área, com o **custo de warehouse medido** de cada perfil. Use em fevereiro para planejar 2027 e para conversar sobre os investimentos da Databricks:
- **créditos por usuário novo**, com commit ativo, patrocinador executivo e prontidão verde;
- **implementação com parceiro**, sujeita a elegibilidade.


## 11. Perguntar bem e o custo de cada pergunta

O app ensina cada pessoa a fazer perguntas que geram valor e mostra quanto cada uma custou, logo depois da resposta.

| Onde | O que a pessoa vê |
|---|---|
| Chat do Início, enquanto digita | A nota em 4 pontos e o que falta: período, métrica, recorte ou foco |
| Chat, botão Boas práticas | Os 6 hábitos de uma boa pergunta e exemplos do setor |
| Chat, abaixo da resposta | Tempo no warehouse, custo estimado, nota e "Ver versão melhor" |
| Menu do nome, Minhas perguntas | O histórico do mês, só dela, com nota e custo |
| Aprenda | Pares de perguntas, antes e depois, do setor |
| Ranking, Minhas conquistas | O badge Pergunta de valor, com 5 perguntas completas |

O que o embaixador faz:
1. **No início:** decida na Personalização, no cartão Custo e qualidade das perguntas, se os participantes veem o custo e em que moeda. Os embaixadores sempre veem.
2. **Toda sexta:** abra Perfis e custo, bloco Perguntas no app. Veja as áreas com nota média baixa e as perguntas mais caras.
3. **Para orientar:** uma pergunta cara e vaga é a melhor candidata a uma conversa sobre boas práticas. Uma pergunta cara que se repete toda semana pode virar um painel ou um Genie Agent.
4. **Para a conversa de custo:** o custo por pergunta (só a consulta) costuma ser bem menor que o custo médio por pessoa (que inclui o tempo ocioso do warehouse). Um warehouse do tamanho certo e com desligamento automático curto reduz o custo.






## 12. Encerramento

1. Baixe o ranking do pitch, a lista de participantes e os CSVs do Uso do Genie.
2. Gere os diplomas, de participação e Top 10, e o kit dos embaixadores, com o time da Databricks.
3. Apresente os resultados ao patrocinador: ativos em dezembro e janeiro, perfis, custo e as ideias que viraram Genie Agents.
4. Até 90 dias depois do fim, desinstale (`./uninstall.sh`) ou mantenha o app só para consulta.

### Equipe e personalização a qualquer momento


