import { useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import { getJson, SobreSchema, type Sobre } from '../api';

type Premio = Sobre['premios'][number];

/** Prizes of the Genie Pitch with their photos (from the program content, the same text the Genie knows). */
export function Premios({ premios: dados, compacto = false, mini = false }: { premios?: Premio[]; compacto?: boolean; mini?: boolean }) {
  const [premios, setPremios] = useState<Premio[]>(dados ?? []);
  useEffect(() => {
    if (dados) return;
    getJson('/api/sobre', SobreSchema).then((s) => setPremios(s.premios)).catch(() => {});
  }, [dados]);
  const comFoto = premios.filter((p) => p.imagem);
  const outros = premios.filter((p) => !p.imagem);
  if (premios.length === 0) return null;
  if (mini) {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {comFoto.map((p) => (
          <div key={p.titulo} className="flex items-center gap-3 rounded-xl border bg-card p-2">
            <img src={p.imagem} alt="" className="size-14 shrink-0 rounded-lg bg-white object-contain" />
            <span className="text-xs leading-snug"><b className="block text-sm">{p.titulo}</b>{p.texto}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className={`grid gap-3 ${compacto ? 'grid-cols-2' : 'sm:grid-cols-2'}`}>
        {comFoto.map((p) => (
          <figure key={p.titulo} className="overflow-hidden rounded-xl border bg-card">
            <div className={`relative bg-white ${compacto ? 'aspect-[4/3]' : 'aspect-[5/4]'}`}>
              <img src={p.imagem} alt={p.texto} loading="lazy" className="absolute inset-0 size-full object-contain p-3" />
              <span className={`absolute left-2 top-2 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white bg-[var(--lava)]`}>{p.titulo}</span>
            </div>
            <figcaption className={`border-t ${compacto ? 'p-2.5 text-xs' : 'p-3 text-sm'}`}>{p.texto}</figcaption>
          </figure>
        ))}
      </div>
      {outros.map((p) => (
        <p key={p.titulo} className="flex items-start gap-2 text-sm"><Gift className="size-4 shrink-0 mt-0.5 text-[var(--brand)]" /><span><b>{p.titulo}:</b> <span className="text-muted-foreground">{p.texto}</span></span></p>
      ))}
    </div>
  );
}
