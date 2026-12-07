# 02 · Dados e acessos

## Catálogo `vc_workshops` (nome proposto, a confirmar com a VC Digital)

| Schema | O que tem | Quem lê |
|---|---|---|
| `vc_geral` | "VC em números": 6 tabelas públicas e oficiais da VC (RI): `indicadores_trimestrais`, `operacoes_por_regiao`, `indicadores_anuais`, `metas_esg`, `destaques_estrategicos` e `glossario_areas` | Todos os participantes |
| `logistica` | Tabelas do workshop de Logística (24/09/2026). No FEVM, o sintético `ws_vc_logistica` | Só o grupo da área (Logística e Eficiência Logística e Torre de Controle) |
| `planilhas_<área>` (um por área, mais `planilhas_outras`) | Planilhas que cada pessoa sobe no app | Cada pessoa vê só as suas |
| `desafio_genie` (variável `SCHEMA`) | Tabelas do programa criadas pelo instalador (dados de treino, calendário) e as views filtradas das tabelas de sistema | App e embaixadores |

As fontes do `vc_geral` são públicas: Earnings Release 3T26 e a planilha "Resultados Financeiros VCSA 3T26" (12/11/2026), e o Relatório Integrado 2025 (18/03/2026), todos do RI da VC (ri.votorantimcimentos.com.br, Central de downloads). O SQL é gerado por `vc/vc-geral/gerar_vc_geral.py`. Quando sair o 4T26, baixe a planilha nova para `vc/vc-geral/fontes/`, ajuste `ARQ_EXCEL` e `REGIOES`, gere o SQL de novo e rode no SQL Editor.

A ligação entre área e schemas está em `vc/areas.json` (`schemas_dados` e `schema_planilhas`). Os nomes dos schemas de área são proposta a confirmar com a VC Digital. Áreas sem dados no lake usam o "VC em números" e as planilhas.

## Acessos (GRANTs)

Gerados por `scripts/gerar_acessos_vc.py` em `vc/acessos.sql`:

```sql
GRANT USE CATALOG ON CATALOG `vc_workshops` TO `<participantes>`;
GRANT USE SCHEMA, SELECT ON SCHEMA `vc_workshops`.`vc_geral` TO `<participantes>`;
-- para cada planilhas_<área>:
CREATE SCHEMA IF NOT EXISTS `vc_workshops`.`planilhas_<área>`;
GRANT USE SCHEMA, CREATE TABLE, CREATE VOLUME ON SCHEMA `vc_workshops`.`planilhas_<área>` TO `<participantes>`;
-- para cada schema de dados de área:
GRANT USE SCHEMA, SELECT ON SCHEMA `vc_workshops`.`<área>` TO `<grupo da área>`;
```

**Por que as planilhas ficam privadas:** o grupo recebe só CREATE TABLE e CREATE VOLUME, **nunca** SELECT ou READ VOLUME no schema. O app grava com o login da pessoa (OBO), então ela é dona do volume `u_<pessoa>_<código>` e das tabelas que criou, e ninguém mais lê. O código no nome vem do e-mail completo, então pessoas com o mesmo nome em domínios diferentes não se misturam.

**Unity Catalog e o Genie One:** o Genie One e os agentes rodam com o login de quem pergunta. Ninguém vê, pelo app, dado que não veria direto no Databricks.

## Os casos dos workshops

`vc/casos.json` traz os 15 casos dos workshops, em pt, en e es, com perguntas de exemplo que apontam para os schemas da área. Aparecem em Meus dados → Resultados dos workshops, com a pesquisa "conte o resultado" e o "levar meu caso para a próxima rodada".

- **BPs de TI** (Design Thinking, 09/04/2026): 5 casos. Visibilidade do TMAC, ESG (IFRS S1/S2), churn, preço do frete e consultor virtual industrial.
- **Logística** (24/09/2026): 6 casos. FDs por placa, granel de Santa Helena, sazonalidade do frete, TMAC de Laranjeiras, monitor de empilhadeiras (em produção desde novembro de 2026, com o selo "Em produção") e agendamento FOB.
- **Sugeridos** (4 casos, a confirmar): custo e margem de frete, malha e rotas, OTIF, e transportadoras e mix.

## Grupo de participantes e escopos do app

- `PARTICIPANTES_GROUP`: o instalador dá CAN_USE no app, no warehouse e no Genie do programa. Sugestão de grupo: VC Data Champions, BPs, Logística, VCNA e VCEA.
- Escopos de usuário do app (`user_api_scopes`): `genie`, `ai-gateway`, `sql`, `files`. Na primeira vez, cada pessoa vê a tela de consentimento do app.

## Tabelas de sistema (aba Uso do Genie e Perfis e custo)

O app (service principal) lê:

| Tabela | Para quê | Acesso |
|---|---|---|
| `system.billing.usage` e `list_prices` | Quem usou o Genie no mês e o custo | SELECT direto |
| `desafio_genie_sistema.sys_genie_audit` (view de `system.access.audit`, num schema separado que só o app lê; os participantes não têm acesso) | Perguntas ao Genie por pessoa | SELECT na view, só eventos de pergunta |
| `desafio_genie.sys_query_metricas` (view de `system.query.history`) | Custo por pessoa (tempo das consultas) | SELECT na view, sem o texto do SQL |

O instalador cria as views e tenta revogar o SELECT direto em `system.access.audit` e `system.query.history`. A revogação exige um **admin da conta**: o instalador imprime o comando:

```sql
REVOKE SELECT ON TABLE system.access.audit FROM `<service principal do app>`;
REVOKE SELECT ON TABLE system.query.history FROM `<service principal do app>`;
```

Também é preciso CAN MONITOR no warehouse para o custo de cada pergunta (o instalador dá).

## Recomendações de tabela

Nenhuma otimização (OPTIMIZE ou CLUSTER BY) é necessária: as tabelas do programa são pequenas, e as consultas pesadas são das tabelas de sistema, já filtradas por data e workspace.
