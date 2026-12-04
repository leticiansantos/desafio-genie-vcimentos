import { useState } from 'react';
import { ArrowRight, CalendarCheck, Lightbulb, MessageCircleQuestion, Mic, Sparkles, Trophy, UserCheck } from 'lucide-react';
import { fmtData, type Me } from '../api';
import { Wizard, type WizardSlide } from '../components/Wizard';
import { MissionIllustration } from '../components/MissionIllustrations';
import { CadastroCampos, useCadastro } from '../components/Cadastro';
import { useMe } from '../lib/me';
import { Premios } from '../components/Premios';
import { useIdioma } from '../i18n';

/** Welcome tour of the program: what it is, the seven missions, how points work, and the sign-up. */
export function Onboarding({ me }: { me: Me }) {
  const { t } = useIdioma();
  const { fecharTour, recarregar } = useMe();
  const c = useCadastro(me);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const cadastrado = Boolean(me.participante);
  const r = me.regras;
  const m1 = me.missoes[0];
  const m7 = me.missoes[me.missoes.length - 1];
  const fimJan = m7 ? fmtData(m7.fecha) : '';
  const janelaPitch = m7 ? t('onboarding.boasVindas.janelaDe', { de: fmtData(m7.abre), ate: fmtData(m7.fecha) }) : t('onboarding.boasVindas.janelaJaneiro');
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
    { icon: MessageCircleQuestion, titulo: t('onboarding.ganhos.primeira.titulo'), pts: `+${r.registro}`, texto: t('onboarding.ganhos.primeira.texto') },
    { icon: CalendarCheck, titulo: t('onboarding.ganhos.missao.titulo'), pts: m1 ? `+${m1.pontosMissao} +${m1.pontosQuiz}` : '', texto: t('onboarding.ganhos.missao.texto') },
    { icon: Sparkles, titulo: t('onboarding.ganhos.genieOne.titulo'), pts: `+${r.genieOneMes}${t('onboarding.porMes')}`, texto: t('onboarding.ganhos.genieOne.texto') },
    { icon: Lightbulb, titulo: t('onboarding.ganhos.ideia.titulo'), pts: `${t('onboarding.ate')} +${r.ideia + r.hackdayPart + (r.notaMaxPontos ?? 50) + topo}`,
      texto: t('onboarding.ganhos.ideia.texto', { ideia: r.ideia, hackday: r.hackdayPart, nota: r.notaMaxPontos ?? 50, topo }) },
  ];

  const slides: WizardSlide[] = [
    {
      eyebrow: t('onboarding.eyebrow', { empresa: me.empresaCurta }),
      title: t('onboarding.boasVindas.titulo'),
      description: t('onboarding.boasVindas.descricao'),
      body: (
        <div className="flex flex-col md:flex-row items-center justify-center gap-5 py-2">
          <MissionIllustration tipo="chat" />
          <ArrowRight className="hidden md:block size-5 text-muted-foreground" />
          <ul className="grid gap-2 w-full max-w-sm">
            {[
              { icon: UserCheck, t: t('onboarding.boasVindas.registro.titulo'), d: t('onboarding.boasVindas.registro.descricao') },
              { icon: CalendarCheck, t: t('onboarding.boasVindas.missoes.titulo', { n: me.missoes.length, fim: fimJan }), d: t('onboarding.boasVindas.missoes.descricao') },
              { icon: Trophy, t: t('onboarding.boasVindas.pitch.titulo'), d: t('onboarding.boasVindas.pitch.descricao', { janela: janelaPitch }) },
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
      eyebrow: t('onboarding.missoes.eyebrow'),
      title: t('onboarding.missoes.titulo'),
      description: t('onboarding.missoes.descricao', { fim: fimJan }),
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
      eyebrow: t('onboarding.pontos.eyebrow'),
      title: t('onboarding.pontos.titulo'),
      description: t('onboarding.pontos.descricao'),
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
          <p className="sm:col-span-2 text-xs text-muted-foreground">{t('onboarding.pontos.bonus', { pontos: r.sequencia })}</p>
          <div className="sm:col-span-2"><div className="eyebrow mb-1.5">{t('onboarding.pontos.premio')}</div><Premios mini /></div>
        </div>
      ),
    },
    cadastrado
      ? {
          eyebrow: t('onboarding.pronto.eyebrow'),
          title: t('onboarding.pronto.titulo'),
          description: t('onboarding.pronto.descricao'),
          body: (() => {
            const p = me.participante;
            const feitas = me.missoes.filter((m) => m.status.concluida).length;
            const prox = me.missoes.find((m) => !m.status.concluida && m.estado !== 'encerrada');
            const tiles = [
              { label: t('onboarding.pronto.seusPontos'), valor: String(p?.pontos ?? 0), nota: p?.posicao ? t('onboarding.pronto.posicao', { posicao: p.posicao }) : t('onboarding.pronto.semPosicao') },
              { label: t('onboarding.pronto.missoes'), valor: t('onboarding.pronto.feitas', { feitas, total: me.missoes.length }), nota: t('onboarding.pronto.concluidas') },
              { label: prox?.estado === 'aberta' ? t('onboarding.pronto.abertaAgora') : t('onboarding.pronto.proxima'), valor: prox ? prox.codigo : '-',
                nota: prox ? `${prox.titulo} · ${prox.estado === 'aberta' ? t('onboarding.pronto.ateData', { data: fmtData(prox.fecha) }) : t('onboarding.pronto.abreEm', { data: fmtData(prox.abre) })}` : t('onboarding.pronto.tudoConcluido') },
            ];
            return (
              <div className="grid gap-3 sm:grid-cols-3">
                {tiles.map((k) => (
                  <div key={k.label} className="rounded-xl border bg-card p-4">
                    <div className="eyebrow">{k.label}</div>
                    <div className="mt-1.5 text-2xl font-semibold tracking-tight tnum">{k.valor}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{k.nota}</div>
                  </div>
                ))}
                <p className="sm:col-span-3 text-xs text-muted-foreground">{t('onboarding.pronto.dica')}</p>
              </div>
            );
          })(),
        }
      : {
          eyebrow: t('onboarding.primeiroPasso.eyebrow'),
          title: t('onboarding.primeiroPasso.titulo'),
          description: t('onboarding.primeiroPasso.descricao'),
          body: <CadastroCampos me={me} c={c} />,
          ready: c.pronto,
        },
  ];

  // ?tour=3 opens on the third slide (link straight to "how points work").
  const inicio = Math.max(0, (Number(new URLSearchParams(window.location.search).get('tour')) || 1) - 1);
  return <Wizard inicio={inicio} slides={slides} onClose={fecharTour} onFinish={() => void concluir()} finishLabel={cadastrado ? t('onboarding.comecar') : t('onboarding.entrar')} busy={busy} error={erro} />;
}
