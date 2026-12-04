import logoDatabricks from '../assets/databricks-logo.svg?raw';
import { t } from '../i18n';

/**
 * Fixed brand palette for the shared image: it must look the same whatever the person's screen theme (light or dark).
 * Lava is the Databricks brand colour; navy for text; oat for the background.
 */
const P = { lava: '#FF3621', lavaSuave: '#FFE9E4', navy: '#1B3139', cinza: '#5F7178', fundo: '#F9F7F4', borda: '#E6E1DA' };

/** In the shared image every badge is drawn in lava, whatever its colour in the app. */
const COR_PNG: Record<string, string> = {
  '--brand': P.lava, '--ok': P.lava, '--warn': P.lava, '--lava': P.lava,
  '--brand-soft': P.lavaSuave, '--ok-bg': P.lavaSuave, '--warn-bg': P.lavaSuave, '--lava-soft': P.lavaSuave,
  '--card': '#FFFFFF', '--border': P.borda, '--muted': P.lavaSuave, '--muted-foreground': P.cinza,
};

const resolverCores = (markup: string) => markup.replace(/var\((--[a-z0-9-]+)\)/gi, (_m, nome: string) => COR_PNG[nome] ?? P.cinza);

const esc = (texto: string) => texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Official Databricks logo (approved by Marketing Brasil on 01/12/2026), placed as is: only position and size change. */
const logoNoTopo = logoDatabricks.trim().replace(/^<svg([^>]*)>/, (_t, attrs: string) => `<svg${attrs.replace(/\s(width|height|x|y)="[^"]*"/g, '')} x="375" y="118" width="330" height="55">`);

/** Square PNG to post (LinkedIn, Teams): the official Databricks logo, the badge, its name, the person and the program. */
export async function baixarBadge(svg: SVGSVGElement, titulo: string, nome: string, empresa: string): Promise<void> {
  // The badge already carries width/height: replace them in its opening tag (a duplicated attribute makes the SVG invalid).
  const badge = resolverCores(new XMLSerializer().serializeToString(svg))
    .replace(/^<svg([^>]*)>/, (_t, attrs: string) => `<svg${attrs.replace(/\s(width|height|x|y|class)="[^"]*"/g, '')} x="365" y="250" width="350" height="350">`);
  const font = "font-family='DM Sans, Helvetica, Arial, sans-serif'";
  const svgFinal = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
    <rect width="1080" height="1080" fill="${P.fundo}"/>
    <rect x="60" y="60" width="960" height="960" rx="44" fill="#FFFFFF" stroke="${P.borda}" stroke-width="3"/>
    <defs><clipPath id="cartao"><rect x="60" y="60" width="960" height="960" rx="44"/></clipPath></defs>
    <rect x="60" y="60" width="960" height="22" fill="${P.lava}" clip-path="url(#cartao)"/>
    ${logoNoTopo}
    <text x="540" y="222" text-anchor="middle" ${font} font-size="24" font-weight="600" letter-spacing="5" fill="${P.lava}">${esc(t('ranking.badgeTitulo'))}</text>
    ${badge}
    <text x="540" y="700" text-anchor="middle" ${font} font-size="62" font-weight="700" fill="${P.navy}">${esc(titulo)}</text>
    <text x="540" y="772" text-anchor="middle" ${font} font-size="38" fill="${P.navy}">${esc(nome)}</text>
    <line x1="400" y1="840" x2="680" y2="840" stroke="${P.borda}" stroke-width="3"/>
    <text x="540" y="900" text-anchor="middle" ${font} font-size="28" fill="${P.cinza}">${esc(t('ranking.badgeRodape', { company: empresa }))}</text>
  </svg>`;
  const url = URL.createObjectURL(new Blob([svgFinal], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise<void>((ok, erro) => { img.onload = () => ok(); img.onerror = () => erro(new Error('imagem')); img.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = 1080; canvas.height = 1080;
    canvas.getContext('2d')?.drawImage(img, 0, 0);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `databricks-missoes-genie-${titulo.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-')}.png`;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
