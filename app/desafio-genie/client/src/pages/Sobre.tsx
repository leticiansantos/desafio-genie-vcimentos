import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button, Card, CardContent, Collapsible, CollapsibleContent, CollapsibleTrigger, Skeleton } from '@databricks/appkit-ui/react';
import { ArrowRight, ChevronDown, Flag, MessageCircleQuestion, Mic, MonitorUp, ScrollText, Trophy, UserCheck } from 'lucide-react';
import { fmtData, getJson, hojeParam, PitchConfigSchema, SobreSchema, type PitchConfig, type Sobre } from '../api';
import { LoadError, PersonMark, SectionTitle } from '../components/ui';
import { Premios } from '../components/Premios';
import { useMe } from '../lib/me';

const passos = (janela: string) => [
  { icon: UserCheck, t: 'Entre', d: 'Sua primeira pergunta ao Genie do programa é o registro.' },
  { icon: Flag, t: 'Cumpra as missões', d: 'Uma por semana: pergunta, quiz e um passo no Genie One da sua área.' },
  { icon: Mic, t: 'Faça o Genie Pitch', d: `${janela}, apresente seu caso em 5 minutos para a banca de IA.` },
  { icon: Trophy, t: 'Suba no ranking', d: 'Pontos, badges e prêmios para as 10 maiores notas do pitch.' },
];

/** The rules of the program in one page: goal, journey, the Genie Pitch with its prizes, points, ambassadors and rules. */
export function SobrePage() {
  const { me } = useMe();
  const [d, setD] = useState<Sobre | null>(null);
  const [pitch, setPitch] = useState<PitchConfig | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [regOpen, setRegOpen] = useState(false);
  useEffect(() => {
    getJson('/api/sobre', SobreSchema).then(setD).catch((e: Error) => setErro(e.message));
    getJson('/api/pitch/config' + hojeParam(), PitchConfigSchema).then(setPitch).catch(() => setPitch(null)); // the rubric box hides; the rest of the page works
  }, []);
  if (erro) return <LoadError what={`Não foi possível carregar a página: ${erro}`} onRetry={() => window.location.reload()} />;
  if (!d || !me) return <div className="space-y-4"><Skeleton className="h-56 w-full" /><Skeleton className="h-32 w-full" /><Skeleton className="h-72 w-full" /></div>;

  const m7 = me.missoes.find((m) => m.codigo === 'M7');
  const ehPitch = (acao: string) => /pitch|lugar/i.test(acao);
  const regrasMissoes = d.regras.filter((r) => !ehPitch(r.acao));
  const regrasPitch = d.regras.filter((r) => ehPitch(r.acao));
  const linha = (r: Sobre['regras'][number]) => (
    <li key={r.acao} className="flex items-baseline justify-between gap-3 py-2">
      <span className="min-w-0"><span className="block">{r.acao}</span><span className="block text-xs text-muted-foreground">{r.observacao}</span></span>
      <span className="shrink-0 font-semibold text-[var(--brand)] tnum">+{r.pontos}</span>
    </li>
  );

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-2xl border bg-card">
        <div className="absolute inset-y-0 right-0 w-1/2 bg-gradient-to-l from-[var(--cliente-soft)] to-transparent" aria-hidden />
        <div className="relative p-6 sm:p-8 grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <div className="eyebrow" style={{ color: 'var(--cliente)' }}>Programa Embaixador Genie · {d.empresaCurta}</div>
            <h1 className="font-display text-[1.9rem] sm:text-[2.2rem] leading-tight mt-2">Sobre o programa</h1>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground max-w-2xl">{d.objetivo}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button asChild><Link to={'/missoes' + hojeParam()}>Ver as missões <ArrowRight className="size-4" /></Link></Button>
              <Button variant="outline" asChild><Link to={'/pitch' + hojeParam()}><Mic className="size-4" />Genie Pitch</Link></Button>
              <Button variant="ghost" asChild><Link to={'/faq' + hojeParam()}><MessageCircleQuestion className="size-4" />Perguntas frequentes</Link></Button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            {[{ v: '200', l: 'mínimo em dez e em jan' }, { v: `${d.meta}+`, l: 'meta de pessoas por mês' }, { v: String(me.missoes.length), l: 'missões' }, { v: m7 ? `${fmtData(m7.abre)} a ${fmtData(m7.fecha)}` : '', l: 'Genie Pitch' }].map((k) => (
              <div key={k.l} className="rounded-xl border bg-card/90 p-3 sm:p-4"><div className="font-display text-xl sm:text-2xl tnum">{k.v}</div><div className="text-[11px] text-muted-foreground mt-0.5">{k.l}</div></div>
            ))}
          </div>
        </div>
      </section>

      <p className="rounded-xl border border-[var(--warn)] bg-[var(--warn-bg)] px-4 py-3 text-sm"><b>Mínimo do programa:</b> 200 usuários ativos do Genie em dezembro e 200 em janeiro. Abaixo disso, o programa não se qualifica. A meta é {d.meta} ou mais. Conta como ativo quem pergunta ao Genie ou usa o Genie One no mês, até o dia 28.</p>

      <section>
        <SectionTitle>A jornada em quatro passos</SectionTitle>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {passos(m7 ? `De ${fmtData(m7.abre)} a ${fmtData(m7.fecha)}` : 'Em janeiro').map((p, i) => (
            <li key={p.t} className="relative rounded-xl border bg-card p-4">
              <span className="absolute right-4 top-3 font-display text-3xl text-muted-foreground/25 tnum">{i + 1}</span>
              <span className="inline-flex size-9 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]"><p.icon className="size-4" /></span>
              <div className="mt-3 font-medium">{p.t}</div>
              <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{p.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <Card className="shadow-none py-0 gap-0"><CardContent className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5"><span className="inline-flex size-9 items-center justify-center rounded-lg bg-[var(--lava-soft)] text-[var(--lava)]"><Mic className="size-4" /></span>
            <div><h2 className="font-display text-lg leading-tight">Genie Pitch</h2><div className="text-xs text-muted-foreground">{m7 ? `${fmtData(m7.abre)} a ${fmtData(m7.fecha)}` : ''} · no app · sem dia de evento</div></div></div>
          <p className="text-sm leading-relaxed">Você apresenta seu caso de uso do Genie em até 5 minutos para uma banca de IA, que dá nota de 0 a 100. Treine quantas vezes quiser, sem nota; na avaliação vale a sua maior nota.</p>
          <div className="flex items-start gap-3 rounded-xl border border-[var(--brand)] bg-[var(--brand-soft)] p-3 text-sm">
            <MonitorUp className="size-5 shrink-0 mt-0.5 text-[var(--brand)]" />
            <span><b>Obrigatório:</b> compartilhar a tela do Genie One, mostrar a pergunta que você fez e explicar o resultado da resposta. Sem a tela, a demonstração vale no máximo 20.</span>
          </div>
          {pitch && (
            <ul className="grid gap-1.5 sm:grid-cols-2 text-sm">
              {pitch.rubrica.map((c) => <li key={c.id} className="flex items-baseline justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2"><span>{c.nome}</span><span className="font-semibold tnum text-[var(--brand)]">{c.peso}%</span></li>)}
            </ul>
          )}
          <Button size="sm" variant="outline" asChild><Link to={'/pitch' + hojeParam()}>Ir para o Genie Pitch <ArrowRight className="size-4" /></Link></Button>
        </CardContent></Card>
        <Card className="shadow-none py-0 gap-0"><CardContent className="p-5 sm:p-6">
          <h2 className="font-display text-lg mb-3">Prêmios</h2>
          <Premios premios={d.premios} />
        </CardContent></Card>
      </section>

      <section>
        <SectionTitle aside={<Button variant="link" size="sm" className="px-0" asChild><Link to={'/placar' + hojeParam()}>Ver o ranking</Link></Button>}>Como você ganha pontos</SectionTitle>
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="shadow-none py-0 gap-0"><CardContent className="p-5"><div className="eyebrow mb-1">Missões e uso do Genie</div><ul className="divide-y text-sm">{regrasMissoes.map(linha)}</ul></CardContent></Card>
          <Card className="shadow-none py-0 gap-0"><CardContent className="p-5"><div className="eyebrow mb-1">Genie Pitch</div><ul className="divide-y text-sm">{regrasPitch.map(linha)}</ul>
            <p className="mt-3 text-xs text-muted-foreground">O bônus do top 10 entra no placar quando o Genie Pitch fecha. Até lá, a posição é provisória.</p></CardContent></Card>
        </div>
      </section>

      <section>
        <SectionTitle>Seus embaixadores</SectionTitle>
        <Card className="shadow-none py-0 gap-0"><CardContent className="p-4 flex flex-wrap items-center gap-x-8 gap-y-3">
          {d.embaixadores.map((e) => <div key={e} className="flex items-center gap-3"><PersonMark name={e} size={40} /><div><div className="font-medium">{e}</div><div className="text-xs text-muted-foreground">Embaixador · {d.empresaCurta}</div></div></div>)}
          {d.canalTeams && <div className="ml-auto text-sm text-muted-foreground">Canal no Teams: <span className="font-medium text-foreground">{d.canalTeams}</span></div>}
        </CardContent></Card>
      </section>

      <Collapsible open={regOpen} onOpenChange={setRegOpen}>
        <Card className="shadow-none py-0 gap-0">
          <CollapsibleTrigger asChild>
            <button type="button" className="w-full flex items-center gap-2.5 p-4 text-left hover:bg-muted/50 rounded-xl">
              <ScrollText className="size-4 text-[var(--brand)]" /><span className="font-medium flex-1">Regulamento completo</span>
              <ChevronDown className={`size-4 text-muted-foreground transition-transform ${regOpen ? 'rotate-180' : ''}`} />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ol className="border-t px-5 py-4 space-y-2 text-sm list-decimal pl-9 marker:text-muted-foreground">{d.regulamento.map((r) => <li key={r}>{r}</li>)}</ol>
          </CollapsibleContent>
        </Card>
      </Collapsible>
    </div>
  );
}
