import { useState, type ReactNode } from 'react';
import { Button, Card, CardContent } from '@databricks/appkit-ui/react';
import { ArrowRight, BellRing, CalendarClock, Check, ClipboardCheck, Copy, Download, Mic, PartyPopper, ShieldCheck, Trophy, UserPlus, Users } from 'lucide-react';
import { fmtData, type Me } from '../api';

interface Pessoa { registrado: boolean; missoes: Record<string, boolean> }
interface Item { id: string; icone: typeof Check; urgente?: boolean; titulo: string; texto: string; acao: ReactNode }

const MINIMO = 200;

function Copiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [ok, setOk] = useState(false);
  return (
    <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(texto).then(() => { setOk(true); window.setTimeout(() => setOk(false), 2000); }); }}>
      {ok ? <><Check className="size-4" />Copiado</> : <><Copy className="size-4" />{rotulo}</>}
    </Button>
  );
}

/**
 * The ambassadors' day: what to do today, computed from the program state the page already has
 * (missions, participants, moderation queue). Each item takes to the tab or does the action.
 */
export function AdminHoje({ me, part, pendentes, irAba }: { me: Me; part: Pessoa[]; pendentes: number; irAba: (aba: string) => void }) {
  const app = window.location.origin;
  const hoje = me.hoje;
  const sexta = new Date(`${hoje}T12:00:00`).getDay() === 5;
  const abertas = me.missoes.filter((m) => m.estado === 'aberta');
  const primeira = me.missoes[0];
  const antes = Boolean(primeira && hoje < primeira.abre);
  const fim = Boolean(me.programaFim && hoje > me.programaFim);
  const registrados = part.filter((p) => p.registrado).length;
  const semPergunta = part.length - registrados;
  const ir = (aba: string, rotulo: string, primario = false) => <Button size="sm" variant={primario ? 'default' : 'outline'} onClick={() => irAba(aba)}>{rotulo}<ArrowRight className="size-4" /></Button>;
  const aviso = (codigo: string) => {
    const m = me.missoes.find((x) => x.codigo === codigo);
    return m ? `A missão ${m.codigo} · ${m.titulo} está aberta até ${fmtData(m.fecha)}. ${m.tema} Leva poucos minutos e vale +${m.pontosMissao + m.pontosQuiz} pontos. Entre no app: ${app}` : '';
  };

  const itens: Item[] = [];
  for (const m of me.missoes.filter((x) => x.aguardando)) {
    itens.push({ id: `abrir-${m.codigo}`, icone: CalendarClock, urgente: true, titulo: `${m.codigo} pronta para abrir hoje`, texto: `${m.titulo} está no modo manual. Abra no Calendário e depois mande o aviso no Teams.`, acao: ir('calendario', 'Abrir no Calendário', true) });
  }
  for (const m of abertas.filter((x) => x.abre === hoje)) {
    itens.push({ id: `aviso-${m.codigo}`, icone: BellRing, urgente: true, titulo: `A ${m.codigo} abriu hoje: avise no Teams`, texto: `Texto pronto com o prazo e o link do app.${me.boasVindas.trim() ? '' : ' Dica: ponha também um recado na tela inicial (Personalização).'}`, acao: <Copiar texto={aviso(m.codigo)} rotulo="Copiar aviso" /> });
  }
  if (pendentes > 0) itens.push({ id: 'moderacao', icone: ShieldCheck, urgente: true, titulo: `${pendentes} ${pendentes === 1 ? 'publicação para aprovar' : 'publicações para aprovar'}`, texto: 'Aprovar ou recusar na Comunidade. Aproveite para escolher o destaque da semana.', acao: ir('moderacao', 'Moderar', true) });
  for (const m of abertas) {
    const faltam = part.filter((p) => p.registrado && !p.missoes[m.codigo]).length;
    if (faltam > 0 && m.abre !== hoje) itens.push({ id: `lembrar-${m.codigo}`, icone: Users, titulo: `${faltam} ${faltam === 1 ? 'pessoa ainda não fez' : 'pessoas ainda não fizeram'} a ${m.codigo}`, texto: `Fecha em ${fmtData(m.fecha)}. Baixe a lista e mande o lembrete.`, acao: <div className="flex flex-wrap gap-2"><Copiar texto={aviso(m.codigo)} rotulo="Copiar lembrete" /><Button size="sm" variant="outline" asChild><a href={`/api/admin/pendentes.csv?missao=${m.codigo}`}><Download className="size-4" />Lista (CSV)</a></Button></div> });
  }
  if (semPergunta > 0) itens.push({ id: 'sem-pergunta', icone: UserPlus, titulo: `${semPergunta} ${semPergunta === 1 ? 'cadastrado sem' : 'cadastrados sem'} a primeira pergunta`, texto: 'Falta só perguntar ao Genie no app para entrar no placar.', acao: ir('participantes', 'Ver quem é') });
  if (antes || registrados < MINIMO) itens.push({ id: 'convidar', icone: UserPlus, titulo: antes ? 'Divulgue o programa antes da M1' : 'Convide quem já usa o Genie', texto: `O convite com o link do tour mostra como funciona em 1 minuto. Na aba Uso do Genie, o filtro "convidar" lista quem usa o Genie e não está no programa.`, acao: <div className="flex flex-wrap gap-2"><Copiar texto={`Entre no Programa Embaixador Genie da ${me.empresaCurta}: veja como funciona em ${app}/?tour=1`} rotulo="Copiar convite" />{ir('uso', 'Uso do Genie')}</div> });
  if (abertas.some((m) => m.codigo === 'M6' || m.codigo === 'M7')) itens.push({ id: 'pitch', icone: Mic, titulo: 'Genie Ideia aberto', texto: 'Acompanhe o ranking das notas, leia as transcrições e anule uma apresentação com motivo, se preciso.', acao: ir('pitch', 'Ver o ranking') });
  if (sexta && !fim) itens.push({ id: 'sexta', icone: ClipboardCheck, titulo: 'Sexta: revisão da semana (15 min)', texto: 'Placar da semana, áreas abaixo da meta e uma ação concreta para a próxima semana.', acao: <div className="flex flex-wrap gap-2">{ir('uso', 'Uso do Genie')}{ir('participantes', 'Participantes')}</div> });
  if (fim) itens.push({ id: 'fim', icone: PartyPopper, titulo: 'Programa encerrado: feche com chave de ouro', texto: 'Baixe o ranking do Genie Ideia e os CSVs do Uso do Genie e gere os diplomas e o kit dos embaixadores.', acao: ir('pitch', 'Ranking do Genie Ideia', true) });

  const pct = (n: number) => Math.min(100, Math.round((n / Math.max(1, me.meta)) * 100));
  return (
    <div className="space-y-4">
      <Card className="shadow-none py-0"><CardContent className="p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="eyebrow">Mínimo do programa: {MINIMO} usuários ativos do Genie em dezembro e em janeiro · meta {me.meta}+</div>
          <button type="button" className="text-sm font-medium text-[var(--brand)] hover:underline" onClick={() => irAba('uso')}>Ver os ativos reais no Uso do Genie</button>
        </div>
        <div className="mt-3 flex items-baseline gap-2"><span className="text-3xl font-semibold tnum">{registrados}</span><span className="text-sm text-muted-foreground">registrados no app (o número oficial é o de ativos do Genie)</span></div>
        <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-[var(--brand)] transition-[width]" style={{ width: `${pct(registrados)}%` }} />
          <span className="absolute top-0 h-full w-0.5 bg-[var(--warn)]" style={{ left: `${pct(MINIMO)}%` }} title={`Mínimo de ${MINIMO}`} />
        </div>
        <div className="mt-1 text-[11px] text-muted-foreground tnum">Linha amarela: mínimo de {MINIMO}. Barra cheia: meta de {me.meta}.</div>
      </CardContent></Card>

      <div>
        <div className="eyebrow mb-2">Para fazer hoje · {fmtData(hoje)}{sexta ? ' · sexta-feira' : ''}</div>
        {itens.length === 0 ? (
          <Card className="shadow-none"><CardContent className="p-6 flex items-center gap-3 text-sm"><Trophy className="size-5 text-[var(--ok)]" />Tudo em dia. Volte amanhã ou no dia da próxima abertura.</CardContent></Card>
        ) : (
          <ol className="space-y-2">
            {itens.map((it) => (
              <li key={it.id} className={`flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border p-3 sm:p-4 ${it.urgente ? 'border-[var(--warn)] bg-[var(--warn-bg)]' : 'bg-card'}`}>
                <span className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg ${it.urgente ? 'bg-[var(--warn)] text-white' : 'bg-[var(--brand-soft)] text-[var(--brand)]'}`}><it.icone className="size-4" /></span>
                <div className="flex-1 min-w-0"><div className="font-medium">{it.titulo}</div><p className="text-sm text-muted-foreground">{it.texto}</p></div>
                <div className="shrink-0">{it.acao}</div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
