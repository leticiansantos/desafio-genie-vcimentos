# Instalação rápida

1. Leia [docs/04-componentes-databricks.md](docs/04-componentes-databricks.md) e faça o **Checklist de ativação** (modelos, Whisper, Genie, Lakebase, Apps).
2. Rode `vc/vc-geral/vc-geral.sql` e o SQL de acessos (`scripts/gerar_acessos_vc.py`), como em [docs/02](docs/02-dados-e-acessos.md).
3. Crie o agente: `python3 -I scripts/criar_agente_vc.py <perfil> <warehouse_id> vc_workshops.vc_geral`.
4. Faça o consentimento do Microsoft 365 ([docs/03](docs/03-conectores-mcp-e-sharepoint.md)).
5. `cp install/vc.env.exemplo install/vc.env`, preencha e rode `./install.sh install/vc.env`.
6. Siga a conferência de [docs/01-instalacao.md](docs/01-instalacao.md).
