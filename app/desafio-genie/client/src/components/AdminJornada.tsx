import { useEffect, useState, type ReactNode } from 'react';
import { z } from 'zod';
import { Card, CardContent, Input, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@databricks/appkit-ui/react';
import { CheckCircle2, Circle, Download, FileDown, Search } from 'lucide-react';
import { getJson, hojeParam } from '../api';
import { Kpi, LoadError } from './ui';
import { t as tr } from '../i18n';
import { celCsv } from '../../../shared/csv';

const N = z.object({ cadastrados: z.number(), genieOne: z.number(), agente: z.number(), dados: z.number(), planilhas: z.number(), inscritos: z.number(), concluiram: z.number() });
const Pessoa = z.object({ email: z.string(), nome: z.string(), area: z.string(), genieOne: z.boolean(), agente: z.boolean(), dados: z.boolean(), planilha: z.boolean(),
  inscricao: z.boolean(), tema: z.string().nullable(), feitos: z.number(), perguntas: z.number(), g1Meses: z.array(z.number()).default([]), appMeses: z.array(z.number()).default([]) });
const Schema = z.object({ fase: z.string(), datas: z.object({ fase1Fim: z.string(), fase2Inicio: z.string(), fase2Fim: z.string() }),
  total: N, areas: z.array(N.extend({ area: z.string() })), pessoas: z.array(Pessoa), tamanhos: z.record(z.string(), z.number()),
  semCadastro: z.array(z.object({ email: z.string(), primeiroAcesso: z.string(), ultimoAcesso: z.string(), dias: z.number(), g1Meses: z.array(z.number()).default([]) })).default([]),
  soGenieOne: z.array(z.object({ email: z.string(), nome: z.string(), g1Meses: z.array(z.number()) })).default([]),
  genieOneMeses: z.array(z.string()).default([]), genieOneFonte: z.enum(['sistema', 'app']).default('app'),
  extras: z.object({ avaliados: z.number(), resultados: z.number(), interesse: z.number(), perguntas: z.object({ genieOne: z.number(), agente: z.number() }) }).default({ avaliados: 0, resultados: 0, interesse: 0, perguntas: { genieOne: 0, agente: 0 } }) });
type Andamento = z.infer<typeof Schema>;
const FASE: Record<string, string> = { fase1: 'Tarefa 1 aberta', intervalo: 'Entre a Tarefa 1 e a apresentação', fase2: 'Genie Ideia aberto', encerrado: 'Desafio encerrado' };
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '0%');
const fmt = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/');
/** "dez/26" from "2026-12". */
const rotuloMes = (m: string) => { const [a, n] = m.split('-').map(Number); return a && n ? new Date(Date.UTC(a, n - 1, 15)).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' }).replace('.', '').replace(' de ', '/') : m; };
/** "dd/mm hh:mm" in Brasília time. */
const dataHora = (iso: string) => { const t = Date.parse(iso); return Number.isNaN(t) ? '' : new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t)).replace(',', ''); };
/** CSV of one table, as shown (UTF-8 with BOM, ';' separator, spreadsheet-safe cells), downloaded in the browser. */
function baixarCsv(arquivo: string, cabecalho: string[], linhas: unknown[][]) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + [cabecalho, ...linhas].map((l) => l.map(celCsv).join(';')).join('\n')], { type: 'text/csv' }));
  a.download = arquivo; a.click();
}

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

const BotaoCsv = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-card px-3 text-sm hover:bg-muted print:hidden"><Download className="size-4" />Exportar CSV</button>
);

/**
 * Participants tab in the "Seus dados" journey (the first one the ambassadors see): the totals on top and three tables by kind of
 * person: signed up in the app (the 4 steps of phase 1), opened the app without finishing the sign-up, and used Genie One outside
 * the app only. Each table has its own CSV with the rows and columns shown. "Exportar PDF" prints this page (the browser saves it as PDF).
 */
export function ParticipantesJornada() {
  const agente = tr('{{agente}}');
  const { d, erro, carregar } = useAndamento();
  const [busca, setBusca] = useState('');
  if (erro) return <LoadError what={erro} onRetry={carregar} />;
  if (!d) return <Skeleton className="h-60 w-full" />;
  const b = busca.trim().toLowerCase();
  const tem = (txt: string) => !b || txt.toLowerCase().includes(b);
  const lista = d.pessoas.filter((p) => tem(`${p.nome} ${p.email} ${p.area} ${p.tema ?? ''}`));
  const pendentes = d.semCadastro.filter((p) => tem(p.email));
  const soG1 = d.soGenieOne.filter((p) => tem(`${p.nome} ${p.email}`));
  const meses = d.genieOneMeses;
  const soma = (v: number[]) => v.reduce((a, n) => a + n, 0);
  const usouG1 = (v: number[]) => soma(v) > 0;
  // Participants of the challenge: signed up and asked something (Genie One, in or outside the app, or the agent in the app) in the
  // phase 1 month (the first month of the journey).
  const participantes = d.pessoas.filter((p) => (p.g1Meses[0] ?? 0) + (p.appMeses[0] ?? 0) > 0).length;
  const mes1 = meses[0] ?? '';
  const usuariosG1 = d.pessoas.filter((p) => usouG1(p.g1Meses)).length + d.semCadastro.filter((p) => usouG1(p.g1Meses)).length + d.soGenieOne.length;
  const perguntasMes = meses.map((_, i) => [...d.pessoas, ...d.semCadastro, ...d.soGenieOne].reduce((a, p) => a + (p.g1Meses[i] ?? 0), 0));
  const cabecalhoMeses = meses.map((m) => `Genie One ${rotuloMes(m)}`);
  const cabecalho = (extra: ReactNode) => (<>{meses.map((m) => <TableHead key={m} className="text-right whitespace-nowrap" title="Perguntas ao Genie One no mês, inclusive as feitas fora do app">Genie One {rotuloMes(m)}</TableHead>)}{extra}</>);
  const contagens = (v: number[]) => <>{meses.map((m, i) => <TableCell key={m} className="text-right tnum">{v[i] ?? 0}</TableCell>)}</>;
  const vazio = (cols: number) => <TableRow><TableCell colSpan={cols} className="pl-4 text-muted-foreground">Ninguém aqui{b ? ' com essa busca' : ''}.</TableCell></TableRow>;
  const sim = (x: boolean) => (x ? 'sim' : 'não');
  const csvParticipantes = () => baixarCsv('participantes.csv',
    ['Nome', 'E-mail', 'Área', ...cabecalhoMeses, '1. Genie One', `2. ${agente}`, '3. Seus dados', 'Planilha', '4. Inscrição', 'Tema da ideia'],
    lista.map((p) => [p.nome, p.email, p.area, ...meses.map((_, i) => p.g1Meses[i] ?? 0), sim(p.genieOne), sim(p.agente), sim(p.dados), sim(p.planilha), sim(p.inscricao), p.tema ?? '']));
  const csvPendentes = () => baixarCsv('inscritos-sem-concluir.csv',
    ['E-mail', ...cabecalhoMeses, 'Primeiro acesso', 'Último acesso', 'Dias com acesso'],
    pendentes.map((p) => [p.email, ...meses.map((_, i) => p.g1Meses[i] ?? 0), dataHora(p.primeiroAcesso), dataHora(p.ultimoAcesso), p.dias]));
  const csvSoG1 = () => baixarCsv('genie-one-fora-do-app.csv',
    ['Nome', 'E-mail', ...cabecalhoMeses, 'Total'],
    soG1.map((p) => [p.nome || p.email.split('@')[0], p.email, ...meses.map((_, i) => p.g1Meses[i] ?? 0), soma(p.g1Meses)]));
  return (
    <div className="space-y-4">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Kpi accent label="Participantes do desafio" value={String(participantes)} note={`cadastrados com pergunta em ${rotuloMes(mes1)} (de ${d.pessoas.length} cadastrados)`} />
        <Kpi accent label="Usuários do Genie One" value={String(usuariosG1)} note={`${d.soGenieOne.length} só por fora do app`} />
        {meses.map((m, i) => <Kpi key={m} label={`Perguntas ao Genie One · ${rotuloMes(m)}`} value={String(perguntasMes[i])} note={d.genieOneFonte === 'sistema' ? 'dentro e fora do app' : 'só as feitas pelo app'} />)}
      </div>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <div className="relative w-full max-w-md"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, e-mail, área ou tema" /></div>
        <button type="button" onClick={() => window.print()} className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-card px-3 text-sm hover:bg-muted"><FileDown className="size-4" />Exportar PDF</button>
      </div>

      <section className="space-y-2 break-inside-avoid-page">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">Participantes <span className="text-sm text-muted-foreground tnum">({lista.length})</span></h3>
          <BotaoCsv onClick={csvParticipantes} />
        </div>
        <p className="text-xs text-muted-foreground">Cadastrados no app, com os 4 passos da Tarefa 1.</p>
        <Card className="shadow-none py-0"><CardContent className="p-0 overflow-auto max-h-[28rem] print:max-h-none print:overflow-visible [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-card [&_[data-slot=table-container]]:overflow-visible">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="pl-4">Pessoa</TableHead><TableHead>Área</TableHead>
              {cabecalho(<><TableHead className="text-center">1. Genie One</TableHead><TableHead className="text-center">2. {agente}</TableHead>
                <TableHead className="text-center">3. Seus dados</TableHead><TableHead className="text-center">4. Inscrição</TableHead><TableHead className="pr-4">Tema da ideia</TableHead></>)}
            </TableRow></TableHeader>
            <TableBody>
              {lista.length === 0 && vazio(7 + meses.length)}
              {lista.map((p) => (
                <TableRow key={p.email}>
                  <TableCell className="pl-4"><div className="font-medium">{p.nome}</div><div className="text-xs text-muted-foreground">{p.email}</div></TableCell>
                  <TableCell>{p.area}</TableCell>
                  {contagens(p.g1Meses)}
                  <TableCell className="text-center"><Marca ok={p.genieOne} /></TableCell><TableCell className="text-center"><Marca ok={p.agente} /></TableCell>
                  <TableCell className="text-center"><Marca ok={p.dados} />{p.planilha && <span className="ml-1 text-[10px] text-muted-foreground">planilha</span>}</TableCell>
                  <TableCell className="text-center"><Marca ok={p.inscricao} /></TableCell>
                  <TableCell className="max-w-64 truncate pr-4" title={p.tema ?? ''}>{p.tema ?? <span className="text-muted-foreground">-</span>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent></Card>
      </section>

      <section className="space-y-2 break-inside-avoid-page">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">Inscreveram-se e não completaram <span className="text-sm text-muted-foreground tnum">({pendentes.length})</span></h3>
          <BotaoCsv onClick={csvPendentes} />
        </div>
        <p className="text-xs text-muted-foreground">Abriram o app e não fizeram o cadastro inicial (um registro de acesso por dia).</p>
        <Card className="shadow-none py-0"><CardContent className="p-0 overflow-auto max-h-[28rem] print:max-h-none print:overflow-visible [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-card [&_[data-slot=table-container]]:overflow-visible">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="pl-4">E-mail</TableHead>
              {cabecalho(<><TableHead>Primeiro acesso</TableHead><TableHead>Último acesso</TableHead><TableHead className="text-right pr-4">Dias com acesso</TableHead></>)}
            </TableRow></TableHeader>
            <TableBody>
              {pendentes.length === 0 && vazio(4 + meses.length)}
              {pendentes.map((p) => (
                <TableRow key={p.email}>
                  <TableCell className="pl-4 font-medium">{p.email}</TableCell>
                  {contagens(p.g1Meses)}
                  <TableCell className="tnum">{dataHora(p.primeiroAcesso)}</TableCell><TableCell className="tnum">{dataHora(p.ultimoAcesso)}</TableCell>
                  <TableCell className="text-right tnum pr-4">{p.dias}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent></Card>
      </section>

      <section className="space-y-2 break-inside-avoid-page">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">Consultaram o Genie por fora <span className="text-sm text-muted-foreground tnum">({soG1.length})</span></h3>
          <BotaoCsv onClick={csvSoG1} />
        </div>
        <p className="text-xs text-muted-foreground">Usaram o Genie One fora do app e nunca abriram o app do desafio.</p>
        <Card className="shadow-none py-0"><CardContent className="p-0 overflow-auto max-h-[28rem] print:max-h-none print:overflow-visible [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-card [&_[data-slot=table-container]]:overflow-visible">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="pl-4">Pessoa</TableHead>
              {cabecalho(<TableHead className="text-right pr-4">Total</TableHead>)}
            </TableRow></TableHeader>
            <TableBody>
              {soG1.length === 0 && vazio(2 + meses.length)}
              {soG1.map((p) => (
                <TableRow key={p.email}>
                  <TableCell className="pl-4"><div className="font-medium">{p.nome || p.email.split('@')[0]}</div><div className="text-xs text-muted-foreground">{p.email}</div></TableCell>
                  {contagens(p.g1Meses)}
                  <TableCell className="text-right tnum font-medium pr-4">{soma(p.g1Meses)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent></Card>
      </section>

      <p className="text-xs text-muted-foreground">{d.genieOneFonte === 'sistema'
        ? 'Genie One por mês: perguntas ao Genie One pelas tabelas de sistema, inclusive as feitas fora do app (chegam com algumas horas de atraso).'
        : 'Genie One por mês: só as perguntas feitas pelo app (as tabelas de sistema ainda não estão disponíveis).'} Acessos: um registro por pessoa por dia. Os embaixadores não entram nas listas de pendências. Os CSVs exportam as linhas e colunas da tabela, com a busca aplicada.</p>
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
