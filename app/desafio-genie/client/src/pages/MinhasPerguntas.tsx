import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Card, CardContent, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton } from '@databricks/appkit-ui/react';
import { getJson, hojeParam } from '../api';
import { NotaPontos } from '../components/BoasPerguntas';
import { Kpi, LoadError, PageHeader } from '../components/ui';
import { useMe } from '../lib/me';
import { MinhasPerguntasSchema, nomeMes, pct, ultimosMeses, type MinhasPerguntas } from '../lib/perguntasSchemas';
import { localeAtual, useIdioma } from '../i18n';

const quando = (iso: string) => new Date(iso).toLocaleString(localeAtual(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** "Minhas perguntas": private history of the questions asked in the app, with the quality score. */
export function MinhasPerguntasPage() {
  const { t } = useIdioma();
  const { me } = useMe();
  const [mes, setMes] = useState('');
  const [d, setD] = useState<MinhasPerguntas | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const carregar = useCallback((m: string) => {
    const q = new URLSearchParams(hojeParam().slice(1)); if (m) q.set('mes', m);
    getJson(`/api/minhas-perguntas?${q.toString()}`, MinhasPerguntasSchema).then((x) => { setD(x); setMes(x.mes); setErro(null); }).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(() => carregar(''), [carregar]);
  const faltaRotulo: Record<string, string> = {
    periodo: t('minhas.falta.periodo'), metrica: t('minhas.falta.metrica'), recorte: t('minhas.falta.recorte'), foco: t('minhas.falta.foco'),
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('minhas.eyebrow')} title={t('minhas.titulo')}
        description={t('minhas.descricao')}
        actions={me && (
          <Select value={mes || undefined} onValueChange={(m) => { setD(null); carregar(m); }}>
            <SelectTrigger className="w-48"><SelectValue placeholder={t('minhas.mes')} /></SelectTrigger>
            <SelectContent>{ultimosMeses(me.hoje).map((m) => <SelectItem key={m} value={m}>{nomeMes(m)}</SelectItem>)}</SelectContent>
          </Select>
        )} />
      {erro && <LoadError what={t('minhas.erroCarregar', { error: erro })} onRetry={() => carregar(mes)} />}
      {!d && !erro && <div className="grid gap-3 grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>}
      {d && (
        <>
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-3">
            <Kpi label={t('minhas.perguntasMes')} value={String(d.perguntas)} note={t('minhas.sobreDados', { n: d.sobreDados })} />
            <Kpi label={t('minhas.notaMedia')} value={d.notaMedia == null ? '–' : d.notaMedia.toLocaleString(localeAtual(), { maximumFractionDigits: 1 })} unit={t('minhas.deQuatro')} note={t('minhas.soDados')} />
            <Kpi accent label={t('minhas.completas')} value={pct(d.completas, d.sobreDados)} note={t('minhas.completasNota', { n: d.completas })} />
          </div>
          {d.lista.length === 0 ? (
            <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">
              {t('minhas.nenhumaPergunta')} {t('minhas.perguntePeloInicio')} <Link to={'/' + hojeParam()} className="font-medium text-[var(--brand)] hover:underline">{t('minhas.inicio')}</Link> {t('minhas.verNota')}
            </CardContent></Card>
          ) : (
            <Card className="py-0"><CardContent className="divide-y p-0">
              {d.lista.map((p) => {
                const falta = p.criterios ? Object.entries(p.criterios).filter(([, v]) => !v).map(([k]) => faltaRotulo[k] ?? k) : [];
                return (
                  <div key={p.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{p.pergunta}</p>
                      <p className="text-xs text-muted-foreground">
                        {quando(p.em)}
                        {p.nota == null ? ` ${t('minhas.sobrePrograma')}` : falta.length ? ` ${t('minhas.faltou', { items: falta.join(', ') })}` : ` ${t('minhas.completa')}`}
                      </p>
                    </div>
                    {p.nota != null && <div className="flex items-center text-xs tnum"><NotaPontos nota={p.nota} /></div>}
                  </div>
                );
              })}
            </CardContent></Card>
          )}
          <p className="text-xs text-muted-foreground">
            {t('minhas.rodape')}
            {d.mes !== mes ? '' : ` ${t('minhas.mesLabel', { month: nomeMes(d.mes) })}`} {t('minhas.dicas')} <Link to={'/aprenda' + hojeParam()} className="text-[var(--brand)] hover:underline">{t('minhas.linkAprenda')}</Link>.
          </p>
        </>
      )}
    </div>
  );
}
