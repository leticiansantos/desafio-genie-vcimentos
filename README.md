# Desafio Genie 2026.12.04 · Votorantim Cimentos

Kit já configurado para Votorantim Cimentos: empresa, áreas, embaixadores e dados sintéticos estão em `dados/vcimentos.json`.

Passo a passo completo da instalação, para a sessão com o cliente: [docs/passo-a-passo-instalacao.pdf](docs/passo-a-passo-instalacao.pdf).

Instale pelo próprio workspace, sem nada na sua máquina. Quem instala precisa poder criar schema, app e projeto Lakebase (normalmente um admin do workspace).
O app fica liberado para todos do workspace (`PARTICIPANTES_GROUP=users`), sem permissão individual.

**Pelo Git folder** (o kit está num repositório):
1. Workspace → Create → Git folder, com a URL do repositório.
2. Abra o `databricks.yml` e preencha `catalog` em `variables` (opcional: warehouse, embaixadores). Clique em **Deploy**.
3. Em *Bundle resources*, rode o job **Desafio Genie · instalar** (▶). Ao fim, o link do app aparece na saída da tarefa.

**Pelo zip** (sem acesso ao GitHub na rede):
1. Workspace → Import → arraste este .zip. A pasta do kit aparece com todos os arquivos.
2. Abra o notebook **Instalar**, preencha o catálogo (os outros campos têm padrão) e clique em **Run all**.

Para atualizar, rode de novo do mesmo jeito: os dados das pessoas ficam como estão. Se a saída listar GRANTs das tabelas de sistema,
peça ao admin do metastore para rodá-los. Pela sua máquina (Databricks CLI e Node): `./install.sh install/vcimentos-cliente.env`.

Sem o Gemini (Azure sem ADI), crie a transcrição do pitch antes: scripts/registrar_whisper.py (docs/05-modelos-e-ia.md). Detalhes: INSTALL.md e docs/.
