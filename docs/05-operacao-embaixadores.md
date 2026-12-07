# 05 · Operação dos embaixadores

A aba **Embaixadores** só aparece para quem está na lista de embaixadores.

## Abas

| Grupo | Aba | Para quê |
|---|---|---|
| Acompanhar | Desafio Seus dados | Os 4 passos por área, inscrições, pitches avaliados, resultados contados, interesse na próxima rodada, CSVs e "Avisar quem está atrasado" |
| | Participantes | Cada pessoa, os passos feitos, o tema do pitch e o número de perguntas |
| | Uso do Genie | Quem usou o Genie no mês (meta de pessoas ativas, histórico, quem usa e não está no programa) |
| | Perfis e custo | Ocasional, regular e intenso; custo de warehouse por pessoa; projeção |
| Conteúdo | Perguntas | Todas as perguntas da jornada (Genie One, VC em números Chat e Agente) e o que cada resposta usou |
| | Pitch | Ranking, transcrição, avaliação, **resumo de cada pitch** (problema, resultado, valor, maturidade, oportunidade, próximo passo), painel de treinamentos e projetos pedidos, anulação |
| | Vídeos | Vídeos da área Aprenda: ocultar, adicionar e **ordenar** com as setas |
| Configurar | Calendário | Datas da jornada e **modo teste** |
| | Equipe | Incluir e remover embaixadores |
| | Personalização | Logo, cor e recado no topo do Início |

## Calendário e modo teste

- As datas valem para todo mundo em até 1 minuto, sem republicar o app. O app pede confirmação antes de salvar.
- **Modo teste:** pitches oficiais gravados com ele ligado recebem nota e resumo, mas ficam **fora do ranking e dos contadores** (aparecem como "Teste (fora do ranking)").
- Para testar o pitch antes de 05/01: ligue o modo teste, clique em "Preencher para abrir o pitch hoje", salve, grave e, no fim, "Voltar às datas da instalação" (desliga o modo teste junto).
- O regulamento, o FAQ e o alerta do Teams continuam com as datas oficiais.

## Avisos de prazo

**Automático (Teams):** o alerta diário (9h, America/Sao_Paulo) posta no canal do programa nos dias:

| Dia | Aviso |
|---|---|
| 21/12 | Faltam 3 dias para a Fase 1 fechar |
| 24/12 | Último dia da Fase 1 |
| 05/01 | O Genie Pitch abriu |
| 22/01 | Faltam 5 dias para o pitch fechar |
| 27/01 | Último dia do pitch e resultado |

Para criar: a TI cria o destino Microsoft Teams no Databricks; ponha o id em `DESTINO_ALERTA=dest:<id>` e rode `./install.sh install/vc.env` (ou `python3 lembretes/criar_alerta_jornada.py <perfil> <warehouse> <url do app> dest:<id>`).

**Direto:** Desafio Seus dados → "Avisar quem está atrasado": copia os e-mails de quem não terminou a Fase 1 ou não se inscreveu, e um texto pronto para o chat do Teams.

## Pitches

- Vale a maior nota de cada pessoa. Empate: quem chegou primeiro.
- O resumo de cada pitch oficial é gerado pela mesma IA da banca logo depois da avaliação. "Gerar resumos que faltam" completa os antigos.
- "Resumo dos pitches (CSV)": nome, e-mail, área, nota, caso, problema, resultado, dados, ferramentas, valor, maturidade, oportunidade e próximo passo, para o contato depois do programa e o plano de treinamentos e projetos de 2027.
- Anular: abra o pitch, escreva o motivo (a pessoa vê) e anule. Vale a próxima maior nota.

## CSVs

Todos têm nome e e-mail e só embaixadores baixam (o servidor recusa os demais). As células são protegidas contra fórmulas no Excel.

## Revisores automáticos

Em `.claude/agents/` há dois revisores para usar com o Claude Code: `revisor-ux` (Product Designer e UX) e `auditor-databricks-app` (engenharia, dados e segurança). A auditoria de 06/12/2026 está em `tasks/auditoria-2026-12-06.md`.
