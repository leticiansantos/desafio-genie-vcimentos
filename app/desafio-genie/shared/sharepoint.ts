/** A SharePoint / OneDrive file or folder from the Microsoft 365 connector (search hits or a folder listing). */
export interface ItemSp { nome: string; pasta: boolean; url: string; local: string; alterado: string | null; driveId: string; itemId: string; tamanho: number | null }
/** What the Microsoft 365 connector reads (read_resource): Word, PowerPoint, Excel, PDF and text, up to 10 MB. */
export const LIMITE_LEITURA = 10 * 1024 * 1024;
const LEGIVEL = /\.(docx?|pptx?|xlsx|xlsm|xls|csv|txt|md|pdf|json)$/i;

interface Recurso { name?: string; id?: string; webUrl?: string; lastModifiedDateTime?: string; folder?: unknown; file?: unknown; size?: number; parentReference?: { driveId?: string } }

/** Where the item lives, from its link: "OneDrive · Documents/Pasta" or "Site · Pasta". */
export function localDe(webUrl: string): string {
  try {
    const u = new URL(webUrl);
    const partes = decodeURIComponent(u.pathname).split('/').filter(Boolean);
    const pastas = partes.slice(0, -1);
    if (pastas[0] === 'personal') return ['OneDrive', ...pastas.slice(2).filter((p) => p !== 'Documents' && p !== 'Forms')].join(' · ');
    if (pastas[0] === 'sites' || pastas[0] === 'teams') return [pastas[1], ...pastas.slice(2).filter((p) => p !== 'Shared Documents' && p !== 'Documentos Compartilhados' && p !== 'Forms')].filter(Boolean).join(' · ');
    return u.hostname;
  } catch { return ''; }
}

/** Items from the connector text: search results (value[].hitsContainers[].hits[].resource) or a folder listing (value[]). */
export function itensSharepoint(texto: string, max = 8): ItemSp[] {
  let j: unknown;
  try { j = JSON.parse(texto); } catch { return []; }
  const v = (j as { value?: unknown[] }).value ?? [];
  const recursos: Recurso[] = v.flatMap((x) => {
    const c = (x as { hitsContainers?: { hits?: { resource?: Recurso }[] }[] }).hitsContainers;
    return c ? c.flatMap((h) => (h.hits ?? []).map((y) => y.resource ?? {})) : [x as Recurso];
  });
  // Search hits do not always carry "folder": an item without "file" is a folder. Files the connector cannot read are left out.
  const pasta = (r: Recurso) => Boolean(r.folder) || !r.file;
  return recursos.filter((r) => r.name && r.id && r.webUrl && !/\/Forms\/DispForm\.aspx/i.test(r.webUrl) && (pasta(r) || LEGIVEL.test(r.name)))
    .slice(0, max).map((r) => ({
      nome: r.name!, pasta: pasta(r), url: r.webUrl!, local: localDe(r.webUrl!), alterado: r.lastModifiedDateTime ?? null,
      driveId: r.parentReference?.driveId ?? '', itemId: r.id!, tamanho: typeof r.size === 'number' && !pasta(r) ? r.size : null,
    }));
}
