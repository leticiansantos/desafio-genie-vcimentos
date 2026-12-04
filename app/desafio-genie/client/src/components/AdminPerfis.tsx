import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import {
  Alert, AlertDescription, Button, Card, CardContent, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton,
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@databricks/appkit-ui/react';
import { Calculator, Coins, RefreshCw } from 'lucide-react';
import { fmtData, getJson } from '../api';
import { Kpi, LoadError } from './ui';
import { AdminPerguntas } from './AdminPerguntas';

const Soma = { pessoas: z.number(), perguntas: z.number(), dias: z.number(), usd: z.number() };
const Faixa = z.enum(['ocasional', 'regular', 'intenso']);
const PerfisSchema = z.object({
  mes: z.string(), meses: z.array(z.string()), dadosAte: z.string().nullable(), demo: z.boolean(), custoErro: z.enum(['permissao', 'falha']).nullable(),
  total: z.object(Soma),
  faixas: z.array(z.object({ faixa: Faixa, ...Soma, usdPorPessoa: z.number(), perguntasPorPessoa: z.number() })),
  areas: z.array(z.object({ area: z.string(), ...Soma, ocasional: z.number(), regular: z.number(), intenso: z.number() })),
  credito: z.object({ porUsuarioAte: z.number(), porUsuarioDepois: z.number(), ate: z.string(), teto: z.number() }),
});
const ErroSchema = z.object({ erro: z.enum(['permissao', 'nao_configurado', 'falha']), mensagem: z.string() });
const RespSchema = z.union([PerfisSchema, ErroSchema]);
type Perfis = z.infer<typeof PerfisSchema>;

const NOME_MES: Record<string, string> = { '01': 'janeiro', '02': 'fevereiro', '03': 'março', '04': 'abril', '05': 'maio', '06': 'junho', '07': 'julho', '08': 'agosto', '09': 'setembro', '10': 'outubro', '11': 'novembro', '12': 'dezembro' };
const nomeMes = (m: string) => `${NOME_MES[m.slice(5, 7)] ?? m} de ${m.slice(0, 4)}`;
const FAIXA: Record<z.infer<typeof Faixa>, { rotulo: string; regra: string; cor: string }> = {
  ocasional: { rotulo: 'Ocasional', regra: '1 a 3 dias de uso no mês', cor: 'var(--warn)' },
  regular: { rotulo: 'Regular', regra: '4 a 9 dias de uso no mês', cor: 'var(--brand)' },
  intenso: { rotulo: 'Intenso', regra: '10 dias ou mais no mês', cor: 'var(--ok)' },
};
const usd = (v: number) => `US$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const hojeSim = new URLSearchParams(window.location.search).get('hoje') ?? '';

/**
 * Ambassadors: who uses Genie by profile (intensity and area) and the measured warehouse cost of each profile, the base for
 * planning 2027 and the investment programs. Same month rule as the usage tab (day 1 to 28).
 */
export function AdminPerfis() {
  const [mes, setMes] = useState('');
  const [d, setD] = useState<Perfis | null>(null);
  const [falha, setFalha] = useState<z.infer<typeof ErroSchema> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [proj, setProj] = useState<Record<string, string>>({ ocasional: '', regular: '', intenso: '' });
  const pedir = useCallback((m: string, atualizar = false) => {
    getJson(`/api/admin/perfis-custo?${new URLSearchParams({ ...(m ? { mes: m } : {}), ...(atualizar ? { atualizar: '1' } : {}), ...(hojeSim ? { hoje: hojeSim } : {}) }).toString()}`, RespSchema)
      .then((x) => { if ('erro' in x) { setFalha(x); setD(null); } else { setD(x); setFalha(null); setMes(x.mes); } setErro(null); })
      .catch((e: Error) => setErro(e.message)).finally(() => setBusy(false));
  }, []);
  useEffect(() => pedir(''), [pedir]);
  const carregar = (m: string, atualizar = false) => { setBusy(true); pedir(m, atualizar); };

  if (erro) return <LoadError what={`Não foi possível carregar os perfis: ${erro}`} onRetry={() => carregar(mes)} />;
  if (falha) return <div className="space-y-4"><Alert><AlertDescription className="space-y-2"><p>{falha.erro === 'permissao' ? 'O app ainda não pode ler as tabelas de sistema. Veja os comandos na aba Uso do Genie.' : `Erro ao consultar as tabelas de sistema: ${falha.mensagem}`}</p><Button size="sm" variant="outline" onClick={() => carregar(mes, true)}>Tentar de novo</Button></AlertDescription></Alert><AdminPerguntas mes={mes} /></div>;
  if (!d) return <div className="space-y-3"><p className="text-sm text-muted-foreground">Calculando perfis e custo nas tabelas de sistema. A primeira vez no mês leva até 30 segundos.</p><div className="grid gap-3 grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />)}</div><Skeleton className="h-64 w-full" /></div>;

  const semCusto = d.custoErro !== null;
  const medio = d.total.pessoas ? d.total.usd / d.total.pessoas : 0;
  const projecao = d.faixas.map((f) => ({ ...f, n: Number(proj[f.faixa] || 0) }));
  const pessoasProj = projecao.reduce((a, f) => a + f.n, 0);
  // A profile with nobody measured yet would project at zero: use the measured cost per question times a reference
  // number of questions per person for that profile (the middle of its range of active days).
  const usdPorPergunta = d.total.perguntas ? d.total.usd / d.total.perguntas : 0;
  const REF_PERGUNTAS: Record<string, number> = { ocasional: 3, regular: 14, intenso: 25 };
  const custoPessoa = (f: (typeof d.faixas)[number]) => (f.pessoas ? f.usdPorPessoa : usdPorPergunta * (REF_PERGUNTAS[f.faixa] ?? 0));
  const estimados = projecao.filter((f) => f.n > 0 && !f.pessoas).map((f) => FAIXA[f.faixa].rotulo.toLowerCase());
  const custoProj = projecao.reduce((a, f) => a + f.n * custoPessoa(f), 0);
  const novos = Math.max(0, pessoasProj - d.total.pessoas);
  return (
    <div className="space-y-4">
      {d.demo && <Alert className="border-[var(--warn)] bg-[var(--warn-bg)]"><AlertDescription><b>Dados de demonstração.</b> Pessoas e custos fictícios. Na instalação do cliente, os perfis e o custo saem das tabelas de sistema do workspace da empresa.</AlertDescription></Alert>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Select value={mes} onValueChange={(v) => { setMes(v); carregar(v); }}>
          <SelectTrigger className="w-52" aria-label="Mês"><SelectValue /></SelectTrigger>
          <SelectContent>{d.meses.map((m) => <SelectItem key={m} value={m}>{nomeMes(m)}</SelectItem>)}</SelectContent>
        </Select>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>Uso de 01 a 28 de {NOME_MES[d.mes.slice(5, 7)]}{d.dadosAte ? `, dados até ${fmtData(d.dadosAte)}` : ''}</span>
          <Button size="sm" variant="ghost" onClick={() => carregar(mes, true)} disabled={busy}><RefreshCw className={`size-4 ${busy ? 'animate-spin' : ''}`} />Atualizar</Button>
        </div>
      </div>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Kpi accent label="Pessoas ativas" value={String(d.total.pessoas)} note="usaram o Genie no mês" />
        <Kpi label="Perguntas" value={d.total.perguntas.toLocaleString('pt-BR')} note={`${d.total.pessoas ? Math.round(d.total.perguntas / d.total.pessoas) : 0} por pessoa, em todos os Genies (app e Genie One)`} />
        <Kpi label="Custo de warehouse" value={semCusto ? '–' : usd(d.total.usd)} note={`medido, com o tempo ocioso rateado${d.total.perguntas && !semCusto ? ` · ${usd(d.total.usd / d.total.perguntas)} por pergunta` : ''}`} />
        <Kpi label="Custo médio por pessoa" value={semCusto ? '–' : usd(medio)} note="no mês" />
      </div>
      {semCusto && <Alert><AlertDescription>{d.custoErro === 'permissao'
        ? <>O custo precisa de leitura em <code>system.query.history</code> e <code>system.billing.list_prices</code>. Peça ao admin do metastore o GRANT de SELECT para o service principal do app (o install.sh tenta fazer isso).</>
        : 'Não foi possível calcular o custo agora. Os perfis abaixo continuam valendo.'}</AlertDescription></Alert>}

      <div className="grid gap-3 md:grid-cols-3">
        {d.faixas.map((f) => {
          const pct = d.total.pessoas ? Math.round((f.pessoas / d.total.pessoas) * 100) : 0;
          return (
            <Card key={f.faixa} className="shadow-none py-0 gap-0"><CardContent className="p-4 space-y-2">
              <div className="flex items-baseline justify-between"><span className="font-display text-lg">{FAIXA[f.faixa].rotulo}</span><span className="text-xs text-muted-foreground">{FAIXA[f.faixa].regra}</span></div>
              <div className="flex items-baseline gap-2"><span className="text-3xl font-semibold tnum">{f.pessoas}</span><span className="text-sm text-muted-foreground">pessoas · {pct}%</span></div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: FAIXA[f.faixa].cor }} /></div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-sm">
                <div><div className="text-xs text-muted-foreground">Perguntas por pessoa</div><div className="font-medium tnum">{f.perguntasPorPessoa}</div></div>
                <div><div className="text-xs text-muted-foreground">Custo por pessoa</div><div className="font-medium tnum">{semCusto ? '–' : usd(f.usdPorPessoa)}</div></div>
              </div>
            </CardContent></Card>
          );
        })}
      </div>

      <Card className="shadow-none py-0"><CardContent className="p-0 overflow-x-auto">
        <Table>
          <TableHeader><TableRow>
            <TableHead className="pl-4">Área</TableHead><TableHead className="text-right">Pessoas</TableHead><TableHead className="text-right">Ocasional</TableHead>
            <TableHead className="text-right">Regular</TableHead><TableHead className="text-right">Intenso</TableHead><TableHead className="text-right">Perguntas</TableHead><TableHead className="text-right pr-4">Custo</TableHead>
          </TableRow></TableHeader>
          <TableBody>{d.areas.map((a) => (
            <TableRow key={a.area}>
              <TableCell className="pl-4 font-medium">{a.area}</TableCell><TableCell className="text-right tnum">{a.pessoas}</TableCell>
              <TableCell className="text-right tnum">{a.ocasional}</TableCell><TableCell className="text-right tnum">{a.regular}</TableCell><TableCell className="text-right tnum">{a.intenso}</TableCell>
              <TableCell className="text-right tnum">{a.perguntas}</TableCell><TableCell className="text-right pr-4 tnum">{semCusto ? '–' : usd(a.usd)}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
        {d.areas.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Ninguém usou o Genie neste mês ainda.</p>}
        <p className="border-t px-4 py-2 text-xs text-muted-foreground">Sem área no app: pessoas que usam o Genie e ainda não se cadastraram no Desafio.</p>
      </CardContent></Card>

      <AdminPerguntas mes={d.mes} />

      <Card className="shadow-none py-0"><CardContent className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2"><Calculator className="size-4 text-[var(--brand)]" /><span className="font-display text-lg">Projeção para 2027</span></div>
        <p className="text-sm text-muted-foreground">Quantas pessoas a empresa espera em cada perfil. O custo usa o custo médio medido de cada perfil neste mês.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {d.faixas.map((f) => (
            <div key={f.faixa} className="space-y-1">
              <Label htmlFor={`proj-${f.faixa}`} className="text-xs text-muted-foreground">{FAIXA[f.faixa].rotulo} (hoje {f.pessoas})</Label>
              <Input id={`proj-${f.faixa}`} inputMode="numeric" value={proj[f.faixa]} placeholder="0" className="tnum"
                onChange={(e) => setProj({ ...proj, [f.faixa]: e.target.value.replace(/\D/g, '').slice(0, 6) })} />
            </div>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Kpi label="Pessoas projetadas" value={String(pessoasProj)} note={`${novos} a mais que hoje`} />
          <Kpi label="Custo de warehouse por mês" value={semCusto ? '–' : usd(custoProj)} note={estimados.length ? `custo medido; ${estimados.join(' e ')} sem pessoas ainda: custo por pergunta × perguntas típicas do perfil` : 'estimado com o custo medido de cada perfil'} />
        </div>
        <p className="flex items-start gap-2 text-xs text-muted-foreground"><Coins className="size-3.5 shrink-0 mt-0.5" />
          Custo de warehouse medido: o tempo das consultas do Genie de cada pessoa, em cada warehouse, sobre o custo de lista do warehouse no período. Não inclui o preço do Genie depois de 31/01/2027.</p>
      </CardContent></Card>
    </div>
  );
}
