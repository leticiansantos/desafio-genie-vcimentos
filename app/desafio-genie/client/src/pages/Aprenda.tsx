import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button, Card, CardContent, Skeleton } from '@databricks/appkit-ui/react';
import { Clock, ExternalLink, GraduationCap, PlayCircle, Users } from 'lucide-react';
import { AprendaSchema, getJson, hojeParam, post, type Aprenda, type Video } from '../api';
import { VideoCard, VideoPlayer } from '../components/VideoCard';
import { LoadError, PageHeader, SectionTitle } from '../components/ui';
import { ParesPerguntas } from '../components/BoasPerguntas';
import { praticas } from '../lib/boasPerguntas';
import { PARES_VC } from '../lib/paresVc';
import { useMe } from '../lib/me';
import { useIdioma } from '../i18n';

/** Learn area: short official Databricks videos (watched is declared, worth a badge, no points) and free Academy courses. */
export function AprendaPage() {
  const { t, idioma } = useIdioma();
  const [d, setD] = useState<Aprenda | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aberto, setAberto] = useState<Video | null>(null);
  const { me } = useMe();
  const navigate = useNavigate();
  const jornada = me?.jornada === 'dados';
  const pares = jornada ? PARES_VC[idioma] : (me?.operacao.boasPerguntas ?? []);
  const carregar = useCallback(() => {
    getJson('/api/aprenda', AprendaSchema).then((x) => { setD(x); setErro(null); }).catch((e: Error) => setErro(e.message));
  }, []);
  // Texts come from the server in the page language: load again when it changes.
  useEffect(() => { carregar(); }, [carregar, idioma]);
  if (erro) return <LoadError what={t('aprenda.erroCarregar', { error: erro })} onRetry={carregar} />;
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
      <PageHeader eyebrow={t('aprenda.eyebrow')} title={t('aprenda.titulo')}
        description={t('aprenda.descricao')} />

      <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-card px-4 py-3">
        <span className="inline-flex size-9 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]"><PlayCircle className="size-5" /></span>
        <div className="flex-1 min-w-48">
          <div className="text-sm font-medium tnum">{t('aprenda.videosAssistidos', { seen: d.vistos, total: d.videos.length })}</div>
          <div className="mt-1.5 h-1.5 max-w-sm rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-[var(--ok)] transition-[width]" style={{ width: `${Math.min(100, (d.vistos / (jornada ? Math.max(1, d.videos.length) : d.metaBadge)) * 100)}%` }} /></div>
        </div>
        {!jornada && <span className="text-sm text-muted-foreground">
          {ganhou ? <>{t('aprenda.ganhouBadge')} <Link to={'/conquistas' + hojeParam()} className="font-medium text-[var(--ok)] hover:underline">{t('aprenda.badgeAprendiz')}</Link>.</>
            : t('aprenda.faltam', { n: d.metaBadge - d.vistos })}
        </span>}
      </div>

      <section>
        <SectionTitle>{t('aprenda.perguntasValor')}</SectionTitle>
        <p className="mb-3 max-w-3xl text-sm text-muted-foreground">
          {t(jornada ? 'aprenda.textoPerguntasJornada' : 'aprenda.textoPerguntas')}
        </p>
        <ol className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          {praticas().map((p, i) => (
            <li key={p.titulo} className="rounded-lg border bg-card p-3"><p className="font-medium">{i + 1}. {p.titulo}</p><p className="text-muted-foreground">{p.texto}</p></li>
          ))}
        </ol>
        {pares.length > 0 && <ParesPerguntas pares={pares} onUsar={jornada ? (q) => { void navigate(`/?pergunta=${encodeURIComponent(q)}`); } : undefined} />}
      </section>

      <section>
        <SectionTitle>{t('aprenda.videosCurtos')}</SectionTitle>
        {d.videos.length === 0 ? <p className="text-sm text-muted-foreground">{t('aprenda.semVideos')}</p> : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {d.videos.map((v) => <VideoCard key={v.id} v={v} onAbrir={() => setAberto(v)} onVisto={() => alternar(v)} />)}
          </div>
        )}
      </section>

      <section>
        <SectionTitle><span className="inline-flex items-center gap-2"><GraduationCap className="size-5 text-[var(--brand)]" />{t('aprenda.cursos')}</span></SectionTitle>
        <div className="grid gap-3 md:grid-cols-3">
          {d.cursos.map((c) => (
            <Card key={c.url} className="shadow-none py-0 gap-0 h-full">
              <CardContent className="p-4 flex flex-col gap-2 h-full">
                <div className="flex flex-wrap gap-1.5">
                  {c.gratuito && <span className="rounded-full bg-[var(--ok-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--ok)]">{t('aprenda.gratuito')}</span>}
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"><Clock className="size-3" />{c.duracao}</span>
                </div>
                <div className="font-medium leading-snug">{c.titulo}</div>
                <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Users className="size-3.5" />{c.publico}</div>
                <p className="text-sm text-muted-foreground leading-relaxed">{c.detalhe}</p>
                <Button size="sm" variant="outline" className="mt-auto w-full" asChild>
                  <a href={c.url} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />{t('aprenda.abrirCurso')}</a>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{t('aprenda.cursosIngles')}</p>
      </section>

      <VideoPlayer v={aberto} onClose={() => setAberto(null)} onVisto={alternar} />
    </div>
  );
}
