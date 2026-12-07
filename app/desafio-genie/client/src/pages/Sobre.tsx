import { SobreJornada } from './JornadaPaginas';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button, Card, CardContent, Collapsible, CollapsibleContent, CollapsibleTrigger, Skeleton } from '@databricks/appkit-ui/react';
import { ArrowRight, ChevronDown, Flag, MessageCircleQuestion, Mic, MonitorUp, ScrollText, Trophy, UserCheck } from 'lucide-react';
import { fmtData, getJson, hojeParam, PitchConfigSchema, SobreSchema, type PitchConfig, type Sobre } from '../api';
import { LoadError, PersonMark, SectionTitle } from '../components/ui';
import { Premios } from '../components/Premios';
import { useMe } from '../lib/me';
import { useIdioma } from '../i18n';

/** The rules of the program in one page: goal, journey, the Genie Pitch with its prizes, points, ambassadors and rules. */
export function SobrePage() {
  const { me } = useMe();
  return me?.jornada === 'dados' ? <SobreJornada /> : <SobreMissoes />;
}

function SobreMissoes() {
  const { t, idioma } = useIdioma();
  const { me } = useMe();
  const [d, setD] = useState<Sobre | null>(null);
  const [pitch, setPitch] = useState<PitchConfig | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [regOpen, setRegOpen] = useState(false);
  useEffect(() => {
    getJson('/api/sobre', SobreSchema).then(setD).catch((e: Error) => setErro(e.message));
    getJson('/api/pitch/config' + hojeParam(), PitchConfigSchema).then(setPitch).catch(() => setPitch(null)); // the rubric box hides; the rest of the page works
  }, [idioma]);
  if (erro) return <LoadError what={t('sobre.erroPagina', { error: erro })} onRetry={() => window.location.reload()} />;
  if (!d || !me) return <div className="space-y-4"><Skeleton className="h-56 w-full" /><Skeleton className="h-32 w-full" /><Skeleton className="h-72 w-full" /></div>;

  const m7 = me.missoes.find((m) => m.codigo === 'M7');
  const periodoPitch = m7 ? t('sobre.intervalo', { from: fmtData(m7.abre), to: fmtData(m7.fecha) }) : '';
  const janela = m7 ? t('sobre.deIntervalo', { from: fmtData(m7.abre), to: fmtData(m7.fecha) }) : t('sobre.emJaneiro');
  const passos = [
    { icon: UserCheck, titulo: t('sobre.passos.entrar.titulo'), texto: t('sobre.passos.entrar.texto') },
    { icon: Flag, titulo: t('sobre.passos.missoes.titulo'), texto: t('sobre.passos.missoes.texto') },
    { icon: Mic, titulo: t('sobre.passos.pitch.titulo'), texto: t('sobre.passos.pitch.texto', { window: janela }) },
    { icon: Trophy, titulo: t('sobre.passos.ranking.titulo'), texto: t('sobre.passos.ranking.texto') },
  ];
  const ehPitch = (acao: string) => /pitch|lugar/i.test(acao);
  const regrasMissoes = d.regras.filter((r) => !ehPitch(r.acao));
  const regrasPitch = d.regras.filter((r) => ehPitch(r.acao));
  const linha = (r: Sobre['regras'][number]) => (
    <li key={r.acao} className="flex items-baseline justify-between gap-3 py-2">
      <span className="min-w-0"><span className="block">{r.acao}</span><span className="block text-xs text-muted-foreground">{r.observacao}</span></span>
      <span className="shrink-0 font-semibold text-[var(--brand)] tnum">+{r.pontos}</span>
    </li>
  );

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-2xl border bg-card">
        <div className="absolute inset-y-0 right-0 w-1/2 bg-gradient-to-l from-[var(--cliente-soft)] to-transparent" aria-hidden />
        <div className="relative p-6 sm:p-8 grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <div className="eyebrow" style={{ color: 'var(--cliente)' }}>{t('sobre.eyebrow', { company: d.empresaCurta })}</div>
            <h1 className="font-display text-[1.9rem] sm:text-[2.2rem] leading-tight mt-2">{t('sobre.titulo')}</h1>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground max-w-2xl">{d.objetivo}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button asChild><Link to={'/missoes' + hojeParam()}>{t('sobre.verMissoes')} <ArrowRight className="size-4" /></Link></Button>
              <Button variant="outline" asChild><Link to={'/pitch' + hojeParam()}><Mic className="size-4" />Genie Pitch</Link></Button>
              <Button variant="ghost" asChild><Link to={'/faq' + hojeParam()}><MessageCircleQuestion className="size-4" />{t('sobre.faq')}</Link></Button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            {[{ v: '200', l: t('sobre.kMinimo') }, { v: `${d.meta}+`, l: t('sobre.kMeta') }, { v: String(me.missoes.length), l: t('sobre.kMissoes') }, { v: periodoPitch, l: 'Genie Pitch' }].map((k) => (
              <div key={k.l} className="rounded-xl border bg-card/90 p-3 sm:p-4"><div className="font-display text-xl sm:text-2xl tnum">{k.v}</div><div className="text-[11px] text-muted-foreground mt-0.5">{k.l}</div></div>
            ))}
          </div>
        </div>
      </section>

      <p className="rounded-xl border border-[var(--warn)] bg-[var(--warn-bg)] px-4 py-3 text-sm"><b>{t('sobre.minimoTitulo')}</b> {t('sobre.minimoTexto', { goal: d.meta })}</p>

      <section>
        <SectionTitle>{t('sobre.jornada')}</SectionTitle>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {passos.map((p, i) => (
            <li key={p.titulo} className="relative rounded-xl border bg-card p-4">
              <span className="absolute right-4 top-3 font-display text-3xl text-muted-foreground/25 tnum">{i + 1}</span>
              <span className="inline-flex size-9 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]"><p.icon className="size-4" /></span>
              <div className="mt-3 font-medium">{p.titulo}</div>
              <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{p.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <Card className="shadow-none py-0 gap-0"><CardContent className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5"><span className="inline-flex size-9 items-center justify-center rounded-lg bg-[var(--lava-soft)] text-[var(--lava)]"><Mic className="size-4" /></span>
            <div><h2 className="font-display text-lg leading-tight">Genie Pitch</h2><div className="text-xs text-muted-foreground">{t('sobre.pitchMeta', { period: periodoPitch })}</div></div></div>
          <p className="text-sm leading-relaxed">{t('sobre.pitchExplica')}</p>
          <div className="flex items-start gap-3 rounded-xl border border-[var(--brand)] bg-[var(--brand-soft)] p-3 text-sm">
            <MonitorUp className="size-5 shrink-0 mt-0.5 text-[var(--brand)]" />
            <span><b>{t('sobre.obrigatorioTitulo')}</b> {t('sobre.obrigatorioTexto')}</span>
          </div>
          {pitch && (
            <ul className="grid gap-1.5 sm:grid-cols-2 text-sm">
              {pitch.rubrica.map((c) => <li key={c.id} className="flex items-baseline justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2"><span>{c.nome}</span><span className="font-semibold tnum text-[var(--brand)]">{c.peso}%</span></li>)}
            </ul>
          )}
          <Button size="sm" variant="outline" asChild><Link to={'/pitch' + hojeParam()}>{t('sobre.irPitch')} <ArrowRight className="size-4" /></Link></Button>
        </CardContent></Card>
        <Card className="shadow-none py-0 gap-0"><CardContent className="p-5 sm:p-6">
          <h2 className="font-display text-lg mb-3">{t('sobre.premios')}</h2>
          <Premios premios={d.premios} />
        </CardContent></Card>
      </section>

      <section>
        <SectionTitle aside={<Button variant="link" size="sm" className="px-0" asChild><Link to={'/placar' + hojeParam()}>{t('sobre.verRanking')}</Link></Button>}>{t('sobre.comoGanha')}</SectionTitle>
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="shadow-none py-0 gap-0"><CardContent className="p-5"><div className="eyebrow mb-1">{t('sobre.missoesUso')}</div><ul className="divide-y text-sm">{regrasMissoes.map(linha)}</ul></CardContent></Card>
          <Card className="shadow-none py-0 gap-0"><CardContent className="p-5"><div className="eyebrow mb-1">Genie Pitch</div><ul className="divide-y text-sm">{regrasPitch.map(linha)}</ul>
            <p className="mt-3 text-xs text-muted-foreground">{t('sobre.bonusTop10')}</p></CardContent></Card>
        </div>
      </section>

      <section>
        <SectionTitle>{t('sobre.embaixadores')}</SectionTitle>
        <Card className="shadow-none py-0 gap-0"><CardContent className="p-4 flex flex-wrap items-center gap-x-8 gap-y-3">
          {d.embaixadores.map((e) => <div key={e} className="flex items-center gap-3"><PersonMark name={e} size={40} /><div><div className="font-medium">{e}</div><div className="text-xs text-muted-foreground">{t('sobre.embaixadorDe', { company: d.empresaCurta })}</div></div></div>)}
          {d.canalTeams && <div className="ml-auto text-sm text-muted-foreground">{t('sobre.canalTeams')} <span className="font-medium text-foreground">{d.canalTeams}</span></div>}
        </CardContent></Card>
      </section>

      <Collapsible open={regOpen} onOpenChange={setRegOpen}>
        <Card className="shadow-none py-0 gap-0">
          <CollapsibleTrigger asChild>
            <button type="button" className="w-full flex items-center gap-2.5 p-4 text-left hover:bg-muted/50 rounded-xl">
              <ScrollText className="size-4 text-[var(--brand)]" /><span className="font-medium flex-1">{t('sobre.regulamento')}</span>
              <ChevronDown className={`size-4 text-muted-foreground transition-transform ${regOpen ? 'rotate-180' : ''}`} />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            {d.regulamentoReferencia && <p className="border-t px-5 pt-3 text-xs text-muted-foreground">{t('sobre.regulamentoReferencia')}</p>}
            <ol className="border-t px-5 py-4 space-y-2 text-sm list-decimal pl-9 marker:text-muted-foreground">{d.regulamento.map((r) => <li key={r}>{r}</li>)}</ol>
          </CollapsibleContent>
        </Card>
      </Collapsible>
    </div>
  );
}
