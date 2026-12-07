import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { Card, CardContent, Input, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@databricks/appkit-ui/react';
import { getJson } from '../api';
import { LoadError } from './ui';
import { t as tr } from '../i18n';

const Schema = z.object({ perguntas: z.array(z.object({ quando: z.string(), email: z.string(), nome: z.string(), area: z.string(), onde: z.string(), usou: z.string(), pergunta: z.string() })) });
const ONDE = (agente: string): Record<string, string> => ({ genie_one: 'Genie One', chat: `${agente} · Chat`, agente: `${agente} · Agente` });
const USOU: Record<string, string> = { dados: 'dados da área', planilha: 'planilha', sharepoint: 'SharePoint ou Drive', outros: 'sem tabela' };

/** Ambassadors, Perguntas tab of the "Seus dados" journey: what each area asks, where, and what the answer used (last 500). */
export function AdminPerguntasJornada() {
  const agente = tr('{{agente}}');
  const [d, setD] = useState<z.infer<typeof Schema>['perguntas'] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [area, setArea] = useState('');
  const [onde, setOnde] = useState('');
  const [busca, setBusca] = useState('');
  useEffect(() => { getJson('/api/jornada/perguntas', Schema).then((x) => setD(x.perguntas)).catch((e: Error) => setErro(e.message)); }, []);
  const areas = useMemo(() => [...new Set((d ?? []).map((x) => x.area).filter(Boolean))].sort(), [d]);
  if (erro) return <LoadError what={`Não foi possível carregar as perguntas: ${erro}`} />;
  if (!d) return <Skeleton className="h-48 w-full" />;
  const b = busca.trim().toLowerCase();
  const lista = d.filter((x) => (!area || x.area === area) && (!onde || x.onde === onde) && (!b || `${x.pergunta} ${x.nome}`.toLowerCase().includes(b)));
  const sel = 'h-9 rounded-md border bg-card px-2 text-sm';
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input className="max-w-xs" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar na pergunta ou no nome" />
        <select className={sel} value={area} onChange={(e) => setArea(e.target.value)} aria-label="Área"><option value="">Todas as áreas</option>{areas.map((a) => <option key={a} value={a}>{a}</option>)}</select>
        <select className={sel} value={onde} onChange={(e) => setOnde(e.target.value)} aria-label="Onde"><option value="">Todos os chats</option>{Object.entries(ONDE(agente)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <span className="text-xs text-muted-foreground">{lista.length} de {d.length} perguntas (as 500 mais recentes)</span>
      </div>
      <Card className="shadow-none py-0"><CardContent className="p-0 overflow-x-auto">
        <Table><TableHeader><TableRow><TableHead className="pl-4">Quando</TableHead><TableHead>Pessoa</TableHead><TableHead>Onde</TableHead><TableHead>Usou</TableHead><TableHead className="pr-4">Pergunta</TableHead></TableRow></TableHeader>
          <TableBody>{lista.map((x) => (
            <TableRow key={`${x.quando}-${x.email}-${x.pergunta.slice(0, 20)}`}>
              <TableCell className="pl-4 whitespace-nowrap text-xs text-muted-foreground">{new Date(x.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</TableCell>
              <TableCell>{x.nome}<div className="text-xs text-muted-foreground">{x.area}</div></TableCell>
              <TableCell className="whitespace-nowrap text-xs">{ONDE(agente)[x.onde] ?? x.onde}</TableCell>
              <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{USOU[x.usou] ?? x.usou}</TableCell>
              <TableCell className="pr-4 text-sm">{x.pergunta}</TableCell>
            </TableRow>
          ))}</TableBody></Table>
        {lista.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma pergunta com esses filtros.</p>}
      </CardContent></Card>
      <p className="text-xs text-muted-foreground">Use para ver o que cada área pergunta e planejar os treinamentos. Os nomes são só para os embaixadores.</p>
    </div>
  );
}
