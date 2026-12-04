import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  Alert, AlertDescription, Button, Card, CardContent, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton, Textarea,
} from '@databricks/appkit-ui/react';
import { Clock, Crown, Lightbulb, MessageCircleQuestion, PenLine, Search, Sparkles, Star, ThumbsUp, Trophy, XCircle } from 'lucide-react';
import { ComunidadeSchema, getJson, hojeParam, post, type Comunidade, type Publicacao } from '../api';
import { LoadError, PageHeader, PersonMark, SectionTitle } from '../components/ui';
import { useMe } from '../lib/me';
import { localeAtual, useIdioma } from '../i18n';

const TIPOS: Record<string, { rotulo: string; icon: typeof Lightbulb; classe: string }> = {
  descoberta: { rotulo: 'comunidade.tipoDescoberta', icon: Search, classe: 'text-[var(--brand)] bg-[var(--brand-soft)]' },
  ideia: { rotulo: 'comunidade.tipoIdeia', icon: Lightbulb, classe: 'text-[var(--warn)] bg-[var(--warn-bg)]' },
};
const dataCurta = (iso: string) => new Date(iso).toLocaleDateString(localeAtual(), { day: '2-digit', month: '2-digit' });
// A calendar date (YYYY-MM-DD) is shown as is: going through Date would move it to the previous day in Brasília time.
const diaMes = (d: string) => d.slice(0, 10).split('-').reverse().slice(0, 2).join('/');

function CartaoPublicacao({ p, onReagir }: { p: Publicacao; onReagir: (p: Publicacao) => void }) {
  const { t } = useIdioma();
  const tp = TIPOS[p.tipo] ?? TIPOS.descoberta;
  return (
    <Card className={`shadow-none py-0 gap-0 h-full ${p.destaque ? 'border-[var(--warn)]' : ''}`}>
      <CardContent className="p-4 flex flex-col h-full">
        <div className="flex items-center gap-2.5">
          <PersonMark name={p.nome} size={34} />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium truncate">{p.nome}{p.meu ? ` ${t('comunidade.voce')}` : ''}</div>
            <div className="text-xs text-muted-foreground truncate">{p.area} · {dataCurta(p.criadoEm)}</div>
          </div>
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${tp.classe}`}><tp.icon className="size-3" />{t(tp.rotulo)}</span>
        </div>
        {p.destaque && (
          <div className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--warn-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--warn)]">
            <Star className="size-3 fill-current" />{t('comunidade.destaqueSemana', { date: diaMes(p.destaque) })}
          </div>
        )}
        <h3 className="mt-3 font-display text-base leading-snug">{p.titulo}</h3>
        <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed whitespace-pre-line">{p.texto}</p>
        {p.pergunta && (
          <div className="mt-3 flex gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
            <MessageCircleQuestion className="size-4 shrink-0 mt-0.5 text-[var(--brand)]" />
            <span><span className="text-xs text-muted-foreground block">{t('comunidade.perguntaAoGenie')}</span>{p.pergunta}</span>
          </div>
        )}
        <div className="mt-auto pt-3 flex items-center justify-between">
          {p.meu ? (
            <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground" title={t('comunidade.naoConta')}>
              <ThumbsUp className="size-4" />{p.uteis === 0 ? t('comunidade.suaPublicacao') : t(p.uteis === 1 ? 'comunidade.achouUtilUm' : 'comunidade.achouUtilVarias', { n: p.uteis })}
            </span>
          ) : (
            <Button size="sm" variant={p.reagi ? 'secondary' : 'outline'} onClick={() => onReagir(p)} className={p.reagi ? 'text-[var(--brand)]' : ''} aria-pressed={p.reagi}>
              <ThumbsUp className={`size-4 ${p.reagi ? 'fill-current' : ''}`} />{p.reagi ? t('comunidade.voceAchou') : t('comunidade.util')}<span className="tnum">{p.uteis > 0 ? ` · ${p.uteis}` : ''}</span>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function NovaPublicacao({ onPublicada, ideiaM5 }: { onPublicada: () => void; ideiaM5: { titulo: string; problema: string; pergunta: string; resultado: string } | null }) {
  const { t } = useIdioma();
  const [tipo, setTipo] = useState<'descoberta' | 'ideia'>('descoberta');
  const [titulo, setTitulo] = useState('');
  const [texto, setTexto] = useState('');
  const [pergunta, setPergunta] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const pronto = titulo.trim().length >= 3 && texto.trim().length >= 10 && pergunta.trim().length >= 5;
  const enviar = async () => {
    setBusy(true);
    const r = await post('/api/comunidade', { tipo, titulo, texto, pergunta });
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, t: r.error ?? t('comunidade.erro') }); return; }
    setMsg({ ok: true, t: t('comunidade.enviada') });
    setTitulo(''); setTexto(''); setPergunta('');
    onPublicada();
  };
  const usarIdeia = () => {
    if (!ideiaM5) return;
    setTipo('ideia'); setTitulo(ideiaM5.titulo);
    const resumo = `${ideiaM5.problema}\n\n${t('comunidade.resultadoEsperado')}: ${ideiaM5.resultado}`;
    setTexto(resumo.slice(0, 600)); setPergunta(ideiaM5.pergunta.slice(0, 300));
    if (resumo.length > 600 || ideiaM5.pergunta.length > 300) setMsg({ ok: false, t: t('comunidade.ideiaEncurtada') });
  };
  return (
    <Card className="shadow-none py-0 gap-0">
      <CardContent className="p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><PenLine className="size-4 text-[var(--brand)]" /><span className="font-medium">{t('comunidade.compartilhe')}</span></div>
          {ideiaM5 && <Button size="sm" variant="ghost" onClick={usarIdeia}><Lightbulb className="size-4" />{t('comunidade.usarIdeia')}</Button>}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {(['descoberta', 'ideia'] as const).map((k) => {
            const tp = TIPOS[k];
            return (
              <button key={k} type="button" onClick={() => setTipo(k)} aria-pressed={tipo === k}
                className={`flex items-start gap-2.5 rounded-lg border p-3 text-left text-sm transition-colors ${tipo === k ? 'border-[var(--brand)] bg-[var(--brand-soft)]' : 'bg-card hover:bg-muted'}`}>
                <tp.icon className="size-4 mt-0.5 shrink-0 text-[var(--brand)]" />
                <span><span className="font-medium block">{t(tp.rotulo)}</span><span className="text-xs text-muted-foreground">{k === 'descoberta' ? t('comunidade.descDescoberta') : t('comunidade.descIdeia')}</span></span>
              </button>
            );
          })}
        </div>
        <div className="space-y-1"><Label htmlFor="pub-titulo" className="text-xs text-muted-foreground">{t('comunidade.campoTitulo')}</Label>
          <Input id="pub-titulo" value={titulo} maxLength={120} onChange={(e) => setTitulo(e.target.value)} placeholder={tipo === 'descoberta' ? t('comunidade.exDescoberta') : t('comunidade.exIdeia')} /></div>
        <div className="space-y-1"><Label htmlFor="pub-texto" className="text-xs text-muted-foreground">{t('comunidade.contePoucas')} <span className="tnum">({texto.length}/600)</span></Label>
          <Textarea id="pub-texto" rows={3} value={texto} maxLength={600} onChange={(e) => setTexto(e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="pub-pergunta" className="text-xs text-muted-foreground">{tipo === 'ideia' ? t('comunidade.perguntaIdeia') : t('comunidade.perguntaDescoberta')}</Label>
          <Input id="pub-pergunta" value={pergunta} maxLength={300} onChange={(e) => setPergunta(e.target.value)} /></div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">{t('comunidade.aprovacao')}</p>
          <div className="flex flex-col items-end gap-1">
            <Button onClick={() => void enviar()} disabled={!pronto || busy}>{t('comunidade.enviar')}</Button>
            {!pronto && <span className="text-[11px] text-muted-foreground">{t('comunidade.falta')} {[titulo.trim().length < 3 && t('comunidade.itemTitulo'), texto.trim().length < 10 && t('comunidade.itemTexto'), pergunta.trim().length < 5 && t('comunidade.itemPergunta')].filter(Boolean).join(', ')}</span>}
          </div>
        </div>
        {msg && <Alert variant={msg.ok ? 'default' : 'destructive'}><AlertDescription>{msg.t}</AlertDescription></Alert>}
      </CardContent>
    </Card>
  );
}

/** Community wall: approved posts, the person's own posts with their status, and the Hall of Fame. */
export function ComunidadePage() {
  const { t } = useIdioma();
  const { me } = useMe();
  const [d, setD] = useState<Comunidade | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tipo, setTipo] = useState('todas');
  const [area, setArea] = useState('todas');
  const [avisoUtil, setAvisoUtil] = useState<string | null>(null);
  const carregar = useCallback(() => {
    getJson('/api/comunidade', ComunidadeSchema).then((x) => { setD(x); setErro(null); }).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(carregar, [carregar]);
  const lista = useMemo(() => (d?.publicacoes ?? []).filter((p) =>
    (tipo === 'todas' || (tipo === 'destaque' ? Boolean(p.destaque) : p.tipo === tipo)) && (area === 'todas' || p.area === area)), [d, tipo, area]);
  const areas = useMemo(() => [...new Set((d?.publicacoes ?? []).map((p) => p.area).filter(Boolean))].sort(), [d]);

  if (erro) return <LoadError what={t('comunidade.erroCarregar', { error: erro })} onRetry={carregar} />;
  if (!d || !me) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-40 w-full" /><div className="grid gap-3 md:grid-cols-2"><Skeleton className="h-48" /><Skeleton className="h-48" /></div></div>;

  const reagir = (p: Publicacao) => {
    // Optimistic: the count moves at once; the server confirms and the list reloads.
    setD({ ...d, publicacoes: d.publicacoes.map((x) => (x.id === p.id ? { ...x, reagi: !x.reagi, uteis: x.uteis + (x.reagi ? -1 : 1) } : x)) });
    void post(`/api/comunidade/${p.id}/reacao`, {}, p.reagi ? 'DELETE' : 'POST').then((r) => { if (!r.ok) setAvisoUtil(r.error ?? t('comunidade.erroUtil')); carregar(); });
  };
  const destaques = d.publicacoes.filter((p) => p.destaque).slice(0, 3);
  const registrado = Boolean(me.participante?.registrado);
  const pendentes = d.minhas.filter((p) => p.status !== 'aprovada');

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('comunidade.eyebrow', { company: me.empresaCurta })} title={t('comunidade.tituloPagina')}
        description={t('comunidade.descricao', { points: d.pontosDestaque })} />

      {/* Hall da Fama */}
      <section className="rounded-2xl border bg-card p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-4"><Trophy className="size-4 text-[var(--lava)]" /><h2 className="font-display text-lg">{t('comunidade.hall')}</h2></div>
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <div className="eyebrow mb-2">{t('comunidade.lideres')}</div>
            {d.hall.lideres.length === 0 ? <p className="text-sm text-muted-foreground">{t('comunidade.ninguemPlacar')}</p> : (
              <ol className="space-y-2">
                {d.hall.lideres.map((l) => (
                  <li key={l.posicao} className="flex items-center gap-3 rounded-lg bg-muted/60 px-3 py-2">
                    <span className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tnum ${l.posicao === 1 ? 'bg-[var(--lava)] text-white' : 'bg-card text-muted-foreground border'}`}>
                      {l.posicao === 1 ? <Crown className="size-3.5" /> : l.posicao}
                    </span>
                    <span className="flex-1 min-w-0"><span className="block text-sm font-medium truncate">{l.nome}</span><span className="block text-xs text-muted-foreground truncate">{l.area}</span></span>
                    <span className="text-sm font-semibold tnum">{l.pontos}</span>
                  </li>
                ))}
              </ol>
            )}
            <Button size="sm" variant="link" className="px-0 mt-1" asChild><Link to={'/placar' + hojeParam()}>{t('comunidade.verPlacar')}</Link></Button>
          </div>
          <div>
            <div className="eyebrow mb-2">{d.hall.hackday.length ? `${t('comunidade.top10Pitch')}${d.hall.hackdayProvisorio ? ` · ${t('comunidade.provisorio')}` : ''}` : t('comunidade.destaquesSemana')}</div>
            {d.hall.hackday.length ? (
              <ol className="grid gap-1.5 sm:grid-cols-2">
                {d.hall.hackday.map((h) => (
                  <li key={h.posicao} className="flex items-center gap-2 text-sm"><span className="w-6 text-right font-semibold tnum text-[var(--lava)]">{h.posicao}º</span>
                    <span className="truncate">{h.nome}</span><span className="text-xs text-muted-foreground truncate">· {h.area}</span><span className="ml-auto font-semibold tnum">{h.nota}</span></li>
                ))}
              </ol>
            ) : destaques.length ? (
              <ul className="space-y-2">
                {destaques.map((p) => (
                  <li key={p.id} className="flex items-start gap-2.5 rounded-lg border border-[var(--warn)]/40 bg-[var(--warn-bg)] px-3 py-2">
                    <Star className="size-4 shrink-0 mt-0.5 fill-current text-[var(--warn)]" />
                    <span className="min-w-0"><span className="block text-sm font-medium">{p.titulo}</span><span className="block text-xs text-muted-foreground">{p.nome} · {p.area}</span></span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex items-start gap-3 rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">
                <Sparkles className="size-4 shrink-0 mt-0.5 text-[var(--brand)]" />
                {t('comunidade.semDestaque')}
              </div>
            )}
          </div>
        </div>
      </section>

      {registrado ? <NovaPublicacao onPublicada={carregar} ideiaM5={me.ideia} /> : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-sm">
          <span>{t('comunidade.paraPublicar')}</span>
          <Button size="sm" asChild><Link to={'/' + hojeParam()}>{t('comunidade.irRegistro')}</Link></Button>
        </div>
      )}

      {avisoUtil && <Alert variant="destructive"><AlertDescription>{avisoUtil}</AlertDescription></Alert>}
      {pendentes.length > 0 && (
        <section>
          <SectionTitle>{t('comunidade.emAvaliacao')}</SectionTitle>
          <ul className="space-y-2">
            {pendentes.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
                {p.status === 'pendente'
                  ? <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"><Clock className="size-3" />{t('comunidade.aguardando')}</span>
                  : <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bad-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--bad)]"><XCircle className="size-3" />{t('comunidade.naoAprovada')}</span>}
                <span className="font-medium">{p.titulo}</span>
                {p.motivo && <span className="text-xs text-muted-foreground">· {p.motivo}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <SectionTitle aside={
          <div className="flex flex-wrap gap-2">
            <Select value={tipo} onValueChange={setTipo}>
              <SelectTrigger className="h-8 w-36 bg-card" aria-label={t('comunidade.filtrarTipo')}><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="todas">{t('comunidade.todosTipos')}</SelectItem><SelectItem value="descoberta">{t('comunidade.descobertas')}</SelectItem><SelectItem value="ideia">{t('comunidade.ideias')}</SelectItem><SelectItem value="destaque">{t('comunidade.destaques')}</SelectItem></SelectContent>
            </Select>
            <Select value={area} onValueChange={setArea}>
              <SelectTrigger className="h-8 w-40 bg-card" aria-label={t('comunidade.filtrarArea')}><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="todas">{t('comunidade.todasAreas')}</SelectItem>{areas.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        }>{t('comunidade.mural')} <span className="text-sm font-normal text-muted-foreground tnum">({lista.length})</span></SectionTitle>
        {lista.length === 0 ? (
          <Card className="shadow-none"><CardContent className="py-12 text-center">
            <Sparkles className="size-7 mx-auto text-[var(--brand)]" />
            <div className="font-display text-lg mt-2">{d.publicacoes.length ? t('comunidade.nadaFiltros') : t('comunidade.muralVazio')}</div>
            <p className="text-sm text-muted-foreground mt-1">{d.publicacoes.length ? t('comunidade.trocaFiltro') : t('comunidade.primeiraDescoberta')}</p>
          </CardContent></Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">{lista.map((p) => <CartaoPublicacao key={p.id} p={p} onReagir={reagir} />)}</div>
        )}
      </section>
    </div>
  );
}
