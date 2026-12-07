import { useEffect, useMemo, useRef, useState } from 'react';
import type { Grafo, No, TipoAresta, TipoNo } from '../../../shared/ontologia';
import { useIdioma } from '../i18n';

/** One categorical color per kind of node (AppKit chart palette, follows light and dark themes). */
const COR: Record<TipoNo, string> = {
  pergunta: 'var(--brand)', page: 'var(--chart-cat-2)', tabela: 'var(--chart-cat-1)', painel: 'var(--chart-cat-3)',
  agente: 'var(--chart-cat-4)', conversa: 'var(--chart-cat-6)', dominio: 'var(--chart-cat-5)', link: 'var(--chart-cat-7)',
};
const TRACO: Record<TipoAresta, string | undefined> = { usa: undefined, cita: '4 3', junto: '2 3', fk: undefined, linhagem: undefined };
const MX = 105; // side margin: half of the longest label (30 characters), so centered labels are never cut
const MY = 28;

interface Pos { x: number; y: number }

/**
 * Force layout without a library: deterministic start on a circle, repulsion between nodes, springs on the edges and a
 * pull to the center (stronger for nodes without edges, so they do not drift to the corners); 300 steps once per graph.
 */
function layout(g: Grafo, L: number, A: number): Map<string, Pos> {
  const n = g.nos.length;
  // Only a single question is pinned to the middle (the graph of one answer); the month graph has many.
  const pino = g.nos.filter((x) => x.tipo === 'pergunta').length === 1;
  const grau = new Map<string, number>();
  for (const e of g.arestas) { grau.set(e.de, (grau.get(e.de) ?? 0) + 1); grau.set(e.para, (grau.get(e.para) ?? 0) + 1); }
  const p = new Map<string, Pos & { vx: number; vy: number }>();
  g.nos.forEach((no, i) => {
    const centro = pino && no.tipo === 'pergunta' && n > 1;
    const ang = (2 * Math.PI * i) / Math.max(1, n);
    p.set(no.id, { x: centro ? L / 2 : L / 2 + Math.cos(ang) * (L / 2 - MX) * 0.6, y: centro ? A / 2 : A / 2 + Math.sin(ang) * (A / 2 - MY) * 0.6, vx: 0, vy: 0 });
  });
  const ideal = Math.max(70, Math.min(170, Math.sqrt(((L - 2 * MX) * (A - 2 * MY)) / Math.max(1, n)) * 0.8));
  const ids = [...p.keys()];
  for (let passo = 0; passo < 300; passo++) {
    const calor = 1 - passo / 300;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = p.get(ids[i])!; const b = p.get(ids[j])!;
      let dx = a.x - b.x; let dy = a.y - b.y; let d2 = dx * dx + dy * dy;
      if (d2 < 0.01) { dx = (i - j) * 0.1; dy = 0.1; d2 = 0.02; }
      const f = Math.min(2, (ideal * ideal) / d2) * 0.05;
      a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
    }
    for (const e of g.arestas) {
      const a = p.get(e.de); const b = p.get(e.para);
      if (!a || !b) continue;
      const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = ((d - ideal) / d) * 0.06;
      a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
    }
    for (const [id, v] of p) {
      const puxa = grau.get(id) ? 0.006 : 0.03;
      v.vx += (L / 2 - v.x) * puxa; v.vy += (A / 2 - v.y) * puxa * 1.5;
      const fixo = pino && n > 1 && g.nos.find((x) => x.id === id)?.tipo === 'pergunta';
      const lim = 12 * calor + 0.5;
      v.x = fixo ? L / 2 : Math.min(L - MX, Math.max(MX, v.x + Math.max(-lim, Math.min(lim, v.vx))));
      v.y = fixo ? A / 2 : Math.min(A - MY - 14, Math.max(MY, v.y + Math.max(-lim, Math.min(lim, v.vy))));
      v.vx *= 0.5; v.vy *= 0.5;
    }
  }
  // Labels: two nodes on about the same line whose label boxes touch are pushed apart (labels are ~6.5 px per character).
  const larg = new Map(g.nos.map((no) => [no.id, Math.min(30, no.rotulo.length) * 7 + 14]));
  for (let passo = 0; passo < 80; passo++) {
    let mexeu = false;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = p.get(ids[i])!; const b = p.get(ids[j])!;
      const dx = b.x - a.x; const dy = b.y - a.y;
      const minX = (larg.get(ids[i])! + larg.get(ids[j])!) / 2; const minY = 30;
      if (Math.abs(dx) >= minX || Math.abs(dy) >= minY) continue;
      mexeu = true;
      // Cheaper axis first: usually moving up or down a little is enough.
      if (minY - Math.abs(dy) < minX - Math.abs(dx)) {
        const k = (minY - Math.abs(dy)) / 2 + 1; const sy = dy >= 0 ? 1 : -1;
        a.y = Math.min(A - MY - 14, Math.max(MY, a.y - sy * k)); b.y = Math.min(A - MY - 14, Math.max(MY, b.y + sy * k));
      } else {
        const k = (minX - Math.abs(dx)) / 2 + 1; const sx = dx >= 0 ? 1 : -1;
        a.x = Math.min(L - MX, Math.max(MX, a.x - sx * k)); b.x = Math.min(L - MX, Math.max(MX, b.x + sx * k));
      }
    }
    if (!mexeu) break;
  }
  return new Map([...p].map(([k, v]) => [k, { x: v.x, y: v.y }]));
}

/** Width of the box the graph lives in (the SVG is drawn at real size, so text stays 12 px on any screen). */
function useLargura(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

interface Props {
  grafo: Grafo;
  /** Maximum height; the drawing grows with the number of nodes up to it. */
  altura?: number;
  /** Arrow on the edges (lineage and keys point from source to target). */
  direcionado?: boolean;
  onNo?: (no: No) => void;
  selecionado?: string | null;
}

/** Graph in SVG: node size by use, color by kind, legend of the kinds present, click opens the source or selects the node. */
export function GrafoForca({ grafo, altura = 420, direcionado = false, onNo, selecionado }: Props) {
  const { t } = useIdioma();
  const [ref, largura] = useLargura();
  const L = Math.max(320, largura);
  const A = Math.min(altura, Math.max(200, 150 + 34 * Math.sqrt(grafo.nos.length) * Math.sqrt(grafo.nos.length / 2 + 1)));
  const pos = useMemo(() => layout(grafo, L, A), [grafo, L, A]);
  const [sobre, setSobre] = useState<string | null>(null);
  const maxPeso = Math.max(1, ...grafo.nos.map((n) => n.peso));
  const raio = (n: No) => (n.tipo === 'pergunta' ? 12 : 6 + 7 * Math.sqrt(Math.max(0.3, n.peso) / maxPeso));
  const foco = sobre ?? selecionado ?? null;
  const vizinhos = useMemo(() => {
    if (!foco) return null;
    const s = new Set([foco]);
    for (const e of grafo.arestas) { if (e.de === foco) s.add(e.para); if (e.para === foco) s.add(e.de); }
    return s;
  }, [foco, grafo]);
  const tiposNo = [...new Set(grafo.nos.map((n) => n.tipo))];
  const tiposAresta = [...new Set(grafo.arestas.map((a) => a.tipo))].filter((x) => x === 'fk' || x === 'linhagem' || x === 'junto');
  const corAresta = (tp: TipoAresta) => (tp === 'linhagem' ? 'var(--chart-cat-3)' : tp === 'fk' ? 'var(--chart-cat-1)' : 'var(--muted-foreground)');

  return (
    <div className="space-y-2">
      <div ref={ref} className="w-full rounded-md border bg-background">
        {largura > 0 && (
          <svg width={L} height={A} viewBox={`0 0 ${L} ${A}`} className="block" role="img" aria-label={t('dados.chat.grafo')}>
            <defs>
              {(['linhagem', 'fk'] as const).map((tp) => (
                <marker key={tp} id={`seta-${tp}`} viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={corAresta(tp)} />
                </marker>
              ))}
            </defs>
            {grafo.arestas.map((e) => {
              const a = pos.get(e.de); const b = pos.get(e.para);
              if (!a || !b) return null;
              const nb = grafo.nos.find((n) => n.id === e.para);
              const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.sqrt(dx * dx + dy * dy) || 1;
              const r = nb ? raio(nb) + 2 : 0;
              const apagada = vizinhos && !(vizinhos.has(e.de) && vizinhos.has(e.para));
              const seta = direcionado && (e.tipo === 'linhagem' || e.tipo === 'fk');
              return (
                <line key={`${e.tipo}:${e.de}>${e.para}`} x1={a.x} y1={a.y} x2={seta ? b.x - (dx / d) * r : b.x} y2={seta ? b.y - (dy / d) * r : b.y}
                  stroke={corAresta(e.tipo)} strokeWidth={Math.min(4, 1.2 + (e.peso - 1) * 0.6)} strokeDasharray={TRACO[e.tipo]}
                  opacity={apagada ? 0.12 : e.tipo === 'junto' || e.tipo === 'cita' ? 0.55 : 0.85} markerEnd={seta ? `url(#seta-${e.tipo})` : undefined}>
                  {e.coluna && <title>{e.coluna}</title>}
                </line>
              );
            })}
            {grafo.nos.map((n) => {
              const p = pos.get(n.id);
              if (!p) return null;
              const r = raio(n);
              const apagado = vizinhos && !vizinhos.has(n.id);
              const clicavel = Boolean(onNo) || Boolean(n.url);
              const rotulo = n.rotulo.length > 30 ? `${n.rotulo.slice(0, 28)}...` : n.rotulo;
              const conteudo = (
                <g opacity={apagado ? 0.25 : 1} onMouseEnter={() => setSobre(n.id)} onMouseLeave={() => setSobre(null)}
                  onClick={onNo ? () => onNo(n) : undefined} style={{ cursor: clicavel ? 'pointer' : 'default' }}>
                  <circle cx={p.x} cy={p.y} r={r} fill={COR[n.tipo]} fillOpacity={n.peso === 0 ? 0.35 : 0.9}
                    stroke={selecionado === n.id ? 'var(--foreground)' : 'var(--background)'} strokeWidth={selecionado === n.id ? 2.5 : 1.5} />
                  <text x={p.x} y={p.y + r + 13} textAnchor="middle" className="fill-foreground" fontSize={12}
                    style={{ paintOrder: 'stroke', stroke: 'var(--background)', strokeWidth: 3 }}>{rotulo}</text>
                  <title>{n.detalhe && !n.detalhe.startsWith('{') ? n.detalhe : n.rotulo}</title>
                </g>
              );
              return !onNo && n.url
                ? <a key={n.id} href={n.url} target="_blank" rel="noreferrer">{conteudo}</a>
                : <g key={n.id}>{conteudo}</g>;
            })}
          </svg>
        )}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {tiposNo.map((tp) => (
          <span key={tp} className="inline-flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-full" style={{ background: COR[tp] }} />{t(`dados.legenda.${tp}`)}</span>
        ))}
        {tiposAresta.map((tp) => (
          <span key={tp} className="inline-flex items-center gap-1.5">
            <svg width="22" height="6" aria-hidden="true"><line x1="0" y1="3" x2="22" y2="3" stroke={corAresta(tp)} strokeWidth="2" strokeDasharray={TRACO[tp]} /></svg>
            {t(`dados.legenda.${tp}`)}
          </span>
        ))}
      </div>
    </div>
  );
}
