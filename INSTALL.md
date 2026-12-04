# Desafio Genie: instalação no workspace da empresa

> Documentação completa (arquitetura, dados, permissões, cada variável do `.env` e o que o instalador faz): [docs/08-instalacao.md](docs/08-instalacao.md) e o índice no [README](README.md).

O app é a casa do Programa Embaixador Genie. Cada pessoa entra fazendo uma pergunta ao Genie do programa. Depois, volta toda semana para uma missão: uma pergunta, um quiz e um passo no Genie One da sua área. O placar e a comunidade ficam no app. Em janeiro, a pessoa apresenta o seu caso no Genie Pitch, e quem avalia é uma banca de IA.

O app usa dados sintéticos, que são o próprio programa e uma usina fictícia. Dado real da empresa só aparece quando a pessoa usa o Genie One da área dela, que fica fora do app.

**Tempo:** cerca de 30 minutos com o admin do workspace e o SA da Databricks. A instalação em si leva uns 8 minutos na primeira vez e uns 3 nas atualizações.

## 1. O que o instalador cria

| Item | Onde |
|---|---|
| Tabelas sintéticas do programa (calendário, regras, dicas, FAQ) e da usina fictícia | Unity Catalog, `<CATALOG>.<SCHEMA>` |
| Genie space "Assistente do Programa Embaixador" | Workspace |
| Projeto Lakebase (Postgres) com participantes, missões, pontos, pitches e comunidade | Lakebase `<LAKEBASE_PROJECT>` |
| App "Desafio Genie" | Databricks Apps `<APP_NAME>` |
| Permissões do grupo de participantes e dos embaixadores | App, Genie, warehouse e schema |
| Alerta que avisa no dia de abertura de cada missão (opcional) | Databricks SQL |

## 2. Pré-requisitos

**Workspace**
- Premium, com Unity Catalog, Databricks Apps, Lakebase e serverless.
- Autorização de usuário nos apps habilitada (Settings, Development, Apps). O app chama o Genie com a identidade de cada pessoa, no escopo `genie`. Se o admin restringiu os escopos, inclua `genie`.
- Um SQL warehouse serverless pequeno, com desligamento automático.

**Pessoas e acesso**
- Quem instala é o admin do workspace, com permissão para criar schema no catálogo escolhido.
- O grupo dos participantes. O padrão `users` libera a todos do workspace sem permissão individual; também pode ser um grupo específico, por exemplo sincronizado do Entra ID.
- O e-mail dos embaixadores, que precisam existir no workspace.

**Modelos do Genie Pitch** (endpoints de serving do workspace)

| Variável | Para quê | Se faltar |
|---|---|---|
| `MODEL_STT` | Fala para texto (por exemplo, `databricks-gemini-3-5-flash`). No Azure, o Gemini exige a ativação ADI. Sem Gemini: `missoes-stt`, o Whisper criado por `scripts/registrar_whisper.py` | A página do pitch fica bloqueada; o resto do app funciona |
| `MODEL_STT_TIPO` | `whisper` quando `MODEL_STT` é o Whisper servido; vazio para o Gemini | Vazio: o app trata o endpoint como Gemini |
| `MODEL_DEFAULT` | A banca que dá a nota | O pitch fica bloqueado |
| `MODEL_FAST` | Descrição da tela compartilhada | A banca avalia só a fala |
| `MODEL_TTS` | Voz da banca (opcional) | A voz do navegador fala |

**Lembrete no Teams (opcional):** um destino de notificação do tipo Microsoft Teams, criado pelo admin e apontando para o webhook do canal do programa.

**Máquina de quem instala:** nenhuma, pelo workspace (Git folder ou zip). Só para a instalação pela máquina: Databricks CLI 1.20 ou mais novo, Node 22 ou mais novo com npm, Python 3 e `rsync`.

## 3. Passo a passo

### Pelo workspace (recomendado, nada na máquina)

O kit (`scripts/empacotar.sh --conta <conta>`, ou sem `--conta` para o pacote com wizard) é um bundle com o notebook **Instalar** na raiz.
O notebook faz tudo pelas APIs do workspace, com o login de quem roda: dados sintéticos, Genie, Lakebase, app, permissões e alerta.

| Como o kit chega | Passos |
|---|---|
| **Git folder** (repositório aberto ao cliente) | Workspace → Create → Git folder com a URL. Abra o `databricks.yml`, preencha `catalog` em `variables` (opcional: `warehouse_id`, `embaixadores`), clique em **Deploy** e rode o job **Desafio Genie · instalar** em *Bundle resources*. |
| **Zip** (quando a rede bloqueia o GitHub) | Workspace → Import → arraste o `.zip`. Abra o notebook **Instalar** da pasta criada, preencha o catálogo e clique em **Run all**. |

- Campos vazios usam o `install/<conta>-cliente.env` do kit e, depois, padrões automáticos: primeiro warehouse serverless, modelos disponíveis no workspace, `users` como grupo e quem roda como embaixador.
- Pode rodar de novo para atualizar. Os ids do Genie e do alerta ficam na tabela `instalacao_estado` do schema; os dados das pessoas, no Lakebase, não mudam.
- O deploy de bundle pela tela só existe em Git folder. Numa pasta importada de zip, use o notebook direto (o CLI dentro de notebooks só roda no web terminal).
- O fim da execução lista o que pedir a outros admins (por exemplo, os GRANTs das tabelas de sistema).

### Pela máquina, com o pacote

1. Descompacte o `desafio-genie-<versão>.zip` que a Databricks entregou e entre na pasta.
2. Faça o login no CLI: `databricks auth login --host https://<workspace> --profile <perfil>`.
3. Rode `./instalar.sh` e responda às perguntas. São perfil, warehouse, catálogo e schema, nome do app, grupo de participantes e e-mail do primeiro embaixador. Os modelos são detectados sozinhos.
4. No fim, abra o app com o primeiro embaixador e conclua o wizard:

   | Passo | O que se define |
   |---|---|
   | 1. Empresa | Nome completo, nome curto, logo, cor, recado e canal do Teams |
   | 2. Setor | O setor dos dados de treino: aços planos, aços longos, cimento, mineração e metalurgia, alumínio ou concessões rodoviárias |
   | 3. Áreas | As áreas e a meta de pessoas de cada uma |
   | 4. Embaixadores | As outras pessoas que conduzem o programa |
   | 5. Modelos e acessos | O estado dos modelos do pitch e o botão "Verificar agora" dos acessos |
   | 6. Concluir | O app cria as tabelas do setor, atualiza o Genie do programa e abre o cadastro para todos, em 1 a 3 minutos |

   Os acessos que o app não consegue dar sozinho ficam no passo 5, com o que pedir a cada admin. São três:
   - para o admin do workspace: o grupo no app, no Genie e no warehouse;
   - para o admin do metastore: as tabelas de sistema;
   - para os donos dos dados: o Genie One das áreas.

### Com um arquivo de empresa

1. Faça o login no CLI: `databricks auth login --host https://<workspace> --profile <perfil>`.
2. Copie `install/exemplo-cliente.env` para `install/<empresa>.env` e preencha. Cada campo vem explicado no próprio arquivo.
3. Se a empresa ainda não tem arquivo em `dados/`, copie `dados/planos.json` e ajuste estes campos:
   - nome e nome curto;
   - embaixadores e canal do Teams;
   - áreas, com a meta e as perguntas de cada uma;
   - meta do programa (`meta`);
   - usina fictícia.
4. Rode `./install.sh install/<empresa>.env`. O script mostra o destino e pede confirmação; com `--yes`, ele não pergunta.
5. No fim, o script imprime a URL do app. Faça a conferência da seção 4 antes de divulgar.
6. Divulgue a URL junto com o convite da M1.

Para atualizar com novas datas, embaixadores ou correções, rode o mesmo comando de novo. Os dados dos participantes ficam como estão. O estado da instalação (ids do Genie e do alerta e a URL do app) fica em `install/.estado/`; guarde essa pasta.

Para republicar só o app, sem refazer dados e Genie, use `SO_APP=1 ./install.sh install/<empresa>.env --yes`.

## 4. Conferência depois de instalar (10 minutos)

Com o login de um embaixador:
- [ ] O app abre, mostra o logo e o nome da empresa, e o tour aparece na primeira visita.
- [ ] O cadastro funciona, e a primeira pergunta ao Genie do programa recebe resposta. O registro só fica completo com essa resposta.
- [ ] O menu do usuário mostra a área dos embaixadores.
- [ ] Em Personalização, envie o logo e a cor da empresa.
- [ ] Na página Genie Pitch, abra um treino. O navegador pede o microfone e a tela, e a banca fala. Encerre sem avaliar.
- [ ] O botão "Missões no meu calendário" baixa o arquivo com as 7 missões e o link do app.

Com o login de um participante comum (alguém do grupo):
- [ ] O app abre e a área dos embaixadores não aparece.
- [ ] A pergunta ao Genie do programa funciona.

## 5. Teste antes de abrir

Os embaixadores podem simular uma data pelo botão "Ver no dia" da aba Calendário, ou acrescentando `?hoje=AAAA-MM-DD` à URL; o chip "Data simulada" no topo abre um seletor de data e fica vermelho se a data estiver fora do programa. Por exemplo, `?hoje=2026-12-09` mostra a M1 aberta, e a barra avisa "Data simulada". Na instalação de verdade, a simulação só mostra a tela e não vale pontos.

A variável `SIMULACAO_PONTUA=1` faz a data simulada valer pontos. Ela existe só para a instalação de teste da Databricks e nunca deve ser usada na empresa.

## 6. Como a pergunta conta para o programa

- O Genie roda com o login de cada pessoa, nunca com o service principal do app.
- O app registra cada pergunta respondida (texto, conversa, horário e missão) no Lakebase. Esse registro alimenta o placar e a área dos embaixadores.
- Toda missão também pede um passo no Genie One da área da pessoa, com dados reais.

## 7. Genie Pitch (19 a 28/01)

Não há dia de evento. Cada pessoa faz o pitch na página Genie Pitch do app, em até 5 minutos, compartilhando a tela do Genie One. Por isso, o pitch precisa ser feito no computador. A banca de IA dá nota de 0 a 100, e vale a maior nota da pessoa. O top 10 fecha sozinho às 23h59 de 28/01.

O áudio e as imagens da tela não são gravados. Ficam guardados só o texto transcrito e a avaliação.

Na área dos embaixadores, a aba Pitch mostra o ranking das maiores notas, com a transcrição e a avaliação de cada pitch. Ali também é possível anular um pitch, informando o motivo, e baixar o CSV dos finalistas.

## 8. Área dos embaixadores

| Aba | O que faz |
|---|---|
| Participantes | Quem entrou, pontos e o que cada pessoa fez em cada missão |
| Calendário | Datas de abertura e fechamento de cada missão, modo automático ou manual, "Abrir agora" com o aviso pronto para o Teams e "Encerrar". Atualiza o app, o .ics e o calendário do Genie do programa |
| Moderação | Aprovar ou recusar publicações da Comunidade (recusar pede motivo) |
| Lembretes | CSV de quem ainda não fez a missão da vez, para o e-mail ou o Teams |
| Ideias e Perguntas | As ideias enviadas na M5 e as perguntas feitas ao Genie do programa |
| Pitch | Ranking, transcrições, anulação e CSV |
| Personalização | Logo, cor de destaque, recado no topo e canal do Teams |
| Equipe | Incluir ou remover embaixadores. Os do arquivo de instalação são fixos |
| Vídeos | Área Aprenda |

## 9. Capacidade

No teste de carga, 50 pessoas usaram o app ao mesmo tempo por 1 minuto, em cerca de 2.000 requisições, sem nenhum erro. O app guarda o placar por alguns segundos e faz as leituras de cada página em paralelo, e o Lakebase atende com até 20 conexões.

Para mais de 300 pessoas no mesmo dia, não é preciso mudar nada. Se o app ficar lento em dia de abertura de missão, aumente o tamanho do app (Compute size) na página do app no workspace.

## 10. Privacidade

- Cada pessoa aceita aparecer no placar e na comunidade ao se cadastrar.
- No menu do usuário, "Sair do programa e apagar meus dados" remove tudo o que identifica a pessoa no app.
- Os dados dos participantes ficam no Lakebase do próprio workspace.

## 11. Problemas comuns

| Mensagem | O que fazer |
|---|---|
| "O projeto Lakebase ... foi apagado e ainda está na lixeira" | Um projeto apagado fica 7 dias na lixeira com o mesmo nome. Recupere com `databricks postgres undelete-project` ou use outro `LAKEBASE_PROJECT` |
| "O branch ... tem mais de um banco" | Informe `LAKEBASE_DATABASE` no arquivo de instalação |
| "... não tem o branch production" | Crie o branch `production` no projeto Lakebase ou use outro projeto |
| "Aviso: não foi possível dar ... para <e-mail>" | O embaixador ainda não existe no workspace. Inclua a pessoa e rode de novo |
| A página do pitch diz que falta o modelo de fala | Preencha `MODEL_STT`. No Azure, peça a ativação ADI do Gemini ou use o Whisper (`scripts/registrar_whisper.py`, `MODEL_STT_TIPO=whisper`) |
| O install.sh para dizendo que o endpoint de transcrição não existe | Rode `scripts/registrar_whisper.py` uma vez no workspace (cerca de 30 min) e instale de novo |
| A pergunta ao Genie falha para todos | Confira a autorização de usuário nos apps (escopo `genie`) e se o grupo tem CAN RUN no Genie e CAN USE no warehouse |

## 12. Desinstalar

Antes de desinstalar, baixe o ranking e os CSVs na área dos embaixadores. Depois, rode:

```
./uninstall.sh install/<empresa>.env
```

O script lista o que vai apagar e pede que você digite o nome do app para confirmar. Ele apaga o app, o Genie space, o alerta, o projeto Lakebase (com os dados dos participantes) e o schema sintético. O projeto Lakebase ainda pode ser recuperado por 7 dias.
