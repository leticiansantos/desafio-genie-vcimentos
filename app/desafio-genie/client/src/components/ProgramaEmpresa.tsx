import { Card, CardContent } from '@databricks/appkit-ui/react';
import { ExternalLink } from 'lucide-react';
import { useMe } from '../lib/me';

/**
 * The company's own program the participants come from (e.g. a data training program), from the install config: name,
 * picture, short text, items, numbers and a link. `compacto` is the home card; the full version goes on the About page.
 */
export function ProgramaEmpresa({ compacto = false }: { compacto?: boolean }) {
  const { me } = useMe();
  const p = me?.programa;
  if (!p) return null;
  return (
    <Card id="programa" className="overflow-hidden py-0 gap-0 scroll-mt-20 border-[var(--brand)]/30"><CardContent className={`grid gap-4 p-0 ${p.imagem && !p.logo ? 'md:grid-cols-[minmax(0,1fr)_260px]' : ''}`}>
      <div className="space-y-3 px-5 py-5">
        <div className="flex flex-wrap items-center gap-3">
          {p.imagem && p.logo && <img src={p.imagem} alt="" className="h-8 w-auto rounded-md" loading="lazy" />}
          <div className="eyebrow text-[var(--brand)]">{p.nome}</div>
        </div>
        <p className="text-sm font-medium leading-snug">{p.chamada}</p>
        <p className="text-sm leading-relaxed text-muted-foreground">{p.resumo}</p>
        {p.numeros.length > 0 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{p.numeros.map((n) => (
          <div key={n.rotulo} className="rounded-lg border bg-card px-3 py-2"><div className="text-xl font-semibold tnum">{n.valor}</div><div className="text-xs leading-snug text-muted-foreground">{n.rotulo}</div></div>
        ))}</div>}
        {!compacto && p.itens.length > 0 && <ul className="grid gap-2 sm:grid-cols-2">{p.itens.map((i) => (
          <li key={i.titulo} className="rounded-lg border p-3 text-sm"><div className="font-medium">{i.titulo}</div><div className="mt-0.5 text-xs leading-snug text-muted-foreground">{i.texto}</div></li>
        ))}</ul>}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {p.link && <a href={p.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--brand)] hover:underline">{p.link.replace(/^https?:\/\//, '').split('/')[0]}<ExternalLink className="size-3" /></a>}
          {p.fonte && <span className="text-muted-foreground">{p.fonte}</span>}
        </div>
      </div>
      {p.imagem && !p.logo && <img src={p.imagem} alt={p.nome} className={`h-full w-full object-cover ${compacto ? 'max-h-56 md:max-h-none' : 'max-h-80 md:max-h-none'}`} loading="lazy" />}
    </CardContent></Card>
  );
}
