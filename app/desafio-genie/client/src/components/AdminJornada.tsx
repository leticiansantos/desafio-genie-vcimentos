import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { Card, CardContent, Input, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@databricks/appkit-ui/react';
import { CheckCircle2, Circle, Download, Search } from 'lucide-react';
import { getJson, hojeParam } from '../api';
import { Kpi, LoadError } from './ui';
import { t as tr } from '../i18n';

const N = z.object({ cadastrados: z.number(), genieOne: z.number(), agente: z.number(), dados: z.number(), planilhas: z.number(), inscritos: z.number(), concluiram: z.number() });
const Pessoa = z.object({ email: z.string(), nome: z.string(), area: z.string(), genieOne: z.boolean(), agente: z.boolean(), dados: z.boolean(), planilha: z.boolean(),
  inscricao: z.boolean(), tema: z.string().nullable(), feitos: z.number(), perguntas: z.number() });
const Schema = z.object({ fase: z.string(), datas: z.object({ fase1Fim: z.string(), fase2Inicio: z.string(), fase2Fim: z.string() }),
  total: N, areas: z.array(N.extend({ area: z.string() })), pessoas: z.array(Pessoa), tamanhos: z.record(z.string(), z.number()),
  extras: z.object({ avaliados: z.number(), resultados: z.number(), interesse: z.number(), perguntas: z.object({ genieOne: z.number(), agente: z.number() }) }).default({ avaliados: 0, resultados: 0, interesse: 0, perguntas: { genieOne: 0, agente: 0 } }) });
type Andamento = z.infer<typeof Schema>;
const FASE: Record<string, string> = { fase1: 'Tarefa 1 aberta', intervalo: 'Entre a Tarefa 1 e a apresentação', fase2: 'Genie Ideia aberto', encerrado: 'Desafio encerrado' };
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '0%');
const fmt = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/');

function useAndamento() {
  const [d, setD] = useState<Andamento | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const carregar = () => { getJson('/api/jornada/andamento' + hojeParam(), Schema).then((x) => { setD(x); setErro(null); }).catch((e: Error) => setErro(e.message)); };
  useEffect(carregar, []);
  return { d, erro, carregar };
}

const Marca = ({ ok }: { ok: boolean }) => ok ? <CheckCircle2 className="inline size-4 text-[var(--ok)]" aria-label="feito" /> : <Circle className="inline size-4 text-muted-foreground/50" aria-label="falta" />;

/** Ambassadors, "Seus dados" journey: the 4 steps of phase 1 by area, the T-shirt sizes of the sign-ups and the downloads. Portuguese only. */
export function AdminJornada() {
  const agente = tr('{{agente}}');
  const { d, erro, carregar } = useAndamento();
  if (erro) return <LoadError what={erro} onRetry={carregar} />;
  if (!d) return <Skeleton className="h-80 w-full" />;
  const t = d.total;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{FASE[d.fase] ?? d.fase}. Fase 1 até {fmt(d.datas.fase1Fim)}; inscrição no Genie Ideia aberta desde já; Genie Ideia de {fmt(d.datas.fase2Inicio)} a {fmt(d.datas.fase2Fim)}.</p>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-6">
        <Kpi accent label="Cadastrados" value={String(t.cadastrados)} note="com área escolhida" />
        <Kpi label="1. Genie One" value={String(t.genieOne)} note={`${pct(t.genieOne, t.cadastrados)} dos cadastrados`} />
        <Kpi label={`2. ${agente}`} value={String(t.agente)} note={`${pct(t.agente, t.cadastrados)} dos cadastrados`} />
        <Kpi label="3. Seus dados" value={String(t.dados)} note={`achados ou planilha (${t.planilhas} com planilha)`} />
        <Kpi label="4. Inscritos" value={String(t.inscritos)} note={Object.keys(d.tamanhos).length ? `camisetas: ${Object.entries(d.tamanhos).map(([k, v]) => `${k} ${v}`).join(' · ')}` : 'nenhuma inscrição ainda'} />
        <Kpi label="Tarefa 1 completa" value={String(t.concluiram)} note={`${pct(t.concluiram, t.cadastrados)} fizeram os 4 passos`} />
      </div>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Kpi label="Ideias avaliadas" value={String(d.extras.avaliados)} note="pessoas com nota no ranking" />
        <Kpi label="Resultados contados" value={String(d.extras.resultados)} note="pesquisas da vitrine" />
        <Kpi label="Próxima rodada" value={String(d.extras.interesse)} note="interesses em novos workshops" />
        <Kpi label="Perguntas feitas" value={String(d.extras.perguntas.genieOne + d.extras.perguntas.agente)} note={`Genie One ${d.extras.perguntas.genieOne} · ${agente} ${d.extras.perguntas.agente}`} />
      </div>
      <div className="flex flex-wrap gap-2">
        <a href="/api/jornada/inscricoes.csv" className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-card px-3 text-sm hover:bg-muted"><Download className="size-4" />Inscrições no Genie Ideia e camisetas (CSV)</a>
        <a href="/api/dados/pesquisa.csv" className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-card px-3 text-sm hover:bg-muted"><Download className="size-4" />Resultados dos workshops e casos cadastrados (CSV)</a>
        <a href="/api/dados/interesse.csv" className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-card px-3 text-sm hover:bg-muted"><Download className="size-4" />Interesse na próxima rodada de workshops (CSV)</a>
      </div>
      <AvisarAtrasados d={d} />
      <p className="text-xs text-muted-foreground">Os CSVs têm nome e e-mail: só embaixadores baixam (o servidor recusa os demais). A camiseta vai para os 200 primeiros do ranking do Genie Ideia; o tamanho e a unidade vêm da inscrição.</p>
      <Card className="shadow-none py-0"><CardContent className="p-0 overflow-x-auto">
        <Table>
          <TableHeader><TableRow>
            <TableHead className="pl-4">Área</TableHead><TableHead className="text-right">Cadastrados</TableHead><TableHead className="text-right">Genie One</TableHead>
            <TableHead className="text-right">{agente}</TableHead><TableHead className="text-right">Seus dados</TableHead><TableHead className="text-right">Inscritos</TableHead>
            <TableHead className="text-right pr-4">Fase 1 completa</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {d.areas.length === 0 && <TableRow><TableCell colSpan={7} className="pl-4 text-muted-foreground">Ninguém se cadastrou ainda.</TableCell></TableRow>}
            {d.areas.map((a) => (
              <TableRow key={a.area}>
                <TableCell className="pl-4">{a.area}</TableCell><TableCell className="text-right tnum">{a.cadastrados}</TableCell>
                <TableCell className="text-right tnum">{a.genieOne}</TableCell><TableCell className="text-right tnum">{a.agente}</TableCell>
                <TableCell className="text-right tnum">{a.dados}</TableCell><TableCell className="text-right tnum">{a.inscritos}</TableCell>
                <TableCell className="text-right tnum font-medium pr-4">{a.concluiram}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent></Card>
    </div>
  );
}

/** Participants tab in the "Seus dados" journey: each person with the 4 steps of phase 1 (instead of points and M1 to M7). */
export function ParticipantesJornada() {
  const agente = tr('{{agente}}');
  const { d, erro, carregar } = useAndamento();
  const [busca, setBusca] = useState('');
  const lista = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return (d?.pessoas ?? []).filter((p) => !b || `${p.nome} ${p.email} ${p.area} ${p.tema ?? ''}`.toLowerCase().includes(b));
  }, [d, busca]);
  if (erro) return <LoadError what={erro} onRetry={carregar} />;
  if (!d) return <Skeleton className="h-60 w-full" />;
  return (
    <div className="space-y-3">
      <div className="relative max-w-md"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, e-mail, área ou tema" /></div>
      <Card className="shadow-none py-0"><CardContent className="p-0 overflow-x-auto">
        <Table>
          <TableHeader><TableRow>
            <TableHead className="pl-4">Pessoa</TableHead><TableHead>Área</TableHead><TableHead className="text-center">1. Genie One</TableHead><TableHead className="text-center">2. {agente}</TableHead>
            <TableHead className="text-center">3. Seus dados</TableHead><TableHead className="text-center">4. Inscrição</TableHead><TableHead>Tema da ideia</TableHead><TableHead className="text-right pr-4">Perguntas</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {lista.length === 0 && <TableRow><TableCell colSpan={8} className="pl-4 text-muted-foreground">Ninguém encontrado.</TableCell></TableRow>}
            {lista.map((p) => (
              <TableRow key={p.email}>
                <TableCell className="pl-4"><div className="font-medium">{p.nome}</div><div className="text-xs text-muted-foreground">{p.email}</div></TableCell>
                <TableCell>{p.area}</TableCell>
                <TableCell className="text-center"><Marca ok={p.genieOne} /></TableCell><TableCell className="text-center"><Marca ok={p.agente} /></TableCell>
                <TableCell className="text-center"><Marca ok={p.dados} />{p.planilha && <span className="ml-1 text-[10px] text-muted-foreground">planilha</span>}</TableCell>
                <TableCell className="text-center"><Marca ok={p.inscricao} /></TableCell>
                <TableCell className="max-w-64 truncate" title={p.tema ?? ''}>{p.tema ?? <span className="text-muted-foreground">-</span>}</TableCell>
                <TableCell className="text-right tnum pr-4">{p.perguntas}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent></Card>
      <p className="text-xs text-muted-foreground">Perguntas: respostas do Genie One e do {agente} feitas pelo app.</p>
    </div>
  );
}

/**
 * "Avisar quem está atrasado": the e-mails of who has not finished each step, to paste in a Teams chat or e-mail, and a ready
 * text. The daily alert in the program channel covers everyone; this is for a direct nudge when it helps.
 */
function AvisarAtrasados({ d }: { d: Andamento }) {
  const [copiado, setCopiado] = useState<string | null>(null);
  const br = (x: string) => x.split('-').reverse().slice(0, 2).join('/');
  const grupos = [
    { id: 'fase1', rotulo: 'Tarefa 1 incompleta', p: d.pessoas.filter((x) => x.feitos < 4),
      texto: `Oi! Faltam poucos dias para a Tarefa 1 do Desafio +IA fechar (${br(d.datas.fase1Fim)}). Você já começou: entre no app e termine os 4 passos para concorrer no Genie Ideia.` },
    { id: 'inscricao', rotulo: 'Sem inscrição no Genie Ideia', p: d.pessoas.filter((x) => !x.inscricao),
      texto: `Oi! O Genie Ideia vai de ${br(d.datas.fase2Inicio)} a ${br(d.datas.fase2Fim)}. Inscreva-se no app com o tema do seu caso: os 200 primeiros do ranking ganham a camiseta.` },
  ];
  const copiar = async (id: string, v: string) => { try { await navigator.clipboard.writeText(v); setCopiado(id); setTimeout(() => setCopiado(null), 2500); } catch { setCopiado(null); } };
  return (
    <Card className="shadow-none py-0"><CardContent className="px-4 py-3 space-y-2 text-sm">
      <div className="font-medium">Avisar quem está atrasado</div>
      <p className="text-xs text-muted-foreground">O alerta diário no canal do Teams avisa todo mundo nas datas da jornada. Para um lembrete direto, copie os e-mails e o texto abaixo.</p>
      <div className="grid gap-2 md:grid-cols-2">{grupos.map((g) => (
        <div key={g.id} className="rounded-md border p-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2"><span>{g.rotulo}</span><span className="tnum text-muted-foreground">{g.p.length}</span></div>
          <p className="text-xs text-muted-foreground">{g.texto}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!g.p.length} onClick={() => void copiar(`${g.id}-e`, g.p.map((x) => x.email).join('; '))} className="rounded-md border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50">{copiado === `${g.id}-e` ? 'E-mails copiados' : 'Copiar e-mails'}</button>
            <button type="button" onClick={() => void copiar(`${g.id}-t`, g.texto)} className="rounded-md border px-2 py-1 text-xs hover:bg-muted">{copiado === `${g.id}-t` ? 'Texto copiado' : 'Copiar texto'}</button>
          </div>
        </div>
      ))}</div>
    </CardContent></Card>
  );
}
