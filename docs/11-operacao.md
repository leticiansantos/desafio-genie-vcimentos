# 11 · Operação

[README](../README.md) · [Visão geral](01-visao-geral.md) · [Arquitetura](02-arquitetura.md) · [Usuários](03-usuarios-e-permissoes.md) · [Dados](04-dados.md) · [Modelos](05-modelos-e-ia.md) · [Telas](06-app-telas.md) · [Código](07-codigo.md) · [Instalação](08-instalacao.md) · [Nova conta](09-nova-conta.md) · [Desenvolvimento](10-desenvolvimento.md) · **Operação**

## Linha do tempo do programa

```mermaid
gantt
  dateFormat YYYY-MM-DD
  axisFormat %d/%m
  section Dezembro
  Semana 0 readiness e instalação :2026-12-01, 5d
  M1 Registro                    :2026-12-08, 5d
  M2 Genie no bolso              :2026-12-15, 5d
  Fecha dezembro (dia 28)        :milestone, 2026-12-28, 0d
  section Recesso
  M3 Bônus                       :2026-12-22, 12d
  section Janeiro
  M4 Volta com Genie             :2027-01-05, 5d
  M5 Ideia                       :2027-01-12, 5d
  M6 e M7 Genie Pitch            :2027-01-19, 10d
  Fecha janeiro e top 10         :milestone, 2027-01-28, 0d
  Fim da gratuidade              :milestone, 2027-01-31, 0d
```

## Rotina dos embaixadores

| Quando | O quê | Onde no app |
|---|---|---|
| Todo dia, 5 min | Abrir a aba Hoje e resolver os itens da lista | Hoje |
| Toda sexta, 15 min | Placar da semana, áreas abaixo da meta, uma ação concreta | Uso do Genie, Participantes |
| Dia de abertura de missão | Conferir que abriu (ou "Abrir agora" no modo manual) e mandar o aviso no Teams (texto pronto em Hoje) | Hoje, Calendário |
| Depois da abertura | CSV de quem ainda não fez a missão | Lembretes |
| Semanal | Convidar quem usa o Genie e não está no programa; lembrar quem está e não usou | Uso do Genie, filtros e CSV |
| Diário | Aprovar ou recusar publicações; escolher o destaque da semana | Moderação |
| 19 a 28/01 | Acompanhar o ranking do pitch, ler transcrições, anular se preciso | Pitch |
| Depois de 28/01 | Baixar o ranking e gerar os diplomas | Pitch (CSV) e gerador de diplomas (fora do repo) |
| Início de janeiro | Trazer de volta quem usou em dezembro | Uso do Genie, filtro "trazer de volta" |

## Custos e consumo

Estimativa em dólares, por peça, e como medir no workspace: [14-custos.md](14-custos.md).

| Item | Como controlar |
|---|---|
| App (compute) | Sempre ligado enquanto o programa está aberto; nas demos, `databricks apps stop` fora das reuniões |
| SQL warehouse | Serverless pequeno com desligamento automático curto |
| Lakebase | Escala sozinho; o volume do app é pequeno |
| Genie | Sem custo de IA para usuários nomeados até 31/01/2027 (processamento do warehouse continua cobrado) |
| Modelos do pitch | Pay per token; limite de 20 pitches por pessoa por dia |

## Monitoramento

| O quê | Como |
|---|---|
| Logs | `databricks apps logs <app> --profile <perfil> --tail-lines 100` (`[missoes] esquema ... pronto` indica banco ok) |
| Estado | `databricks apps get <app> --profile <perfil>` |
| Uso real | Aba Uso do Genie; para o número oficial, o time de conta da Databricks consulta o Logfood |

## Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| Todas as missões "encerradas" | Data simulada com o ano errado (por exemplo 2027-12-15) | O chip fica vermelho; use `?hoje=2026-12-15` ou "Voltar para hoje" |
| A pergunta ao Genie falha para todos | Escopo `genie` não liberado, ou grupo sem CAN RUN no Genie e CAN USE no warehouse | Rever pré-requisitos e o passo 5 do install.sh |
| Uso do Genie pede permissão | Falta o grant das tabelas de sistema | Admin do metastore roda os GRANTs mostrados na aba |
| Uso do Genie mostra colegas da Databricks | Demo sem `GENIE_USO_WORKSPACES` | Pôr o id do workspace no `.env` e republicar |
| Genie Pitch bloqueado | Sem `MODEL_STT` (conta sem Gemini) | Ver [05-modelos-e-ia.md](05-modelos-e-ia.md#contas-sem-gemini) |
| "O projeto Lakebase foi apagado e está na lixeira" | Reinstalação menos de 7 dias depois de desinstalar | `undelete-project` ou outro nome |
| Datas mudadas no app não chegam ao Genie | App sem MODIFY em `calendario_missoes` | Rodar o install.sh de novo |
| Embaixador novo não vê a área | Ainda não abriu o app de novo, ou não está no workspace | Recarregar; incluir a pessoa no grupo |

## Encerrar o programa

1. Baixar o ranking do pitch, a lista de participantes e os CSVs do Uso do Genie.
2. Gerar os diplomas e o kit.
3. `./uninstall.sh install/<conta>.env` até 90 dias depois do fim (regulamento).

## Mudar uma instalação de app

Um app do Databricks não pode ser renomeado. Para trocar o endereço (por exemplo, de `missoes-genie` para `desafio-genie`), crie um app novo que copia os dados do antigo:

1. **Arquivo de instalação:**
   - `APP_NAME` com o nome novo;
   - `PG_SCHEMA` com um schema novo, por exemplo `missoes_dg`;
   - `PG_COPIAR_DE` com o schema antigo.
2. **Publicar o app novo:** `SO_APP=1 ./install.sh install/<conta>.env --yes`. Ele cria o service principal novo e dá os acessos ao Genie, ao warehouse e às tabelas de sistema.
3. **Dar leitura no schema antigo.** Como membro do `databricks_superuser` do projeto Lakebase, rode:

   ```sql
   GRANT USAGE ON SCHEMA <antigo> TO "<id do novo service principal>";
   GRANT SELECT ON ALL TABLES IN SCHEMA <antigo> TO "<id do novo service principal>";
   ```
4. **Reiniciar o app novo.** Na subida, ele copia as linhas uma vez e grava `copia_origem` na tabela `config` (sem o GRANT, avisa no log e tenta de novo na próxima subida). O log mostra `[missoes] dados copiados de ...`.
5. **Conferir** as contagens dos dois schemas. Só então apague o app antigo (`databricks apps delete <antigo>`).

Por que um schema novo: as tabelas pertencem ao service principal que as criou, e só o dono pode criar índices e colunas. Um `GRANT` não transfere isso. O schema antigo fica intacto, como cópia de segurança.

O schema `appkit` (cache do AppKit) continua do service principal antigo. O app novo registra "Error in persistent storage initialization" e usa o cache em memória, sem impacto para as pessoas.
