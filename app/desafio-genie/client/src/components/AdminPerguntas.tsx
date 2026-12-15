import { useEffect, useState } from 'react';
import { Card, CardContent, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@databricks/appkit-ui/react';
import { MessageCircleQuestion } from 'lucide-react';
import { getJson } from '../api';
import { Kpi, LoadError } from './ui';
import { nomeMes, pct, PerguntasAppSchema, type PerguntasApp } from '../lib/perguntasSchemas';

const hojeSim = new URLSearchParams(window.location.search).get('hoje') ?? '';

/** Ambassadors: questions asked in the app this month, their quality score and the quality by area (no names). */
export function AdminPerguntas({ mes }: { mes: string }) {
  const [d, setD] = useState<PerguntasApp | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams({ ...(mes ? { mes } : {}), ...(hojeSim ? { hoje: hojeSim } : {}) });
    getJson(`/api/admin/perguntas-custo?${q.toString()}`, PerguntasAppSchema).then((x) => { setD(x); setErro(null); }).catch((e: Error) => setErro(e.message));
  }, [mes]);

  if (erro) return <LoadError what={`Não foi possível carregar as perguntas do app: ${erro}`} />;
  if (!d) return <Skeleton className="h-48 w-full" />;

  return (
    <Card className="shadow-none py-0"><CardContent className="p-4 sm:p-5 space-y-4">
      <div className="flex items-center gap-2"><MessageCircleQuestion className="size-4 text-[var(--brand)]" /><span className="font-display text-lg">Perguntas no app em {nomeMes(d.mes)}</span></div>
      <p className="text-sm text-muted-foreground">Perguntas feitas no chat do app e a nota de qualidade de cada uma (período, métrica, recorte e foco). Perguntas no Genie One não entram aqui.</p>
      {d.perguntas === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">Ainda sem perguntas no app neste mês.</p> : (
        <>
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-3">
            <Kpi label="Perguntas" value={String(d.perguntas)} note={`${d.sobreDados} sobre os dados`} />
            <Kpi label="Nota média" value={d.notaMedia == null ? '–' : d.notaMedia.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} unit="de 4" />
            <Kpi accent label="Perguntas completas" value={pct(d.completas, d.sobreDados)} note={`${d.completas} de ${d.sobreDados}`} />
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
        </>
      )}
    </CardContent></Card>
  );
}
