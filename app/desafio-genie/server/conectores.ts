import type { Application, Request, Response } from 'express';
import { ErroDados, host, tokenDe } from './genieOne';
import { itensSharepoint } from '../shared/sharepoint';

/**
 * Connectors (system MCP services in system.ai: Microsoft 365, Google Drive, Slack...) and whether the PERSON is signed in to
 * each one, with her own token on the AI Gateway (scope ai-gateway; the Unity Catalog listing needs a scope apps cannot ask
 * for). Each connector gets one light read call: "not connected" text = sign-in needed, an unknown service = not offered here.
 * The result only says connected or not; nothing read is kept. Signing in happens on the official Databricks page
 * (mcp-service-login) in a popup.
 */
const SONDA: [string, string, string, Record<string, unknown>][] = [
  ['microsoft_365', 'Microsoft 365', 'sharepoint_folder_search', { max_results: 1 }],
  ['google_drive', 'Google Drive', 'google_drive_list_recent', { max_results: 1, days: 1 }],
  ['gmail', 'Gmail', 'gmail_get_profile', {}],
  ['google_calendar', 'Google Calendar', 'calendar_calendar_list', {}],
  ['slack', 'Slack', 'slack_search_channels', { limit: 1 }],
];
interface Conector { id: string; titulo: string; conectado: boolean; urlLogin: string }
const WS = (process.env.GENIE_ONE_WORKSPACE_ID ?? '').replace(/\D/g, '');
const urlGerenciar = () => `${host()}/one/tools/connections${WS ? `?o=${WS}` : ''}`;
const cache = new Map<string, { em: number; dados: { disponivel: boolean; conectores: Conector[]; urlGerenciar: string } }>();

export function rotasConectores(app: Application, { userOf }: { userOf: (req: Request) => string }): void {
  app.get('/api/conectores', async (req: Request, res: Response) => {
    let tok: string;
    try { tok = tokenDe(req); } catch (e) { res.status((e as ErroDados).status ?? 401).json({ error: (e as Error).message }); return; }
    res.set('Cache-Control', 'no-store');
    const email = userOf(req);
    const c = cache.get(email);
    if (c && Date.now() - c.em < 60_000 && req.query.novo !== '1') { res.json(c.dados); return; }
    const sondar = async ([id, titulo, ferramenta, args]: (typeof SONDA)[number]): Promise<Conector | null | 'erro'> => {
      const r = await fetch(`${host()}/ai-gateway/mcp-services/system.ai.${id}${WS ? `?o=${WS}` : ''}`, {
        method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: ferramenta, arguments: args } }), signal: AbortSignal.timeout(15_000),
      }).catch(() => null);
      if (!r) return 'erro';
      const corpo = await r.text().catch(() => '');
      if (!r.ok) { console.error('[conectores]', id, r.status, corpo.slice(0, 160)); return r.status === 404 ? null : 'erro'; }
      if (/"code"\s*:\s*-32007|does not exist, or you do not have access/.test(corpo)) return null;
      const conectado = !/not connected for this user|mcp-service-login|credential has expired|reconnect/i.test(corpo);
      return { id, titulo, conectado, urlLogin: `${host()}/mcp-service-login?name=${encodeURIComponent(`system.ai.${id}`)}${WS ? `&o=${WS}` : ''}` };
    };
    const lista = await Promise.all(SONDA.map(sondar));
    const conectores = lista.filter((x): x is Conector => x !== null && x !== 'erro');
    if (!conectores.length) { res.json({ disponivel: false, motivo: lista.includes('erro') ? 'erro' : 'nenhum', conectores: [], urlGerenciar: urlGerenciar() }); return; }
    const dados = { disponivel: true, conectores, urlGerenciar: urlGerenciar() };
    cache.set(email, { em: Date.now(), dados });
    res.json(dados);
  });

  // SharePoint / OneDrive search and folder browsing with the person's login (Microsoft 365 connector). Nothing is stored.
  app.get('/api/sharepoint/buscar', async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    let tok: string;
    try { tok = tokenDe(req); } catch (e) { res.status((e as ErroDados).status ?? 401).json({ error: (e as Error).message }); return; }
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const pasta = typeof req.query.pasta === 'string' ? req.query.pasta : '';
    const [driveId, itemId] = pasta.split(':');
    const inicio = req.query.inicio === '1';
    const chamada = pasta && driveId
      ? { name: 'sharepoint_folder_search', arguments: { drive_id: driveId, ...(itemId ? { item_id: itemId } : {}), max_results: 25 } }
      : q.length >= 3 ? { name: 'sharepoint_search', arguments: { query: q, max_results: 12 } }
      // Empty search box: the top of the person's OneDrive, so there is somewhere to start.
      : inicio ? { name: 'sharepoint_folder_search', arguments: { max_results: 25 } } : null;
    if (!chamada) { res.json({ itens: [] }); return; }
    try {
      const r = await fetch(`${host()}/ai-gateway/mcp-services/system.ai.microsoft_365${WS ? `?o=${WS}` : ''}`, {
        method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: chamada }), signal: AbortSignal.timeout(20_000),
      });
      const j = (await r.json().catch(() => ({}))) as { result?: { content?: { text?: string }[]; isError?: boolean } };
      const texto = j.result?.content?.map((c) => c.text ?? '').join('') ?? '';
      if (/not connected for this user|mcp-service-login/i.test(texto)) { res.json({ itens: [], conectado: false }); return; }
      if (!r.ok || j.result?.isError) { console.error('[sharepoint]', r.status, texto.slice(0, 200)); res.status(502).json({ error: 'busca' }); return; }
      res.json({ itens: itensSharepoint(texto, pasta || inicio ? 25 : 8), conectado: true });
    } catch (e) { console.error('[sharepoint]', (e as Error).message); res.status(502).json({ error: 'busca' }); }
  });
}
