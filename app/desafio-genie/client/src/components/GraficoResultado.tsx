import { useMemo, useState } from 'react';
import { BarChart, Button, Card, CardContent, LineChart } from '@databricks/appkit-ui/react';
import { datasLegiveis, ordenarPeriodos, planoGrafico, rotuloSeguro } from '../../../shared/ontologia';
import { localeAtual, useIdioma } from '../i18n';

interface Statement { manifest: { schema: { columns: { name: string; type_name: string }[] } }; result: { data_array: (string | null)[][] } }
interface Props { titulo: string; sql: string; statement: Statement | null; total: number; truncado: boolean }

const legivel = (c: string) => c.replace(/_/g, ' ');

/**
 * One Genie One query result: chart with ONE measure at a time (counts and percentages never share an axis), the table and
 * the SQL. The default measure is the percentage when there is one; the chips switch it.
 */
export function GraficoResultado({ titulo, sql, statement, total, truncado }: Props) {
  const { t } = useIdioma();
  const cols = statement?.manifest.schema.columns ?? [];
  const linhas = statement?.result.data_array ?? [];
  const plano = useMemo(() => planoGrafico(cols, linhas.length, linhas), [cols, linhas]);
  const [metrica, setMetrica] = useState<string | null>(null);
  const [vista, setVista] = useState<'grafico' | 'tabela' | 'sql' | null>(null);
  const m = metrica ?? plano.metrica;
  const v = vista ?? (statement ? (plano.tipo === 'tabela' ? 'tabela' : 'grafico') : 'sql');
  const fmt = useMemo(() => new Intl.NumberFormat(localeAtual(), { maximumFractionDigits: 2 }), []);

  // Rows for the chart: one per category; with a series column (e.g. segmento), one key per series value (grouped bars).
  // The chart library title-cases names and breaks accented words ("MineraçãO"), so the axis keys are invisible (the caption
  // below says what is drawn) and series keys drop accents. X = zero-width key, single measure = two zero-width chars.
  const KX = '\u200b'; const KY = '\u200b\u200b';
  const { dados, chaves } = useMemo(() => {
    if (!plano.x || !m) return { dados: [] as Record<string, string | number>[], chaves: [] as string[] };
    const itens = plano.totais.length ? linhas.filter((_, i) => !plano.totais.includes(i)) : linhas;
    const ix = cols.findIndex((c) => c.name === plano.x); const im = cols.findIndex((c) => c.name === m);
    const rotulo = (r: (string | null)[]) => (plano.tipo === 'linha' ? String(r[ix] ?? '').slice(0, 10) : String(r[ix] ?? ''));
    if (plano.serie) {
      const is = cols.findIndex((c) => c.name === plano.serie);
      const por = new Map<string, Record<string, string | number>>(); const series: string[] = [];
      const fora = new Set(plano.foraDeEscala ?? []);
      for (const r of itens) {
        if (fora.has(String(r[is] ?? ''))) continue;
        const k = rotulo(r); const sv = rotuloSeguro(String(r[is] ?? '')) || '-';
        if (!series.includes(sv)) series.push(sv);
        const o = por.get(k) ?? { [KX]: k };
        o[sv] = Number(r[im] ?? 0); por.set(k, o);
      }
      return { dados: ordenarPeriodos([...por.values()], (o) => String(o[KX])), chaves: series };
    }
    const out = itens.map((r) => ({ [KX]: rotulo(r), [KY]: Number(r[im] ?? 0) }));
    // A numeric axis (e.g. qtd_tabelas) in numeric order, with grouped thousands.
    if (plano.xNumerico) return { dados: out.sort((a, b) => Number(a[KX]) - Number(b[KX])).map((o) => ({ ...o, [KX]: fmt.format(Number(o[KX])) })), chaves: [KY] };
    // Periods in calendar order (1T25, 3T25, 4T25...); other categories from the largest value.
    const ord = plano.sequencial ? ordenarPeriodos(out, (o) => String(o[KX])) : plano.tipo === 'barra' ? out.sort((a, b) => Number(b[KY]) - Number(a[KY])) : out.sort((a, b) => String(a[KX]).localeCompare(String(b[KX])));
    return { dados: ord, chaves: [KY] };
  }, [cols, linhas, plano, m, fmt]);
  const deitado = plano.tipo === 'barra' && !plano.sequencial && (dados.length > 6 || dados.some((d) => String(d[KX]).length > 12));
  // Horizontal bars draw the first category at the bottom: reverse, so the largest value is on top.
  const barras = deitado ? [...dados].reverse() : dados;
  // Date columns for people (2026-09-01T00:00:00.000Z → 09/2026), computed once per result.
  const visiveis = useMemo(() => { const cs = cols.map((_, i) => datasLegiveis(linhas.slice(0, 200).map((r) => r[i] ?? null), localeAtual())); return linhas.slice(0, 200).map((_, j) => cs.map((c) => c[j])); }, [cols, linhas]);
  const numerica = (i: number) => /^(TINYINT|SMALLINT|INT|INTEGER|BIGINT|LONG|SHORT|BYTE|FLOAT|DOUBLE|REAL|DECIMAL|NUMERIC)$/.test(cols[i]?.type_name ?? '');

  const aba = (k: 'grafico' | 'tabela' | 'sql', rotulo: string, ok = true) => ok && (
    <Button key={k} size="sm" variant={v === k ? 'secondary' : 'ghost'} className="h-7 px-2.5 text-xs" onClick={() => setVista(k)}>{rotulo}</Button>
  );
  return (
    <Card className="shadow-none py-0 gap-0"><CardContent className="px-4 py-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{titulo}{statement ? ` · ${(total || linhas.length) === 1 ? t('dados.chat.linha1') : t('dados.chat.linhas', { n: total || linhas.length })}` : ''}</span>
        <div className="flex gap-1">
          {aba('grafico', t('dados.chat.grafico'), Boolean(statement) && plano.tipo !== 'tabela')}
          {aba('tabela', t('dados.chat.tabela'), Boolean(statement))}
          {aba('sql', 'SQL')}
        </div>
      </div>
      {!statement && v !== 'sql' && <p className="text-xs text-muted-foreground">{t('dados.chat.carregandoResultado')}</p>}
      {statement && v === 'grafico' && plano.tipo !== 'tabela' && m && (
        <div className="space-y-2">
          {plano.metricas.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">{t('dados.chat.metrica')}:</span>
              {plano.metricas.map((x) => (
                <Button key={x} size="sm" variant={x === m ? 'default' : 'outline'} className="h-6 px-2 text-xs" onClick={() => setMetrica(x)}>{legivel(x)}</Button>
              ))}
            </div>
          )}
          <div className="text-xs text-muted-foreground">{legivel(m)} · {t('dados.chat.por')} {legivel(plano.x!)}{plano.serie ? ` · ${legivel(plano.serie)}` : ''}{plano.totais.length ? ` · ${t('dados.chat.semTotais')}` : ''}</div>
          {(plano.unidades || plano.foraDeEscala) && <p className="text-xs text-muted-foreground">{plano.unidades ? t('dados.chat.unidades', { lista: plano.unidades.join(', ') }) : t('dados.chat.foraEscala', { lista: (plano.foraDeEscala ?? []).join(', ') })}</p>}
          {plano.tipo === 'linha'
            ? <LineChart data={dados} xKey={KX} yKey={chaves.length > 1 ? chaves : KY} height={260} showLegend={chaves.length > 1} showSymbol valueFormatter={(x) => fmt.format(Number(x))} ariaLabel={`${legivel(m)} × ${legivel(plano.x!)}`} />
            : <BarChart data={barras} xKey={KX} yKey={chaves.length > 1 ? chaves : KY} height={deitado ? Math.max(200, 28 * dados.length + 60) : 260} orientation={deitado ? 'horizontal' : 'vertical'}
                showLegend={chaves.length > 1} valueFormatter={(x) => fmt.format(Number(x))} ariaLabel={`${legivel(m)} × ${legivel(plano.x!)}`} />}
        </div>
      )}
      {statement && v === 'tabela' && plano.tipo === 'tabela' && plano.unidades && <p className="text-xs text-muted-foreground">{t('dados.chat.unidadesTabela', { lista: plano.unidades.join(', ') })}</p>}
      {statement && v === 'tabela' && (
        <div className="max-h-72 overflow-auto rounded border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-muted"><tr>{cols.map((c, i) => <th key={c.name} className={`px-2 py-1.5 font-medium ${numerica(i) ? 'text-right' : 'text-left'}`}>{legivel(c.name)}</th>)}</tr></thead>
            <tbody>{visiveis.map((r, j) => (
              // eslint-disable-next-line react/no-array-index-key -- result rows have no id
              <tr key={j} className="border-t">{r.map((x, i) => <td key={cols[i]?.name ?? i} className={`px-2 py-1 ${numerica(i) ? 'text-right tnum' : ''}`}>{x === null ? '' : numerica(i) && x !== '' && !Number.isNaN(Number(x)) ? fmt.format(Number(x)) : x}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {v === 'sql' && <pre className="max-h-72 overflow-auto rounded bg-muted p-2 text-[11px] whitespace-pre-wrap break-all">{sql}</pre>}
      {statement && truncado && <p className="text-xs text-muted-foreground">{t('dados.chat.resultadoTruncado', { n: total })}</p>}
    </CardContent></Card>
  );
}
