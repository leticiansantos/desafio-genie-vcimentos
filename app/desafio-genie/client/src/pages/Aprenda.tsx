import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button, Card, CardContent, Skeleton } from '@databricks/appkit-ui/react';
import { Clock, ExternalLink, GraduationCap, PlayCircle, Users } from 'lucide-react';
import { AprendaSchema, getJson, hojeParam, post, type Aprenda, type Video } from '../api';
import { VideoCard, VideoPlayer } from '../components/VideoCard';
import { LoadError, PageHeader, SectionTitle } from '../components/ui';

/** Learn area: short official Databricks videos (watched is declared, worth a badge, no points) and free Academy courses. */
export function AprendaPage() {
  const [d, setD] = useState<Aprenda | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aberto, setAberto] = useState<Video | null>(null);
  const carregar = useCallback(() => {
    getJson('/api/aprenda', AprendaSchema).then((x) => { setD(x); setErro(null); }).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(carregar, [carregar]);
  if (erro) return <LoadError what={`Não foi possível carregar a área Aprenda: ${erro}`} onRetry={carregar} />;
  if (!d) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-72" />)}</div></div>;

  const alternar = (v: Video) => {
    const novo = !v.visto;
    // Optimistic: the card and the counter change at once; the server confirms and the list reloads.
    setD({ ...d, videos: d.videos.map((x) => (x.id === v.id ? { ...x, visto: novo } : x)), vistos: d.vistos + (novo ? 1 : -1) });
    setAberto((a) => (a && a.id === v.id ? { ...a, visto: novo } : a));
    void post(`/api/aprenda/${v.id}/visto`, {}, novo ? 'POST' : 'DELETE').then(carregar);
  };
  const ganhou = d.vistos >= d.metaBadge;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Aprenda no seu ritmo" title="Aprenda"
        description="Vídeos curtos da Databricks sobre o Genie One e cursos gratuitos da Databricks Academy. Comece pelos vídeos marcados como Começar." />

      <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-card px-4 py-3">
        <span className="inline-flex size-9 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]"><PlayCircle className="size-5" /></span>
        <div className="flex-1 min-w-48">
          <div className="text-sm font-medium tnum">{d.vistos} de {d.videos.length} vídeos assistidos</div>
          <div className="mt-1.5 h-1.5 max-w-sm rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-[var(--ok)] transition-[width]" style={{ width: `${Math.min(100, (d.vistos / d.metaBadge) * 100)}%` }} /></div>
        </div>
        <span className="text-sm text-muted-foreground">
          {ganhou ? <>Você ganhou o badge <Link to={'/conquistas' + hojeParam()} className="font-medium text-[var(--ok)] hover:underline">Aprendiz Genie</Link>.</>
            : `Faltam ${d.metaBadge - d.vistos} para o badge Aprendiz Genie (não vale pontos).`}
        </span>
      </div>

      <section>
        <SectionTitle>Vídeos curtos</SectionTitle>
        {d.videos.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum vídeo por enquanto.</p> : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {d.videos.map((v) => <VideoCard key={v.id} v={v} onAbrir={() => setAberto(v)} onVisto={() => alternar(v)} />)}
          </div>
        )}
      </section>

      <section>
        <SectionTitle><span className="inline-flex items-center gap-2"><GraduationCap className="size-5 text-[var(--brand)]" />Cursos da Databricks Academy</span></SectionTitle>
        <div className="grid gap-3 md:grid-cols-3">
          {d.cursos.map((c) => (
            <Card key={c.url} className="shadow-none py-0 gap-0 h-full">
              <CardContent className="p-4 flex flex-col gap-2 h-full">
                <div className="flex flex-wrap gap-1.5">
                  {c.gratuito && <span className="rounded-full bg-[var(--ok-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--ok)]">gratuito</span>}
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"><Clock className="size-3" />{c.duracao}</span>
                </div>
                <div className="font-medium leading-snug">{c.titulo}</div>
                <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Users className="size-3.5" />{c.publico}</div>
                <p className="text-sm text-muted-foreground leading-relaxed">{c.detalhe}</p>
                <Button size="sm" variant="outline" className="mt-auto w-full" asChild>
                  <a href={c.url} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />Abrir curso</a>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Cursos em inglês. Pedem um cadastro gratuito na Databricks Academy com o seu e-mail da empresa.</p>
      </section>

      <VideoPlayer v={aberto} onClose={() => setAberto(null)} onVisto={alternar} />
    </div>
  );
}
