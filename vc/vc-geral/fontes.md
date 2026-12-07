# Fontes do "VC em números"

Todas são públicas e oficiais, baixadas em 06/12/2026 do site de RI da Votorantim Cimentos: ri.votorantimcimentos.com.br, menu Serviços aos investidores, Central de downloads. A data no nome do arquivo é a data de publicação.

| Arquivo | Documento | Publicado em | Usado para |
|---|---|---|---|
| 2026-11-12_resultados-financeiros-VCSA-3T26.xlsx | Resultados Financeiros VCSA 3T26 (Excel) | 12/11/2026 | Séries trimestrais consolidadas (lidas pelo script) |
| 2026-11-12_earnings-release-3T26.pdf | Earnings Release 3T26 | 12/11/2026 | Resultados por região, volumes, alavancagem e destaques |
| 2026-11-12_global-call-3T26.pdf | Apresentação da teleconferência 3T26 | 12/11/2026 | Conferência dos números |
| 2026-11-12_DF-VCSA-3T26.pdf, DF-VCNA-3T26.pdf, DF-VCI-3T26.pdf | Demonstrações financeiras do 3T26 | 12/11/2026 | Conferência por região |
| 2026-03-18_relatorio-integrado-2025.pdf | Relatório Integrado 2025 | 18/03/2026 | Presença, capacidade, pessoas e metas ESG 2030 |
| 2026-04-02_DF-VCEA-2025.pdf | Demonstrações financeiras VCEA 2025 | 02/04/2026 | Conferência da VCEA |
| 2026-03-18_resultados-financeiros-VCSA-4T25.xlsx | Resultados Financeiros VCSA 4T25 (Excel) | 18/03/2026 | Conferência do ano de 2025 |

Os PDFs não vão para o git nem para o pacote (são grandes e estão no site). Os dois Excel ficam no repositório porque o script lê a planilha.

## Atualizar quando sair um trimestre novo

1. Baixe o Excel e o Earnings Release novos da Central de downloads para esta pasta, com a data no nome.
2. Em `gerar_vc_geral.py`, troque `ARQ_EXCEL` e os números de `REGIOES` e dos destaques pelo release novo.
3. Gere o SQL de novo: `python3 gerar_vc_geral.py vc_workshops.vc_geral > vc-geral.sql` e rode no SQL Editor.
4. Ajuste o texto "Último trimestre publicado" em `vc/agente-vc-em-numeros.json` e atualize o agente com `scripts/criar_agente_vc.py ... <space_id>`.
