import { useEffect, useState } from 'react';
import { Card, CardContent, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@databricks/appkit-ui/react';
import { MessageCircleQuestion } from 'lucide-react';
import { getJson } from '../api';
import { NotaPontos } from './BoasPerguntas';
import { Kpi, LoadError } from './ui';
import { formatarCusto, OPCOES_PADRAO, seg } from '../lib/custo';
import { useMe } from '../lib/me';
import { nomeMes, pct, PerguntasCustoSchema, type PerguntasCusto } from '../lib/perguntasSchemas';

const hojeSim = new URLSearchParams(window.location.search).get('hoje') ?? '';

/**
 * Ambassadors, Perfis e custo tab: questions asked in the app this month, the cost of each one and their quality.
 * The most expensive questions show the area only (no names): they are for coaching, not for exposing people.
 */
export function AdminPerguntas({ mes }: { mes: string }) {
  const { me } = useMe();
  const op = me?.perguntas ?? OPCOES_PADRAO;
  const [d, setD] = useState<PerguntasCusto | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams({ ...(mes ? { mes } : {}), ...(hojeSim ? { hoje: hojeSim } : {}) });
    getJson(`/api/admin/perguntas-custo?${q.toString()}`, PerguntasCustoSchema).then((x) => { setD(x); setErro(null); }).catch((e: Error) => setErro(e.message));
  }, [mes]);
  const usd = (v: number) => formatarCusto(v, op);

  if (erro) return <LoadError what={`Não foi possível carregar as perguntas do app: ${erro}`} />;
  if (!d) return <Skeleton className="h-48 w-full" />;
  const maxFaixa = Math.max(1, ...d.distribuicao.map((f) => f.perguntas));

  return (
    <Card className="shadow-none py-0"><CardContent className="p-4 sm:p-5 space-y-4">
      <div className="flex items-center gap-2"><MessageCircleQuestion className="size-4 text-[var(--brand)]" /><span className="font-display text-lg">Perguntas no app em {nomeMes(d.mes)}</span></div>
      <p className="text-sm text-muted-foreground">Custo estimado de cada pergunta feita no chat do app, medido logo depois da resposta, e a nota de qualidade (período, métrica, recorte e foco). Perguntas no Genie One não entram aqui.</p>
      <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        Por que o valor é menor que o custo de warehouse acima? Acima está todo o uso do Genie no mês (app e Genie One), com o tempo em que o warehouse fica ligado sem consultas rateado entre as pessoas. Aqui está só o tempo das consultas das perguntas feitas no app. A diferença mostra o peso do tempo ocioso: um warehouse menor ou com desligamento automático mais curto reduz o custo por pergunta.
      </p>
      {d.perguntas === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">Ainda sem perguntas no app neste mês.</p> : (
        <>
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            <Kpi label="Perguntas" value={String(d.perguntas)} note={`${d.sobreDados} sobre os dados`} />
            <Kpi label="Custo estimado" value={usd(d.usd)} note={`${d.medidas} medidas · média ${d.medidas ? usd(d.usd / d.medidas) : '–'}`} />
            <Kpi label="Nota média" value={d.notaMedia == null ? '–' : d.notaMedia.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} unit="de 4" />
            <Kpi accent label="Perguntas completas" value={pct(d.completas, d.sobreDados)} note={`${d.completas} de ${d.sobreDados}`} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-medium">Distribuição do custo por pergunta</p>
              <div className="space-y-1.5">
                {d.distribuicao.map((f) => (
                  <div key={f.faixa} className="grid grid-cols-[9rem_1fr_2.5rem] items-center gap-2 text-xs">
                    <span className="text-muted-foreground">{f.faixa}</span>
                    <div className="h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${(f.perguntas / maxFaixa) * 100}%` }} /></div>
                    <span className="text-right tnum">{f.perguntas}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Faixas em dólar, pelo preço de lista do warehouse.</p>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">Qualidade por área</p>
              <Table>
                <TableHeader><TableRow><TableHead>Área</TableHead><TableHead className="text-right">Perguntas</TableHead><TableHead className="text-right">Nota média</TableHead><TableHead className="text-right">Completas</TableHead></TableRow></TableHeader>
                <TableBody>{d.areas.map((a) => (
                  <TableRow key={a.area}>
                    <TableCell>{a.area}</TableCell><TableCell className="text-right tnum">{a.perguntas}</TableCell>
                    <TableCell className="text-right tnum">{a.notaMedia == null ? '–' : a.notaMedia.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</TableCell>
                    <TableCell className="text-right tnum">{pct(a.completas, a.sobreDados)}</TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">As 10 perguntas mais caras do mês</p>
            <Table>
              <TableHeader><TableRow><TableHead>Pergunta</TableHead><TableHead>Área</TableHead><TableHead className="text-right">Tempo</TableHead><TableHead className="text-right">Custo</TableHead><TableHead className="text-right">Nota</TableHead></TableRow></TableHeader>
              <TableBody>{d.caras.map((p) => (
                <TableRow key={`${p.usd}-${p.tempoMs}-${p.pergunta}`}>
                  <TableCell className="max-w-md whitespace-normal">{p.pergunta}</TableCell><TableCell>{p.area}</TableCell>
                  <TableCell className="text-right tnum">{seg(p.tempoMs)}</TableCell><TableCell className="text-right tnum">{usd(p.usd)}</TableCell>
                  <TableCell className="text-right">{p.nota == null ? <span className="text-xs text-muted-foreground">programa</span> : <NotaPontos nota={p.nota} />}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
            <p className="mt-2 text-xs text-muted-foreground">Sem nomes, só a área. Uma pergunta cara e vaga é a melhor candidata a uma conversa sobre boas práticas, ou a virar um painel.</p>
          </div>
        </>
      )}
    </CardContent></Card>
  );
}
