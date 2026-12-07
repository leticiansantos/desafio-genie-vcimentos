# 03 · Conectores MCP e SharePoint

**Público:** administradores Microsoft 365 / Microsoft Entra ID e administradores de Azure Databricks.
**Objetivo:** permitir que os participantes consultem o SharePoint (e, se a VC quiser, OneDrive, Teams e Outlook) pelo Genie One e pelo app, com o conector MCP Microsoft 365 fornecido pela Databricks.

## Resumo

A integração usa o conector Microsoft 365 gerenciado pela Databricks (`system.ai.microsoft_365`). Não é necessário hospedar um servidor MCP nem registrar um aplicativo OAuth próprio. Um administrador do Entra ID concede o consentimento organizacional para as permissões Microsoft Graph do conector. Depois, cada pessoa conecta a própria conta: o acesso respeita as permissões dela no SharePoint, e os tokens não são compartilhados.

## 1. Administrador Microsoft Entra ID (uma vez)

Com uma conta que pode consentir em nome da organização (por exemplo **Cloud Application Administrator** ou **Application Administrator**):

1. No workspace Azure Databricks, abra **Unity Gateway**.
2. Acesse **MCPs** e abra `system.ai.microsoft_365`.
3. Clique em **Login** e entre com a conta administrativa do Entra ID.
4. Na tela de consentimento, marque **Consent on behalf of your organization** e clique em **Accept**.
5. Revise as permissões Microsoft Graph antes de aceitar. O conjunto exato aparece no fluxo e pode mudar quando o conector evoluir; se a Databricks acrescentar permissões, o consentimento precisa ser refeito.

## 2. Administrador Azure Databricks

- Dê ao grupo de participantes **EXECUTE** em `system.ai.microsoft_365` (Unity Gateway → MCPs → Permissions → Grant) e **USE CATALOG**/**USE SCHEMA** em `system` e `system.ai`; para `users`, o grupo no Unity Catalog é `account users`. Antes, o admin do metastore dá a si mesmo **MANAGE** no schema `system.ai`. Quem tem **MANAGE** no MCP escolhe as ferramentas e as políticas. Passo a passo: `docs/liberar-microsoft-365-sharepoint.pdf`.
- Se a política interna pedir, habilite só as ferramentas necessárias. O app usa: `sharepoint_search`, `sharepoint_folder_search` e `read_resource` (o Genie One pode usar as demais).
- Os outros conectores que o app mostra (Google Drive, Gmail, Google Calendar, Slack) são opcionais: se não forem liberados, simplesmente não aparecem.

## 3. Permissões no SharePoint

As pessoas precisam ter acesso aos sites, bibliotecas e arquivos que vão consultar. A conexão é individual e não amplia o que a pessoa já vê no Microsoft 365.

## 4. Cada participante

**Pelo app (recomendado):**
1. Início → coluna "Conectores" (ou Meus dados → SharePoint) → **Conectar** no Microsoft 365.
2. Abre a janela oficial de login da Databricks (`/mcp-service-login?name=system.ai.microsoft_365`). A pessoa entra com a conta da VC e aceita o consentimento individual.
3. O app confere a conexão a cada 3 segundos e fecha a janela sozinho quando ela fica ativa.
4. Se o navegador bloquear a janela, o app avisa: "Permita pop-ups deste site e clique em Conectar de novo".

**Pelo Genie One:** botão **+** na barra de pergunta → **Connectors** → **Microsoft 365** → **Sign in**.

## O que o app faz com o SharePoint

| Onde | O que acontece |
|---|---|
| Início → Conectores | Lista os conectores com o status da credencial e o botão Conectar |
| Início → Experimente perguntar → "Do seu SharePoint" | Perguntas de exemplo enviadas ao Genie One; sem conexão, um convite para conectar |
| Meus dados → SharePoint | Busca por nome (a partir de 3 letras), abre pastas, mostra o OneDrive antes de digitar, mostra tamanho e local, e "Analisar com o Genie One" envia o link exato do arquivo |
| Passo 3 da Fase 1 | Uma resposta do Genie One que usou o SharePoint ou o Drive conta como "encontre os seus dados" |
| Aviso "Sua área ainda não tem dados" | Oferece "Usar um arquivo do SharePoint" (ou "Conectar o SharePoint") |

Como o app lê o status: escopo `ai-gateway` com o login da pessoa, uma chamada leve a cada conector pelo AI Gateway (`/ai-gateway/mcp-services/system.ai.<conector>`). O escopo `unity-catalog` não existe para Apps, por isso o app não usa a API de credenciais do Unity Catalog.

## Limites conhecidos

- **Tamanho:** a busca do conector encontra arquivos de até 25 MB, mas no nosso teste a leitura do conteúdo (`read_resource`) parou em **10 MB**. O app marca arquivos acima de 10 MB como "grande demais" e não deixa escolher.
- **Tipos:** PDF, imagens e vídeos não são lidos pelo conector; o app esconde vídeos e imagens da lista. Word, PowerPoint, Excel e texto funcionam.
- **Disconnect do Genie One:** desconectar na tela do Genie One esconde o conector ali, mas a credencial continua ativa (o app mostra "credencial ativa"). Para desligar de vez, o time de dados revoga a credencial do conector. Relato enviado ao produto: `tasks/relato-conector-disconnect.md`.
- **Permissões novas:** se o admin aprovar permissões depois que a pessoa já conectou, ela precisa revogar a credencial e conectar de novo.
- **Respostas mais lentas:** perguntas que buscam no SharePoint levam de 30 s a 2 min.

## Verificação rápida

- [ ] O tenant permite o consentimento organizacional do conector.
- [ ] O admin do Entra ID concluiu o consentimento em `system.ai.microsoft_365`.
- [ ] As políticas do Unity Gateway liberam o grupo de participantes e as ferramentas necessárias.
- [ ] Um usuário de teste abre os arquivos direto no Microsoft 365.
- [ ] O mesmo usuário conecta pelo app, vê "credencial ativa", busca um arquivo em Meus dados → SharePoint e recebe o resumo do Genie One.

## Links de referência

- [Conectar o Genie One a aplicativos externos via MCP](https://learn.microsoft.com/en-us/azure/databricks/genie-one/external-sources)
- [Configurar aplicativos conectados](https://learn.microsoft.com/en-us/azure/databricks/agents/mcp-tools/connected-app-setup)
- [Provedores OAuth gerenciados e permissões Microsoft 365](https://learn.microsoft.com/en-us/azure/databricks/agents/mcp-tools/managed-oauth)
- [Governar um MCP no Unity Gateway](https://learn.microsoft.com/en-us/azure/databricks/ai-gateway/govern-mcp-service)

*As políticas de segurança, consentimento e acesso do tenant da VC continuam prevalecendo.*
