import { useCallback, useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import {
  Alert, AlertDescription, Button, Card, CardContent, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton,
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@databricks/appkit-ui/react';
import { Check, Download, RefreshCw, Search } from 'lucide-react';
import { fmtData, getJson } from '../api';
import { Kpi, LoadError, PersonMark } from './ui';

const PessoaSchema = z.object({
  email: z.string(), nome: z.string(), area: z.string(), noPrograma: z.boolean(), ativoMes: z.boolean(), ativoAnterior: z.boolean(),
  diasAtivos: z.number(), perguntas: z.number(), dbu: z.number(), semanal: z.boolean(), onde: z.array(z.string()), ultimoUso: z.string().nullable(), primeiroUsoMes: z.string().nullable(),
  diasAnterior: z.number().default(0), perguntasAnterior: z.number().nullable().default(null), ondeAnterior: z.array(z.string()).default([]),
});
const UsoSchema = z.object({
  mes: z.string(), mesAnterior: z.string(), janela: z.object({ ini: z.string(), fim: z.string() }), dadosAte: z.string().nullable(), geradoEm: z.string(),
  ativos: z.number(), ativosAnterior: z.number(), novos7d: z.number(), semanais: z.number(), minimo: z.number(), meta: z.number(),
  diario: z.array(z.object({ data: z.string(), acumulado: z.number() })), pessoas: z.array(PessoaSchema), meses: z.array(z.string()),
  historico: z.array(z.object({ mes: z.string(), ativos: z.number() })).default([]), demo: z.boolean().default(false),
});
const ErroSchema = z.object({ erro: z.enum(['permissao', 'nao_configurado', 'falha']), mensagem: z.string() });
const RespSchema = z.union([UsoSchema, ErroSchema]);
type Uso = z.infer<typeof UsoSchema>;
type Filtro = 'todos' | 'ativos' | 'convidar' | 'lembrar' | 'trazer';

const NOME_MES: Record<string, string> = { '01': 'janeiro', '02': 'fevereiro', '03': 'março', '04': 'abril', '05': 'maio', '06': 'junho', '07': 'julho', '08': 'agosto', '09': 'setembro', '10': 'outubro', '11': 'novembro', '12': 'dezembro' };
const nomeMes = (m: string) => `${NOME_MES[m.slice(5, 7)] ?? m} de ${m.slice(0, 4)}`;
const FILTROS: { id: Filtro; rotulo: string; dica: string }[] = [
  { id: 'convidar', rotulo: 'Usa o Genie e não está no programa', dica: 'Convide para o app: já contam para a meta e podem puxar a área.' },
  { id: 'lembrar', rotulo: 'No programa e sem uso no mês', dica: 'Lembre: entraram no app, mas ainda não usaram o Genie neste mês.' },
  { id: 'trazer', rotulo: 'Usou no mês anterior e ainda não neste', dica: 'Traga de volta: o uso do mês anterior não vale para este.' },
  { id: 'ativos', rotulo: 'Ativos no mês', dica: 'Quem já conta para a meta deste mês.' },
  { id: 'todos', rotulo: 'Todos', dica: 'Todas as pessoas com uso do Genie ou cadastro no app.' },
];

const hojeSim = new URLSearchParams(window.location.search).get('hoje') ?? '';

/** Ambassadors: active Genie users of the company in the month (system tables) and who to invite, remind or bring back. */
export function AdminUsoGenie() {
  const [mes, setMes] = useState<string>('');
  const [d, setD] = useState<Uso | null>(null);
  const [falha, setFalha] = useState<z.infer<typeof ErroSchema> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [filtro, setFiltro] = useState<Filtro>('convidar');
  const [busca, setBusca] = useState('');
  // Fetch without setting state synchronously (safe to call from an effect); the handlers turn "busy" on first.
  const pedir = useCallback((m: string, atualizar = false) => {
    getJson(`/api/admin/uso-genie?${new URLSearchParams({ ...(m ? { mes: m } : {}), ...(atualizar ? { atualizar: '1' } : {}), ...(hojeSim ? { hoje: hojeSim } : {}) }).toString()}`, RespSchema)
      .then((x) => { if ('erro' in x) { setFalha(x); setD(null); } else { setD(x); setFalha(null); setMes(x.mes); } setErro(null); })
      .catch((e: Error) => setErro(e.message)).finally(() => setBusy(false));
  }, []);
  useEffect(() => pedir(''), [pedir]);
  const carregar = (m: string, atualizar = false) => { setBusy(true); pedir(m, atualizar); };

  const lista = useMemo(() => {
    if (!d) return [];
    const b = busca.trim().toLowerCase();
    return d.pessoas.filter((p) => (filtro === 'convidar' ? p.ativoMes && !p.noPrograma : filtro === 'lembrar' ? p.noPrograma && !p.ativoMes
      : filtro === 'trazer' ? p.ativoAnterior && !p.ativoMes : filtro === 'ativos' ? p.ativoMes : true)
      && (!b || `${p.nome} ${p.email} ${p.area}`.toLowerCase().includes(b)))
      // Bring back: the most engaged last month first.
      .sort((a, c) => (filtro === 'trazer' ? c.diasAnterior - a.diasAnterior : 0));
  }, [d, filtro, busca]);
  const contagem = (f: Filtro) => (d ? d.pessoas.filter((p) => (f === 'convidar' ? p.ativoMes && !p.noPrograma : f === 'lembrar' ? p.noPrograma && !p.ativoMes
    : f === 'trazer' ? p.ativoAnterior && !p.ativoMes : f === 'ativos' ? p.ativoMes : true)).length : 0);

  if (erro) return <LoadError what={`Não foi possível carregar o uso do Genie: ${erro}`} onRetry={() => carregar(mes)} />;
  if (falha) return (
    <Alert variant={falha.erro === 'falha' ? 'destructive' : 'default'}><AlertDescription className="space-y-2">
      {falha.erro === 'permissao' ? <>
        <p><b>O app ainda não pode ler as tabelas de sistema.</b> Peça ao admin do metastore para rodar, com o service principal do app:</p>
        <pre className="rounded-md bg-muted p-2 text-xs whitespace-pre-wrap">{'GRANT USE CATALOG ON CATALOG system TO `<service principal do app>`;\nGRANT USE SCHEMA ON SCHEMA system.billing TO `<service principal do app>`;\nGRANT USE SCHEMA ON SCHEMA system.access TO `<service principal do app>`;\nGRANT SELECT ON TABLE system.billing.usage TO `<service principal do app>`;\nGRANT SELECT ON TABLE system.access.audit TO `<service principal do app>`;'}</pre>
        <p className="text-xs text-muted-foreground">{falha.mensagem}</p></>
        : falha.erro === 'nao_configurado' ? <p>Esta instalação não tem warehouse para o app. Rode o install.sh de novo.</p>
          : <p>Erro ao consultar as tabelas de sistema: {falha.mensagem}</p>}
      <Button size="sm" variant="outline" onClick={() => carregar(mes, true)}>Tentar de novo</Button>
    </AlertDescription></Alert>
  );
  if (!d) return <div className="space-y-3"><div className="grid gap-3 grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />)}</div><Skeleton className="h-64 w-full" /></div>;

  const ant = NOME_MES[d.mesAnterior.slice(5, 7)] ?? '';
  const topo = Math.max(d.meta, ...d.diario.map((x) => x.acumulado), 1);
  const f = FILTROS.find((x) => x.id === filtro)!;
  const hora = new Date(d.geradoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="space-y-4">
      {d.demo && <Alert className="border-[var(--warn)] bg-[var(--warn-bg)]"><AlertDescription><b>Dados de demonstração.</b> As pessoas desta aba são fictícias, com o histórico próximo ao da conta. Na instalação do cliente, a aba mostra as pessoas reais da empresa. Use a data simulada para ver a evolução no mês.</AlertDescription></Alert>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Select value={mes} onValueChange={(v) => { setMes(v); carregar(v); }}>
            <SelectTrigger className="w-52" aria-label="Mês"><SelectValue /></SelectTrigger>
            <SelectContent>{d.meses.map((m) => <SelectItem key={m} value={m}>{nomeMes(m)}</SelectItem>)}</SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground">conta de 01/{(mes || d.mes).slice(5, 7)} a 28/{(mes || d.mes).slice(5, 7)}</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>Dados até {d.dadosAte ? fmtData(d.dadosAte) : '...'} · atualizado às {hora}</span>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => carregar(mes, true)}><RefreshCw className={`size-4 ${busy ? 'animate-spin' : ''}`} />Atualizar</Button>
        </div>
      </div>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Kpi accent label={`Ativos em ${NOME_MES[d.mes.slice(5, 7)]}`} value={String(d.ativos)} unit={`de ${d.meta}`} progress={(d.ativos / d.meta) * 100}
          note={d.ativos >= d.minimo ? `mínimo de ${d.minimo} atingido` : `faltam ${d.minimo - d.ativos} para o mínimo de ${d.minimo}`} />
        <Kpi label={`Ativos em ${NOME_MES[d.mesAnterior.slice(5, 7)]}`} value={String(d.ativosAnterior)} note="mês anterior, até o dia 28" />
        <Kpi label="Novos em 7 dias" value={String(d.novos7d)} note="primeiro uso no mês nos últimos 7 dias de dados" />
        <Kpi label="Usuários semanais" value={String(d.semanais)} note="15 DBU ou mais em alguma semana (3 a 4 perguntas)" />
      </div>

      {d.historico.length > 1 && (
        <Card className="shadow-none py-0 gap-0"><CardContent className="p-4">
          <div className="flex items-baseline justify-between gap-2 mb-3"><div className="eyebrow">Histórico: ativos por mês (dia 1 a 28)</div><div className="text-xs text-muted-foreground">clique para abrir o mês</div></div>
          <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${d.historico.length}, minmax(0, 1fr))` }}>
            {d.historico.map((h) => {
              const pct = Math.min(100, (h.ativos / d.meta) * 100);
              const atual = h.mes === d.mes;
              return (
                <button key={h.mes} type="button" onClick={() => { setMes(h.mes); carregar(h.mes); }} aria-pressed={atual}
                  className={`rounded-lg border p-3 text-left transition-colors hover:border-[var(--brand)] ${atual ? 'border-[var(--brand)] bg-[var(--brand-soft)]' : 'bg-card'}`}>
                  <div className="text-xs text-muted-foreground capitalize">{NOME_MES[h.mes.slice(5, 7)]}</div>
                  <div className="font-display text-2xl tnum">{h.ativos}</div>
                  <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden"><div className={`h-full rounded-full ${h.ativos >= d.minimo ? 'bg-[var(--ok)]' : 'bg-[var(--brand)]'}`} style={{ width: `${Math.max(2, pct)}%` }} /></div>
                  <div className="mt-1 text-[11px] text-muted-foreground">{h.ativos >= d.minimo ? 'mínimo atingido' : `faltam ${d.minimo - h.ativos} para o mínimo`}</div>
                </button>
              );
            })}
          </div>
        </CardContent></Card>
      )}

      <Card className="shadow-none py-0 gap-0"><CardContent className="p-4">
        <div className="flex items-baseline justify-between gap-2 mb-2"><div className="eyebrow">Pessoas ativas acumuladas no mês</div><div className="text-xs text-muted-foreground">linha: mínimo de {d.minimo}</div></div>
        <div className="relative h-32 flex items-end gap-0.5" role="img" aria-label={`Ativos acumulados por dia: ${d.diario.at(-1)?.acumulado ?? 0} até ${d.dadosAte ?? ''}`}>
          <div className="absolute inset-x-0 border-t border-dashed border-[var(--lava)]" style={{ bottom: `${(d.minimo / topo) * 100}%` }} aria-hidden />
          {d.diario.map((x) => <div key={x.data} title={`${fmtData(x.data)}: ${x.acumulado}`} className="flex-1 rounded-t-sm bg-[var(--brand)]" style={{ height: `${Math.max(1, (x.acumulado / topo) * 100)}%` }} />)}
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-muted-foreground tnum"><span>{fmtData(d.janela.ini)}</span><span>{d.dadosAte ? fmtData(d.dadosAte < d.janela.fim ? d.dadosAte : d.janela.fim) : ''}</span></div>
      </CardContent></Card>

      <div className="flex flex-wrap gap-2">
        {FILTROS.map((x) => (
          <Button key={x.id} size="sm" variant={filtro === x.id ? 'default' : 'outline'} onClick={() => setFiltro(x.id)}>{x.rotulo} <span className="tnum opacity-80">({contagem(x.id)})</span></Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{f.dica}</p>
        <div className="flex items-center gap-2">
          <div className="relative w-64"><Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome, e-mail ou área" className="pl-9 bg-card" /></div>
          <Button size="sm" variant="outline" asChild><a href={`/api/admin/uso-genie.csv?mes=${d.mes}&filtro=${filtro}${hojeSim ? `&hoje=${hojeSim}` : ''}`}><Download className="size-4" />CSV</a></Button>
        </div>
      </div>

      <Card className="shadow-none py-0"><CardContent className="p-0 overflow-x-auto">
        <Table>
          <TableHeader><TableRow>
            <TableHead className="pl-4">Pessoa</TableHead><TableHead>Área</TableHead><TableHead className="text-center">No programa</TableHead>
            <TableHead className="text-right">Dias ativos</TableHead><TableHead className="text-right">Perguntas</TableHead><TableHead>Onde usou</TableHead>
            <TableHead>Último uso</TableHead><TableHead className="pr-4 text-center">Conta no mês</TableHead>
          </TableRow></TableHeader>
          <TableBody>{lista.slice(0, 500).map((p) => (
            <TableRow key={p.email}>
              <TableCell className="pl-4 sticky left-0 z-10 bg-card"><div className="flex items-center gap-2.5 min-w-0"><PersonMark name={p.nome} size={28} />
                <div className="min-w-0"><div className="font-medium truncate">{p.nome}</div><div className="text-xs text-muted-foreground truncate">{p.email}</div></div></div></TableCell>
              <TableCell className="text-muted-foreground">{p.area || '–'}</TableCell>
              <TableCell className="text-center">{p.noPrograma ? <Check className="size-4 inline text-[var(--ok)]" aria-label="sim" /> : <span className="text-xs text-muted-foreground">não</span>}</TableCell>
              <TableCell className="text-right tnum">{p.diasAtivos}{!p.ativoMes && p.diasAnterior > 0 && <span className="block text-[11px] text-muted-foreground">{ant}: {p.diasAnterior}</span>}</TableCell>
              <TableCell className="text-right tnum">{p.perguntas}{!p.ativoMes && p.perguntasAnterior ? <span className="block text-[11px] text-muted-foreground">{ant}: {p.perguntasAnterior}</span> : null}</TableCell>
              <TableCell className="text-xs text-muted-foreground">{p.onde.length ? p.onde.join(', ') : p.ondeAnterior.length ? `em ${ant}: ${p.ondeAnterior.join(', ')}` : '–'}</TableCell>
              <TableCell className="text-xs tnum">{p.ultimoUso ? fmtData(p.ultimoUso) : '–'}</TableCell>
              <TableCell className="pr-4 text-center">{p.ativoMes ? <span className="rounded-full bg-[var(--ok-bg)] px-2 py-0.5 text-xs font-medium text-[var(--ok)]">conta</span> : p.ativoAnterior ? <span className="rounded-full bg-[var(--warn-bg)] px-2 py-0.5 text-xs font-medium text-[var(--warn)] whitespace-nowrap">contou em {ant}</span> : <span className="text-xs text-muted-foreground">ainda não</span>}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
        {lista.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Ninguém neste filtro.</p>}
        {lista.length > 500 && <p className="py-3 text-center text-xs text-muted-foreground">Mostrando 500 de {lista.length}. Baixe o CSV para ver todos.</p>}
      </CardContent></Card>
      <p className="text-xs text-muted-foreground leading-relaxed">
        Conta quem fez pelo menos uma pergunta no Genie One ou no Genie Agents (inclusive pelo app) entre os dias 1 e 28, com o login da empresa; contas de serviço ficam de fora.
        Fonte: tabelas de sistema do workspace (faturamento e auditoria), com algumas horas de atraso. O número oficial da Databricks pode ser um pouco diferente. Visível só para os embaixadores.
      </p>
    </div>
  );
}
