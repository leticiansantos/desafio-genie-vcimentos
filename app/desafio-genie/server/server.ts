import { createApp, genie, lakebase, server } from '@databricks/appkit';

import { setupMissoes } from './missoes';

// A failed query no route waited for must not take the whole app down for everyone: log it and keep serving.
process.on('unhandledRejection', (e) => console.error('[app] erro sem tratamento:', e instanceof Error ? e.message : e));

createApp({
  plugins: [
    // As rotas do Genie rodam sempre com a identidade do usuário (user_api_scopes: genie),
    // para que cada pergunta conte como uso do Genie da própria pessoa.
    // "Seus dados" journey: a second space, "VC em números" (public company data), answered only from its own tables.
    genie({ spaces: { programa: process.env.DATABRICKS_GENIE_SPACE_ID ?? '', ...(process.env.GENIE_GERAL_SPACE_ID ? { geral: process.env.GENIE_GERAL_SPACE_ID } : {}) } }),
    // 20 connections: a page load runs its reads in parallel, and 50+ people open the app at the same time on mission days.
    lakebase({ pool: { max: 20 } }),
    server(),
  ],
  async onPluginsReady(appkit) {
    await setupMissoes(appkit);
  },
}).catch(console.error);
