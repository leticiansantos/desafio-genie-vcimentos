import { useCallback, useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import {
  Button, Card, CardContent, Input, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
  Tabs, TabsContent, TabsList, TabsTrigger,
} from '@databricks/appkit-ui/react';
import { Check, CircleDot, Download, Search } from 'lucide-react';
import { fmtData, getJson } from '../api';
import { Kpi, LoadError, PageHeader, PersonMark } from '../components/ui';
import { Moderacao } from '../components/Moderacao';
import { Personalizacao } from '../components/Personalizacao';
import { OpcoesPerguntas } from '../components/OpcoesPerguntas';
import { AdminVideos } from '../components/AdminVideos';
import { AdminEmbaixadores } from '../components/AdminEmbaixadores';
import { AdminCalendarioJornada } from '../components/AdminCalendarioJornada';
import { AdminPerguntasJornada } from '../components/AdminPerguntasJornada';
import { AdminPitch } from '../components/AdminPitch';
import { AdminCalendario } from '../components/AdminCalendario';
import { AdminUsoGenie } from '../components/AdminUsoGenie';
import { useMe, useTourAuto } from '../lib/me';
import { AdminHoje } from '../components/AdminHoje';
import { AdminPerfis } from '../components/AdminPerfis';
import { AdminJornada, ParticipantesJornada } from '../components/AdminJornada';

const ABAS = ['hoje', 'participantes', 'uso', 'perfis', 'lembretes', 'moderacao', 'ideias', 'perguntas', 'pitch', 'videos', 'calendario', 'equipe', 'personalizacao'];
// No ?aba= in the URL: '' (each journey opens on its own first tab: Participantes in "Seus dados", Hoje in the missions).
const abaInicial = () => { const a = new URLSearchParams(window.location.search).get('aba') ?? ''; return ABAS.includes(a) ? a : ''; };

const Part = z.array(z.object({
  email: z.string(), nome: z.string(), area: z.string(), registrado: z.boolean(), pontos: z.number(), perguntas: z.number(),
  ultimoAcesso: z.string().nullable(), missoes: z.record(z.string(), z.boolean()), genieOne: z.record(z.string(), z.boolean()),
}));
const Ideias = z.array(z.object({ email: z.string(), nome: z.string(), area: z.string(), titulo: z.string(), problema: z.string(), pergunta: z.string(), resultado: z.string() }));
const Perg = z.array(z.object({ criado_em: z.string(), email: z.string(), nome: z.string().nullable(), area: z.string().nullable(), missao: z.string().nullable(), texto: z.string().nullable() }));
type Participante = z.infer<typeof Part>[number];

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const quando = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '–');

function MarcaMissao({ p, m }: { p: Participante; m: string }) {
  if (p.missoes[m]) return <span className="inline-flex size-6 items-center justify-center rounded-full bg-[var(--ok-bg)] text-[var(--ok)]" title="Missão concluída"><Check className="size-3.5" /></span>;
  if (p.genieOne[m]) return <span className="inline-flex size-6 items-center justify-center rounded-full bg-[var(--warn-bg)] text-[var(--warn)]" title="Só declarou o Genie One"><CircleDot className="size-3.5" /></span>;
  return <span className="inline-block size-1.5 rounded-full bg-border" aria-hidden />;
}

/** Ambassadors' area: follow-up, reminders, moderation, ideas, questions, Genie Pitch and the customer branding. Restricted on the server. */
export function Embaixadores() {
  const { me } = useMe();
  const [part, setPart] = useState<z.infer<typeof Part> | null>(null);
  const [ideias, setIdeias] = useState<z.infer<typeof Ideias>>([]);
  const [perg, setPerg] = useState<z.infer<typeof Perg>>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [pendentes, setPendentes] = useState(0);
  const [aba, setAba] = useState(abaInicial);
  const irAba = useCallback((a: string) => { setAba(a); window.scrollTo({ top: 0, behavior: 'smooth' }); }, []);
  useTourAuto('embaixador', Boolean(part) && Boolean(me?.embaixador));
  const contarPendentes = useCallback((n: number) => setPendentes(n), []);
  const load = useCallback(() => {
    Promise.all([getJson('/api/admin/participantes', Part), getJson('/api/admin/ideias', Ideias), getJson('/api/admin/perguntas', Perg)])
      .then(([a, b, c]) => { setPart(a); setIdeias(b); setPerg(c); setErro(null); })
      .catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(load, [load]);
  const filtrados = useMemo(() => {
    const q = semAcento(busca.trim());
    return (part ?? []).filter((p) => !q || semAcento(`${p.nome} ${p.email} ${p.area}`).includes(q));
  }, [part, busca]);

  if (erro) return <LoadError what={`Área restrita aos embaixadores do programa (${erro}).`} onRetry={load} />;
  if (!part || !me) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-28 w-full" /><Skeleton className="h-96 w-full" /></div>;

  const reg = part.filter((p) => p.registrado);
  // "Seus dados" journey: the M1 to M7 tabs (today, reminders, moderation, ideas, calendar) do not apply.
  const jornada = me.jornada === 'dados';
  const abaAtual = !aba ? (jornada ? 'participantes' : 'hoje') : jornada && ['hoje', 'lembretes', 'moderacao', 'ideias'].includes(aba) ? 'jornada' : aba;
  const m5 = me.missoes.find((m) => m.codigo === 'M5');
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Visível só para os embaixadores" title="Área dos embaixadores"
        description={me.jornada === 'dados' ? 'Acompanhe os 4 passos da Tarefa 1, as inscrições no Genie Ideia e os resultados dos workshops. Os CSVs têm nome e e-mail: use só para o programa.' : 'Comece pela aba Hoje: ela lista o que fazer agora. As outras abas estão na ordem da rotina: acompanhar, conteúdo e configurar.'} />
      {!jornada && <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
        <Kpi accent label="Registrados" value={String(reg.length)} note="fizeram a primeira pergunta" />
        <Kpi label="Sem pergunta" value={String(part.length - reg.length)} note="cadastrados, falta perguntar" />
        <Kpi label="Perguntas no app" value={String(part.reduce((a, p) => a + p.perguntas, 0))} note="inclui as fora das missões" />
        <Kpi label="Para aprovar" value={String(pendentes)} note="publicações na Comunidade" />
        <Kpi label="Ideias da M5" value={String(ideias.length)} note="candidatas ao Genie Ideia" />
      </div>}

      <Tabs value={abaAtual} onValueChange={setAba}>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2 print:hidden" data-tour="abas">
          <div className="flex flex-col gap-1">
            <span className="eyebrow px-1">Acompanhar</span>
            <TabsList className="h-auto flex-wrap justify-start [&>button]:flex-none">
              {jornada && <TabsTrigger value="participantes">Participantes</TabsTrigger>}
              {jornada && <TabsTrigger value="jornada">Desafio Seus dados</TabsTrigger>}
              {!jornada && <TabsTrigger value="hoje" data-tour="aba-hoje">Hoje{(me.missoes.some((m) => m.aguardando) || pendentes > 0) && <span className="ml-1.5 size-2 rounded-full bg-[var(--warn)] inline-block" aria-label="há algo para fazer hoje" />}</TabsTrigger>}
              {!jornada && <TabsTrigger value="participantes">Participantes</TabsTrigger>}
              <TabsTrigger value="uso" data-tour="aba-uso">Uso do Genie</TabsTrigger>
              <TabsTrigger value="perfis" data-tour="aba-perfis">Perfis</TabsTrigger>
              {!jornada && <TabsTrigger value="lembretes">Lembretes</TabsTrigger>}
            </TabsList>
          </div>
          <div className="flex flex-col gap-1">
            <span className="eyebrow px-1">Conteúdo</span>
            <TabsList className="h-auto flex-wrap justify-start [&>button]:flex-none">
              {!jornada && <TabsTrigger value="moderacao">Moderação{pendentes > 0 && <span className="ml-1.5 rounded-full bg-[var(--warn)] px-1.5 text-[10px] font-semibold text-white tnum">{pendentes}</span>}</TabsTrigger>}
              {!jornada && <TabsTrigger value="ideias">Ideias</TabsTrigger>}
              <TabsTrigger value="perguntas">Perguntas</TabsTrigger>
              <TabsTrigger value="pitch">Genie Ideia</TabsTrigger>
              <TabsTrigger value="videos">Vídeos</TabsTrigger>
            </TabsList>
          </div>
          <div className="flex flex-col gap-1">
            <span className="eyebrow px-1">Configurar</span>
            <TabsList className="h-auto flex-wrap justify-start [&>button]:flex-none">
              {jornada && <TabsTrigger value="calendario">Calendário</TabsTrigger>}
              {!jornada && <TabsTrigger value="calendario" data-tour="aba-calendario">Calendário{me.missoes.some((m) => m.aguardando) && <span className="ml-1.5 size-2 rounded-full bg-[var(--warn)] inline-block" aria-label="missão aguardando abertura" />}</TabsTrigger>}
              <TabsTrigger value="equipe">Equipe</TabsTrigger>
              <TabsTrigger value="personalizacao" data-tour="aba-personalizacao">Personalização</TabsTrigger>
            </TabsList>
          </div>
        </div>

        {jornada && <TabsContent value="jornada"><AdminJornada /></TabsContent>}
        <TabsContent value="hoje"><AdminHoje me={me} part={part} pendentes={pendentes} irAba={irAba} /></TabsContent>

        <TabsContent value="uso"><AdminUsoGenie /></TabsContent>
        <TabsContent value="perfis"><AdminPerfis /></TabsContent>
        <TabsContent value="calendario">{jornada ? <AdminCalendarioJornada /> : <AdminCalendario />}</TabsContent>

        {jornada && <TabsContent value="participantes"><ParticipantesJornada /></TabsContent>}
        {!jornada && <TabsContent value="participantes" className="space-y-3">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, e-mail ou área" className="pl-9 bg-card" />
          </div>
          <Card className="shadow-none py-0"><CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead className="pl-4">Pessoa</TableHead><TableHead>Área</TableHead><TableHead className="text-right">Pontos</TableHead><TableHead className="text-right">Perguntas</TableHead>
                {me.missoes.map((m) => <TableHead key={m.codigo} className="text-center">{m.codigo}</TableHead>)}<TableHead className="pr-4">Último acesso</TableHead>
              </TableRow></TableHeader>
              <TableBody>{filtrados.map((p) => (
                <TableRow key={p.email}>
                  <TableCell className="pl-4 sticky left-0 z-10 bg-card"><div className="flex items-center gap-2.5 min-w-0"><PersonMark name={p.nome} size={28} />
                    <div className="min-w-0"><div className="font-medium truncate">{p.nome}</div><div className="text-xs text-muted-foreground truncate">{p.email}{p.registrado ? '' : ' · sem pergunta'}</div></div></div></TableCell>
                  <TableCell className="text-muted-foreground">{p.area}</TableCell>
                  <TableCell className="text-right font-semibold tnum">{p.pontos}</TableCell>
                  <TableCell className="text-right tnum">{p.perguntas}</TableCell>
                  {me.missoes.map((m) => <TableCell key={m.codigo} className="text-center"><MarcaMissao p={p} m={m.codigo} /></TableCell>)}
                  <TableCell className="pr-4 text-xs text-muted-foreground whitespace-nowrap">{quando(p.ultimoAcesso)}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
            {filtrados.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Ninguém com “{busca}”.</p>}
          </CardContent></Card>
          <p className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1"><Check className="size-3.5 text-[var(--ok)]" />missão concluída</span>
            <span className="inline-flex items-center gap-1"><CircleDot className="size-3.5 text-[var(--warn)]" />só declarou o Genie One</span>
            <span>Perguntas inclui as feitas fora das datas das missões.</span>
          </p>
        </TabsContent>}

        <TabsContent value="moderacao" forceMount className="data-[state=inactive]:hidden"><Moderacao onMudou={contarPendentes} eu={me.email} pts={me.regras.destaque} /></TabsContent>

        <TabsContent value="lembretes" className="space-y-3">
          <p className="text-sm text-muted-foreground">Quem ainda não concluiu cada missão. Baixe a lista e mande o lembrete por e-mail ou no Teams; o texto pronto de cada missão está no kit do embaixador.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {me.missoes.map((m) => {
              const faltam = part.filter((p) => !p.missoes[m.codigo]).length;
              const aberta = m.estado === 'aberta';
              return (
                <Card key={m.codigo} className={`shadow-none py-0 gap-0 ${aberta ? 'border-[var(--cliente)]' : ''}`}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-muted-foreground tnum">{m.codigo} · {fmtData(m.abre)}{m.fecha !== m.abre ? ` a ${fmtData(m.fecha)}` : ''}</span>
                      {aberta && <span className="rounded-full bg-[var(--cliente)] px-2 py-0.5 text-[10px] font-semibold text-white">aberta</span>}
                    </div>
                    <div className="mt-1 font-medium leading-snug">{m.titulo}</div>
                    <div className="mt-2 flex items-baseline gap-1"><span className="text-2xl font-semibold tnum">{faltam}</span><span className="text-xs text-muted-foreground">de {part.length} {faltam === 1 ? 'pessoa falta' : 'pessoas faltam'}</span></div>
                    {faltam > 0 ? (
                      <Button size="sm" variant="outline" className="mt-3 w-full" asChild><a href={`/api/admin/pendentes.csv?missao=${m.codigo}`}><Download className="size-4" />Baixar lista (CSV)</a></Button>
                    ) : <div className="mt-3 text-xs text-[var(--ok)]">Todo mundo concluiu.</div>}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="ideias">
          {ideias.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma ideia ainda. Elas chegam na M5{m5 ? `, de ${fmtData(m5.abre)} a ${fmtData(m5.fecha)}` : ''}.</p> : (
            <div className="grid gap-3 md:grid-cols-2">
              {ideias.map((i) => (
                <Card key={i.email} className="shadow-none py-0 gap-0"><CardContent className="p-4 space-y-2 text-sm">
                  <div className="flex items-center gap-2.5"><PersonMark name={i.nome} size={28} /><div><div className="font-medium">{i.nome}</div><div className="text-xs text-muted-foreground">{i.area}</div></div></div>
                  <div className="font-display text-base">{i.titulo}</div>
                  <p><span className="text-xs text-muted-foreground block">Problema</span>{i.problema}</p>
                  <p><span className="text-xs text-muted-foreground block">Pergunta ou agente no Genie</span>{i.pergunta}</p>
                  <p><span className="text-xs text-muted-foreground block">Resultado esperado</span>{i.resultado}</p>
                </CardContent></Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="perguntas">
          {jornada ? <AdminPerguntasJornada /> : <Card className="shadow-none py-0"><CardContent className="p-0 overflow-x-auto">
            <Table><TableHeader><TableRow><TableHead className="pl-4">Quando</TableHead><TableHead>Pessoa</TableHead><TableHead>Missão</TableHead><TableHead className="pr-4">Pergunta</TableHead></TableRow></TableHeader>
              <TableBody>{perg.map((q) => (
                <TableRow key={`${q.criado_em}-${q.email}`}>
                  <TableCell className="pl-4 whitespace-nowrap text-xs text-muted-foreground">{quando(q.criado_em)}</TableCell>
                  <TableCell>{q.nome ?? q.email}<div className="text-xs text-muted-foreground">{q.area ?? ''}</div></TableCell>
                  <TableCell>{q.missao ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">{q.missao}</span> : <span className="text-xs text-muted-foreground">fora das missões</span>}</TableCell>
                  <TableCell className="pr-4">{q.texto}</TableCell>
                </TableRow>
              ))}</TableBody></Table>
            {perg.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma pergunta ainda.</p>}
          </CardContent></Card>}
        </TabsContent>

        <TabsContent value="pitch"><AdminPitch /></TabsContent>

        <TabsContent value="videos"><AdminVideos /></TabsContent>
        <TabsContent value="equipe"><AdminEmbaixadores /></TabsContent>
        <TabsContent value="personalizacao" className="space-y-6"><Personalizacao /><OpcoesPerguntas /></TabsContent>
      </Tabs>
    </div>
  );
}
