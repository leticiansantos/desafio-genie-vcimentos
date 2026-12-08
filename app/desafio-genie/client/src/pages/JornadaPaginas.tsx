import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import { Alert, AlertDescription, Button, Card, CardContent, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@databricks/appkit-ui/react';
import { ClipboardCheck, Mic, Rocket, Shirt, Trophy, Upload, MessageSquareText } from 'lucide-react';
import { fmtData, getJson, hojeParam } from '../api';
import { LoadError, PageHeader } from '../components/ui';
import { ProgramaEmpresa } from '../components/ProgramaEmpresa';
import { useMe } from '../lib/me';
import { FotoPremio, PremiosJornada } from '../components/PremiosJornada';
import { useIdioma } from '../i18n';
import { fmtAlcancou } from '../lib/tempo';

const RankingSchema = z.object({
  pessoas: z.array(z.object({ posicao: z.number(), nome: z.string(), area: z.string(), nota: z.number(), alcancadoEm: z.string().nullish(), eu: z.boolean() })),
  eu: z.object({ posicao: z.number(), nota: z.number() }).nullable(), total: z.number(), premiados: z.number(), camisetas: z.number().default(200), abre: z.string().default(''), fecha: z.string(), encerrado: z.boolean(),
});

/** "Seus dados" journey: the only ranking is the Genie Pitch one, and it says so. */
export function RankingJornada() {
  const { t } = useIdioma();
  const [d, setD] = useState<z.infer<typeof RankingSchema> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const carregar = () => { getJson('/api/jornada/ranking' + hojeParam(), RankingSchema).then(setD).catch((e: Error) => setErro(e.message)); };
  useEffect(carregar, []);
  return (
    <div className="space-y-5">
      <PageHeader eyebrow={t('jornada.ranking.eyebrow')} title={t('jornada.ranking.titulo')} description={t('jornada.ranking.descricao')} />
      {d && <Alert className="border-[var(--brand)]/40"><AlertDescription>{t('jornada.ranking.aviso', { abre: fmtData(d.abre), fecha: fmtData(d.fecha) })}</AlertDescription></Alert>}
      <Card className="py-0 gap-0 shadow-none"><CardContent className="flex flex-wrap items-center gap-4 px-4 py-3 text-sm">
        <div className="min-w-0 basis-full space-y-1 sm:basis-auto sm:flex-1">
          <div className="flex items-start gap-1.5 font-medium"><Shirt className="mt-0.5 size-4 shrink-0 text-[var(--brand)]" />{t('jornada.rk.faixaCamiseta')}</div>
          <div className="flex items-start gap-1.5 font-medium"><Trophy className="mt-0.5 size-4 shrink-0 text-[var(--brand)]" />{t('jornada.rk.faixa10')}</div>
        </div>
        <div className="flex gap-2">{(['camiseta', 'mochila', 'garrafa', 'curso'] as const).map((x) => <FotoPremio key={x} premio={x} className="size-14" />)}</div>
      </CardContent></Card>
      {erro && <LoadError what={erro} onRetry={carregar} />}
      {!d ? <Skeleton className="h-64 w-full" /> : (
        <>
          {d.eu ? <p className="text-sm">{t('jornada.ranking.voce', { posicao: d.eu.posicao, total: d.total, nota: d.eu.nota })}</p>
            : <p className="text-sm text-muted-foreground">{t('jornada.ranking.semPitch')} <Link to={'/pitch' + hojeParam()} className="text-[var(--brand)] hover:underline">{t('jornada.ranking.irPitch')}</Link></p>}
          <Card className="shadow-none py-0"><CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader><TableRow><TableHead className="pl-4 w-12">#</TableHead><TableHead>{t('jornada.ranking.pessoa')}</TableHead><TableHead>{t('jornada.ranking.area')}</TableHead><TableHead className="hidden sm:table-cell">{t('jornada.ranking.alcancouEm')}</TableHead><TableHead className="text-right pr-4">{t('jornada.ranking.nota')}</TableHead></TableRow></TableHeader>
              <TableBody>
                {d.pessoas.length === 0 && <TableRow><TableCell colSpan={5} className="pl-4 text-muted-foreground">{d.abre && !d.encerrado ? t('jornada.rk.abre', { data: fmtData(d.abre) }) : t('jornada.ranking.vazio')}</TableCell></TableRow>}
                {d.pessoas.map((p) => (<Fragment key={`${p.posicao}-${p.nome}`}>
                  {p.posicao === d.premiados + 1 && <TableRow className="hover:bg-transparent"><TableCell colSpan={5} className="py-1 pl-4 text-[11px] font-semibold uppercase tracking-wide text-[var(--brand)]">▲ {t('jornada.rk.linha10')}</TableCell></TableRow>}
                  {p.posicao === d.camisetas + 1 && <TableRow className="hover:bg-transparent"><TableCell colSpan={5} className="py-1 pl-4 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">▲ {t('jornada.rk.linha200')}</TableCell></TableRow>}
                  <TableRow className={`${p.eu ? 'bg-[var(--brand-soft)]' : p.posicao <= d.premiados ? 'bg-[var(--brand-soft)]/30' : ''}`}>
                    <TableCell className="pl-4 tnum font-medium">{p.posicao}{p.posicao <= d.premiados && <Trophy className="ml-1 inline size-3.5 text-[var(--brand)]" />}</TableCell>
                    <TableCell>{p.nome}{p.eu && <span className="ml-1.5 rounded-full bg-[var(--brand)] px-1.5 py-0.5 text-[10px] font-semibold text-white">{t('jornada.rk.voce')}</span>}{p.posicao <= d.camisetas && <Shirt role="img" className="ml-1.5 inline size-3.5 text-muted-foreground" aria-label={t('jornada.premios.camiseta')} />}{fmtAlcancou(p.alcancadoEm) && <div className="text-xs text-muted-foreground tnum sm:hidden">{t('jornada.ranking.alcancouEm')} {fmtAlcancou(p.alcancadoEm)}</div>}</TableCell><TableCell className="text-muted-foreground">{p.area}</TableCell><TableCell className="hidden sm:table-cell text-muted-foreground tnum">{fmtAlcancou(p.alcancadoEm) || '–'}</TableCell><TableCell className="text-right pr-4 tnum font-semibold">{p.nota}</TableCell>
                  </TableRow>
                </Fragment>))}
              </TableBody>
            </Table>
          </CardContent></Card>
          {d.eu && d.eu.posicao > d.camisetas && (
            <Alert><AlertDescription className="flex flex-wrap items-center gap-2">{t('jornada.rk.fora')}
              <Button size="sm" variant="outline" className="gap-1.5" asChild><Link to="/dados?aba=casos"><Rocket className="size-3.5" />{t('jornada.rk.levar')}</Link></Button></AlertDescription></Alert>
          )}
          <p className="text-xs text-muted-foreground">{t('jornada.ranking.desempate')}</p>
          <p className="text-xs text-muted-foreground">{d.encerrado ? t('jornada.ranking.final') : t('jornada.ranking.provisorio', { data: fmtData(d.fecha) })}</p>
        </>
      )}
    </div>
  );
}

/** "Seus dados" journey: how it works, prizes, rules, regulation and FAQ of the two phases. */
export function SobreJornada() {
  const { t } = useIdioma();
  const { me } = useMe();
  const s = (k: string) => t(`jornada.sobre.${k}`);
  const passos = [
    { icon: MessageSquareText, titulo: s('p1t'), texto: s('p1') }, { icon: Upload, titulo: s('p2t'), texto: s('p2') },
    { icon: ClipboardCheck, titulo: s('p3t'), texto: s('p3') }, { icon: Mic, titulo: s('p4t'), texto: s('p4') },
  ];
  // Coming from the prizes tile of the home page (#premios): scroll to the prizes.
  useEffect(() => { const h = window.location.hash.slice(1); if (h === 'premios' || h === 'faq') setTimeout(() => document.getElementById(h)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300); }, []);
  const faq = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ p: s(`faq${i}p`), r: s(`faq${i}r`) }));
  const regulamento = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => s(`reg${i}`));
  return (
    <div className="space-y-8">
      <PageHeader eyebrow={t('jornada.eyebrow', { empresa: me?.empresaCurta ?? '' })} title={s('titulo')} description={s('objetivo')}
        actions={<Button asChild><Link to={'/' + hojeParam()}>{s('comecar')}</Link></Button>} />
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {passos.map((p) => (
          <Card key={p.titulo} className="shadow-none py-0 gap-0"><CardContent className="px-4 py-4 space-y-1.5">
            <p.icon className="size-5 text-[var(--brand)]" /><div className="font-medium">{p.titulo}</div><p className="text-sm text-muted-foreground leading-snug">{p.texto}</p>
          </CardContent></Card>
        ))}
      </section>
      <ProgramaEmpresa />
      <section id="premios" className="space-y-3 scroll-mt-20">
        <h2 className="font-display text-lg">{t('jornada.premios.titulo')}</h2>
        <PremiosJornada />
        <p className="text-sm text-muted-foreground">{s('premiosLinha')}</p>
      </section>
      <section className="space-y-2"><h2 className="font-display text-lg">{s('regulamentoT')}</h2>
        <ol className="list-decimal pl-6 space-y-1.5 text-sm">{regulamento.map((r) => <li key={r}>{r}</li>)}</ol></section>
      <section id="faq" className="space-y-2 scroll-mt-20"><h2 className="font-display text-lg">{s('faqT')}</h2>
        <div className="space-y-2">{faq.map((f) => (
          <details key={f.p} className="rounded-lg border bg-card px-4 py-3 text-sm"><summary className="cursor-pointer font-medium">{f.p}</summary><p className="mt-2 text-muted-foreground leading-relaxed">{f.r}</p></details>
        ))}</div></section>
      <Card className="py-0 gap-0 shadow-none"><CardContent className="flex flex-wrap items-center gap-3 px-5 py-4 text-sm">
        <MessageSquareText className="size-5 text-[var(--brand)]" />
        <div className="min-w-0 flex-1"><div className="font-medium">{s('duvidaT')}</div><p className="text-muted-foreground">{s('duvida')}{me?.embaixadores?.length ? ` ${me.embaixadores.join(', ')}.` : ''}</p></div>
        <Button asChild variant="outline"><Link to={'/' + hojeParam()}>{s('duvidaBotao')}</Link></Button>
      </CardContent></Card>
    </div>
  );
}
