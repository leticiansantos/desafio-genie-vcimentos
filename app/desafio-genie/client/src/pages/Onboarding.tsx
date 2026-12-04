import { useState } from 'react';
import { ArrowRight, CalendarCheck, Lightbulb, MessageCircleQuestion, Mic, Sparkles, Trophy, UserCheck } from 'lucide-react';
import { fmtData, type Me } from '../api';
import { Wizard, type WizardSlide } from '../components/Wizard';
import { MissionIllustration } from '../components/MissionIllustrations';
import { CadastroCampos, useCadastro } from '../components/Cadastro';
import { useMe } from '../lib/me';
import { Premios } from '../components/Premios';

/** Welcome tour of the program: what it is, the seven missions, how points work, and the sign-up. */
export function Onboarding({ me }: { me: Me }) {
  const { fecharTour, recarregar } = useMe();
  const c = useCadastro(me);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const cadastrado = Boolean(me.participante);
  const r = me.regras;
  const m1 = me.missoes[0];
  const m7 = me.missoes[me.missoes.length - 1];
  const fimJan = m7 ? fmtData(m7.fecha) : '';
  const janelaPitch = m7 ? `De ${fmtData(m7.abre)} a ${fmtData(m7.fecha)}` : 'Em janeiro';
  const topo = Math.max(...Object.values(r.hackdayPos));

  const concluir = async () => {
    if (cadastrado) { fecharTour(); return; }
    setBusy(true);
    const e = await c.salvar();
    setBusy(false);
    if (e) { setErro(e); return; }
    fecharTour();
    recarregar();
    setTimeout(() => document.getElementById('chat-programa')?.scrollIntoView({ behavior: 'smooth' }), 400);
  };

  const ganhos = [
    { icon: MessageCircleQuestion, titulo: 'Primeira pergunta', pts: `+${r.registro}`, texto: 'Sua primeira pergunta respondida pelo Genie conclui o registro.' },
    { icon: CalendarCheck, titulo: 'Cada missão', pts: m1 ? `+${m1.pontosMissao} +${m1.pontosQuiz}` : '', texto: 'Missão concluída e quiz certo. A resposta do quiz está nos dados.' },
    { icon: Sparkles, titulo: 'Genie One da sua área', pts: `+${r.genieOneMes}/mês`, texto: 'Pergunte no Genie da sua área, no navegador ou no celular.' },
    { icon: Lightbulb, titulo: 'Ideia e Genie Pitch', pts: `até +${r.ideia + r.hackdayPart + (r.notaMaxPontos ?? 50) + topo}`, texto: `Ideia (+${r.ideia}), primeiro pitch avaliado (+${r.hackdayPart}), metade da sua maior nota (até +${r.notaMaxPontos ?? 50}) e top 10 (até +${topo}).` },
  ];

  const slides: WizardSlide[] = [
    {
      eyebrow: `Programa Embaixador Genie · ${me.empresaCurta}`,
      title: 'Pergunte aos dados em português, ganhe pontos e leve sua ideia ao Genie Pitch',
      description: 'Durante dezembro e janeiro, missões curtas ensinam a usar o Genie: você pergunta em linguagem natural e ele responde com os dados, mostrando a consulta usada.',
      body: (
        <div className="flex flex-col md:flex-row items-center justify-center gap-5 py-2">
          <MissionIllustration tipo="chat" />
          <ArrowRight className="hidden md:block size-5 text-muted-foreground" />
          <ul className="grid gap-2 w-full max-w-sm">
            {[
              { icon: UserCheck, t: 'Uma pergunta para entrar', d: 'O registro é a sua primeira pergunta ao Genie.' },
              { icon: CalendarCheck, t: `${me.missoes.length} missões até ${fimJan}`, d: 'Uma por semana, cada uma leva poucos minutos.' },
              { icon: Trophy, t: 'Genie Pitch e prêmios', d: `${janelaPitch}, pitch de 5 minutos para a banca de IA, mostrando a tela do Genie One. As 10 maiores notas ganham prêmios.` },
            ].map((x) => (
              <li key={x.t} className="flex items-start gap-3 rounded-xl border bg-card p-3">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]"><x.icon className="size-4" /></span>
                <span><span className="block text-sm font-medium">{x.t}</span><span className="block text-xs text-muted-foreground">{x.d}</span></span>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      eyebrow: 'Como funciona',
      title: 'Sete missões, do registro ao Genie Pitch',
      description: `Cada missão fica alguns dias aberta e o lembrete chega às 9h do dia em que ela abre. Elas contam nas janelas de dezembro (até 28/12) e de janeiro (até ${fimJan}).`,
      body: (
        <ol className="grid gap-2 sm:grid-cols-7">
          {me.missoes.map((m, i) => {
            const final = m.codigo === 'M7';
            return (
              <li key={m.codigo} className={`rounded-xl border p-3 sm:text-center ${final ? 'border-[var(--lava)] bg-[var(--lava-soft)]' : 'bg-card'}`}>
                <div className="flex sm:flex-col items-center gap-2 sm:gap-1">
                  <span className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tnum ${final ? 'bg-[var(--lava)] text-white' : 'bg-[var(--brand-soft)] text-[var(--brand)]'}`}>{final ? <Mic className="size-3.5" /> : i + 1}</span>
                  <span className="text-[11px] font-medium text-muted-foreground tnum">{fmtData(m.abre)}</span>
                </div>
                <div className="mt-1 text-xs font-medium leading-snug">{m.titulo}</div>
                <div className="mt-1 text-[10px] text-muted-foreground">{m.janela}</div>
              </li>
            );
          })}
        </ol>
      ),
    },
    {
      eyebrow: 'Pontos',
      title: 'Como você ganha pontos',
      description: 'Tudo o que você faz no app entra no placar na hora. O uso do Genie One da sua área você declara em cada missão.',
      body: (
        <div className="grid gap-3 sm:grid-cols-2">
          {ganhos.map((g) => (
            <div key={g.titulo} className="flex items-start gap-3 rounded-xl border bg-card p-4">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]"><g.icon className="size-4" /></span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-2"><span className="text-sm font-medium">{g.titulo}</span><span className="text-sm font-semibold text-[var(--brand)] tnum">{g.pts}</span></div>
                <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed">{g.texto}</p>
              </div>
            </div>
          ))}
          <p className="sm:col-span-2 text-xs text-muted-foreground">Bônus de sequência: +{r.sequencia} por fazer todas as missões de dezembro e +{r.sequencia} pelas de janeiro.</p>
          <div className="sm:col-span-2"><div className="eyebrow mb-1.5">Prêmio do Genie Pitch: kit Databricks do 1º ao 10º lugar</div><Premios mini /></div>
        </div>
      ),
    },
    cadastrado
      ? {
          eyebrow: 'Tudo pronto',
          title: 'Você já está no programa',
          description: 'Siga a missão da vez na tela inicial. Os passos mostram o que fazer e o que falta.',
          body: (() => {
            const p = me.participante;
            const feitas = me.missoes.filter((m) => m.status.concluida).length;
            const prox = me.missoes.find((m) => !m.status.concluida && m.estado !== 'encerrada');
            const tiles = [
              { label: 'Seus pontos', valor: String(p?.pontos ?? 0), nota: p?.posicao ? `${p.posicao}º lugar no placar` : 'ainda sem posição' },
              { label: 'Missões', valor: `${feitas} de ${me.missoes.length}`, nota: 'concluídas' },
              { label: prox?.estado === 'aberta' ? 'Aberta agora' : 'Próxima missão', valor: prox ? prox.codigo : '–',
                nota: prox ? `${prox.titulo} · ${prox.estado === 'aberta' ? `até ${fmtData(prox.fecha)}` : `abre em ${fmtData(prox.abre)}`}` : 'todas concluídas' },
            ];
            return (
              <div className="grid gap-3 sm:grid-cols-3">
                {tiles.map((t) => (
                  <div key={t.label} className="rounded-xl border bg-card p-4">
                    <div className="eyebrow">{t.label}</div>
                    <div className="mt-1.5 text-2xl font-semibold tracking-tight tnum">{t.valor}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{t.nota}</div>
                  </div>
                ))}
                <p className="sm:col-span-3 text-xs text-muted-foreground">Dica: adicione as missões ao seu calendário pelo menu do seu nome, no canto superior direito, ou na página Missões.</p>
              </div>
            );
          })(),
        }
      : {
          eyebrow: 'Seu primeiro passo',
          title: 'Diga quem você é',
          description: 'Depois, faça sua primeira pergunta ao Genie no chat da tela inicial. O registro fica completo com a resposta.',
          body: <CadastroCampos me={me} c={c} />,
          ready: c.pronto,
        },
  ];

  // ?tour=3 opens on the third slide (link straight to "how points work").
  const inicio = Math.max(0, (Number(new URLSearchParams(window.location.search).get('tour')) || 1) - 1);
  return <Wizard inicio={inicio} slides={slides} onClose={fecharTour} onFinish={() => void concluir()} finishLabel={cadastrado ? 'Começar' : 'Entrar no programa'} busy={busy} error={erro} />;
}
