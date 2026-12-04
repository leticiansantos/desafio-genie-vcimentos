import { createApp, genie, lakebase, server } from '@databricks/appkit';
import { setupMissoes } from './missoes';

createApp({
  plugins: [
    // As rotas do Genie rodam sempre com a identidade do usuário (user_api_scopes: genie),
    // para que cada pergunta conte como uso do Genie da própria pessoa.
    genie({ spaces: { programa: process.env.DATABRICKS_GENIE_SPACE_ID ?? '' } }),
    // 20 connections: a page load runs its reads in parallel, and 50+ people open the app at the same time on mission days.
    lakebase({ pool: { max: 20 } }),
    server(),
  ],
  async onPluginsReady(appkit) {
    await setupMissoes(appkit);
  },
}).catch(console.error);
