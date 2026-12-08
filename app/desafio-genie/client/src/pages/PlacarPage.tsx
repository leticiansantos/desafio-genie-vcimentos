import { useCallback, useEffect, useState } from 'react';
import {
  Card, CardContent, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Tabs, TabsContent, TabsList, TabsTrigger,
} from '@databricks/appkit-ui/react';
import { Crown, Medal } from 'lucide-react';
import { getJson, PlacarSchema, type Placar } from '../api';
import { LoadError, PageHeader, PersonMark } from '../components/ui';
import { localeAtual, useIdioma } from '../i18n';
import { fmtAlcancou } from '../lib/tempo';

type Pessoa = Placar['pessoas'][number];

/** Top three on a podium: 2nd, 1st, 3rd, with the first one taller. */
function Podium({ pessoas }: { pessoas: Pessoa[] }) {
  const { t } = useIdioma();
  const ordem = [pessoas[1], pessoas[0], pessoas[2]];
  const altura = ['h-20', 'h-28', 'h-14'];
  return (
    <div className="grid grid-cols-3 items-end gap-2 sm:gap-4 max-w-xl mx-auto">
      {ordem.map((p, i) => (
        <div key={p ? p.posicao : `vazio-${i}`} className="flex flex-col items-center text-center min-w-0">
          {p ? (
            <>
              <div className="relative">
                {p.posicao === 1 && <Crown className="absolute -top-5 left-1/2 -translate-x-1/2 size-5 text-[var(--warn)]" />}
                <PersonMark name={p.nome} size={p.posicao === 1 ? 52 : 42} />
              </div>
              <div className={`mt-2 text-sm font-medium truncate max-w-full ${p.eu ? 'text-[var(--brand)]' : ''}`}>{p.nome.split(' ')[0]}{p.eu ? ` ${t('ranking.voce')}` : ''}</div>
              <div className="text-xs text-muted-foreground truncate max-w-full">{p.area}</div>
              <div className="text-sm font-semibold tnum">{p.pontos} {t('ranking.pts')}</div>
            </>
          ) : <div className="text-xs text-muted-foreground mb-2">{t('ranking.vagaAberta')}</div>}
          <div className={`mt-2 w-full rounded-t-lg ${altura[i]} ${i === 1 ? 'bg-[var(--cliente)] text-white' : 'bg-muted text-muted-foreground'} flex items-start justify-center pt-2 font-display text-xl tnum`}>
            {i === 1 ? 1 : i === 0 ? 2 : 3}
          </div>
        </div>
      ))}
    </div>
  );
}

export function PlacarPage({ embutido = false }: { embutido?: boolean }) {
  const { t } = useIdioma();
  const [d, setD] = useState<Placar | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [quando, setQuando] = useState('');
  const carregar = useCallback(() => {
    getJson('/api/placar', PlacarSchema).then((x) => { setD(x); setErro(null); setQuando(new Date().toLocaleString(localeAtual(), { dateStyle: 'short', timeStyle: 'short' })); }).catch((e: Error) => setErro(e.message));
  }, []);
  const { idioma } = useIdioma();
  // Texts come from the server in the page language: load again when it changes.
  useEffect(() => { carregar(); }, [carregar, idioma]);

  if (erro) return <LoadError what={t('ranking.erroPlacar', { error: erro })} onRetry={carregar} />;
  if (!d) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-48 w-full" /><Skeleton className="h-64 w-full" /></div>;

  const falta = d.eu && d.eu.acima !== null ? d.eu.acima - d.eu.pontos + 1 : null;
  const participantes = `${d.total} ${t(d.total === 1 ? 'ranking.participanteUnico' : 'ranking.participantesVarios')}`;
  const resumo = t('ranking.resumoPlacar', { count: participantes, when: quando });
  return (
    <div className="space-y-6">
      {embutido
        ? <p className="text-sm text-muted-foreground">{resumo}</p>
        : <PageHeader eyebrow={t('ranking.eyebrow')} title={t('ranking.placarTitulo')} description={resumo} />}

      {d.total === 0 ? (
        <Card className="shadow-none"><CardContent className="py-14 text-center">
          <Medal className="size-8 mx-auto text-[var(--cliente)]" />
          <div className="font-display text-xl mt-2">{t('ranking.placarVazio')}</div>
          <p className="text-sm text-muted-foreground mt-1">{t('ranking.placarVazioTexto')}</p>
        </CardContent></Card>
      ) : (
        <>
          <Card className="shadow-none"><CardContent className="pt-10 pb-0 px-4">
            <Podium pessoas={d.pessoas} />
          </CardContent></Card>

          {d.eu && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--brand)] bg-[var(--brand-soft)] px-4 py-3 text-sm">
              <span><span className="font-semibold tnum">{t('ranking.posicaoEu', { n: d.eu.posicao })}</span> {t('ranking.com')} <span className="font-semibold tnum">{t('ranking.pontosEu', { n: d.eu.pontos })}</span></span>
              <span className="text-muted-foreground">{falta !== null ? t('ranking.faltam', { n: falta }) : t('ranking.naLideranca')}</span>
            </div>
          )}

          <Tabs defaultValue="pessoas">
            <TabsList><TabsTrigger value="pessoas">{t('ranking.pessoas')}</TabsTrigger><TabsTrigger value="areas">{t('ranking.areas')}</TabsTrigger></TabsList>
            <TabsContent value="pessoas">
              <Card className="shadow-none py-0"><CardContent className="p-0">
                <Table>
                  <TableHeader><TableRow><TableHead className="w-14 pl-4">#</TableHead><TableHead>{t('ranking.nome')}</TableHead><TableHead className="hidden sm:table-cell">{t('ranking.area')}</TableHead><TableHead className="hidden sm:table-cell">{t('ranking.alcancouEm')}</TableHead><TableHead className="text-right pr-4">{t('ranking.pontos')}</TableHead></TableRow></TableHeader>
                  <TableBody>{d.pessoas.map((p) => (
                    <TableRow key={p.posicao} className={p.eu ? 'bg-[var(--brand-soft)] hover:bg-[var(--brand-soft)]' : ''}>
                      <TableCell className="pl-4 tnum text-muted-foreground">{p.posicao}</TableCell>
                      <TableCell><div className="flex items-center gap-2.5 min-w-0"><PersonMark name={p.nome} size={28} />
                        <div className="min-w-0"><div className="font-medium truncate">{p.nome}{p.eu ? ` ${t('ranking.voce')}` : ''}</div><div className="text-xs text-muted-foreground sm:hidden truncate">{p.area}</div>{fmtAlcancou(p.alcancadoEm) && <div className="text-xs text-muted-foreground sm:hidden tnum">{t('ranking.alcancouEm')} {fmtAlcancou(p.alcancadoEm)}</div>}</div></div></TableCell>
                      <TableCell className="hidden sm:table-cell text-muted-foreground">{p.area}</TableCell>
                      <TableCell className="hidden sm:table-cell text-muted-foreground tnum">{fmtAlcancou(p.alcancadoEm) || '–'}</TableCell>
                      <TableCell className="text-right pr-4 font-semibold tnum">{p.pontos}</TableCell>
                    </TableRow>
                  ))}</TableBody>
                </Table>
              </CardContent></Card>
              <p className="text-xs text-muted-foreground mt-2">{t('ranking.desempate')}</p>
              {d.total > d.pessoas.length && <p className="text-xs text-muted-foreground mt-2">{t('ranking.mostrando', { total: d.total })}</p>}
            </TabsContent>
            <TabsContent value="areas">
              <div className="grid gap-3 sm:grid-cols-2">
                {d.areas.map((a, i) => {
                  const max = d.areas[0]?.pontos || 1;
                  return (
                    <Card key={a.area} className="shadow-none py-0"><CardContent className="p-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="font-medium truncate"><span className="text-muted-foreground tnum mr-1.5">{i + 1}.</span>{a.area}</div>
                        <div className="font-semibold tnum">{a.pontos} {t('ranking.pts')}</div>
                      </div>
                      <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-[var(--cliente)]" style={{ width: `${(a.pontos / max) * 100}%` }} /></div>
                      <div className="mt-1.5 text-xs text-muted-foreground tnum">{a.pessoas} {t(a.pessoas === 1 ? 'ranking.pessoaUnica' : 'ranking.pessoasVarias')} · {t('ranking.mediaPontos', { avg: a.media })}</div>
                    </CardContent></Card>
                  );
                })}
              </div>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
