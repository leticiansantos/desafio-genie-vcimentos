import { fmtData, hojeParam, type Me, type MissaoView } from '../api';

/** Steps of a mission in the order the guide shows them (same ids as the guide: `passo-<id>`). */
export type PassoId = 'pergunta' | 'quiz' | 'tarefa' | 'ideia' | 'treino' | 'pitch' | 'genieone';
export interface PassoResumo { id: PassoId; titulo: string; feito: boolean }

export function passosDaMissao(me: Me, m: MissaoView): PassoResumo[] {
  const s = m.status;
  const p: PassoResumo[] = [];
  if (m.codigo !== 'M7') p.push({ id: 'pergunta', titulo: 'Fazer uma pergunta ao Genie do programa', feito: s.perguntaOk });
  if (m.quiz) p.push({ id: 'quiz', titulo: 'Responder o quiz', feito: s.quizOk });
  if (m.codigo === 'M2') p.push({ id: 'tarefa', titulo: 'Criar a tarefa agendada no Genie One', feito: s.tarefa });
  if (m.codigo === 'M5') p.push({ id: 'ideia', titulo: 'Enviar sua ideia para o Genie Pitch', feito: Boolean(me.ideia) });
  if (m.codigo === 'M6') p.push({ id: 'treino', titulo: 'Treinar o pitch com a banca', feito: me.pitchTreino });
  if (m.codigo === 'M7') p.push({ id: 'pitch', titulo: 'Fazer o Genie Pitch avaliado', feito: me.pitchAvaliado });
  p.push({ id: 'genieone', titulo: 'Perguntar no Genie One da sua área', feito: s.genieOne });
  return p;
}

export interface Acao {
  rotulo: string;
  /** Route inside the app (the simulated date is kept). */
  para?: string;
  /** Element id on the current page to scroll to. */
  alvo?: string;
  /** Plain link (calendar file, Genie One). */
  href?: string;
  externo?: boolean;
}

export type Fase = 'cadastro' | 'primeira' | 'passo' | 'completa' | 'aguardando' | 'entre' | 'fim';
export interface ProximoPasso {
  fase: Fase;
  eyebrow: string;
  titulo: string;
  texto: string;
  acao?: Acao;
  secundaria?: Acao;
  missao?: MissaoView;
  passo?: PassoResumo;
  feitos?: number;
  total?: number;
}

const rota = (path: string) => path + hojeParam();

/** What the person should do now, from /api/me only. The home panel, the guide and the tours all read this. */
export function proximoPasso(me: Me): ProximoPasso {
  const p = me.participante;
  const genieOne: Acao | undefined = me.genieOneUrl ? { rotulo: 'Perguntar no Genie One', href: me.genieOneUrl, externo: true } : undefined;
  if (!p) return { fase: 'cadastro', eyebrow: 'Primeiro passo', titulo: 'Diga quem você é', texto: 'Nome e área, em menos de um minuto. Depois vem a sua primeira pergunta ao Genie.', acao: { rotulo: 'Entrar no programa', alvo: 'cadastro' } };
  if (!p.registrado) return { fase: 'primeira', eyebrow: 'Falta só um passo', titulo: 'Faça sua primeira pergunta ao Genie', texto: `A primeira resposta do Genie conclui o registro e vale +${me.regras.registro} pontos.`, acao: { rotulo: 'Fazer minha pergunta', alvo: 'chat-programa' } };

  const abertas = me.missoes.filter((m) => m.estado === 'aberta');
  // The current mission first, then any other open one (M3 overlaps the January missions).
  abertas.sort((a, b) => Number(b.codigo === me.missaoAtual) - Number(a.codigo === me.missaoAtual));
  for (const m of abertas) {
    const passos = passosDaMissao(me, m);
    const pend = passos.find((x) => !x.feito);
    if (!pend) continue;
    const feitos = passos.filter((x) => x.feito).length;
    const noPitch = pend.id === 'treino' || pend.id === 'pitch';
    return {
      fase: 'passo', eyebrow: `${m.codigo} aberta até ${fmtData(m.fecha)} · ${feitos} de ${passos.length} passos`, titulo: pend.titulo,
      texto: `${m.titulo}. ${noPitch ? 'É na página Pitch, no computador, com a tela do Genie One.' : 'Os passos estão logo abaixo, na missão da vez.'}`,
      acao: noPitch ? { rotulo: 'Ir para o Pitch', para: rota('/pitch') } : { rotulo: 'Fazer agora', alvo: `passo-${pend.id}` },
      missao: m, passo: pend, feitos, total: passos.length,
    };
  }

  const proxima = me.missoes.find((m) => m.estado === 'bloqueada' && !m.status.concluida);
  const aguardando = me.missoes.find((m) => m.aguardando);
  if (aguardando) return { fase: 'aguardando', eyebrow: `${aguardando.codigo} abre hoje`, titulo: aguardando.titulo, texto: 'Os embaixadores abrem a missão hoje e avisam no Teams. Enquanto isso, pergunte no Genie One da sua área: também conta.', acao: genieOne, missao: aguardando };
  const ultima = abertas[0];
  if (ultima) {
    return {
      fase: 'completa', eyebrow: `${ultima.codigo} completa`, titulo: proxima ? `Próxima: ${proxima.codigo} em ${fmtData(proxima.abre)}` : 'Você fez tudo o que estava aberto',
      texto: proxima ? `${proxima.titulo}. Até lá, use o Genie One no dia a dia e veja os vídeos da área Aprenda.` : 'Acompanhe o ranking e a Comunidade.',
      acao: proxima ? { rotulo: 'Lembrar no calendário', href: '/api/calendario.ics' } : { rotulo: 'Ver o ranking', para: rota('/placar') },
      secundaria: genieOne, missao: ultima,
    };
  }
  if (proxima) return { fase: 'entre', eyebrow: 'Nenhuma missão aberta hoje', titulo: `Próxima: ${proxima.codigo} em ${fmtData(proxima.abre)}`, texto: `${proxima.titulo}, de ${fmtData(proxima.abre)} a ${fmtData(proxima.fecha)}. Enquanto isso, pergunte ao Genie da sua área no Genie One: isso também conta.`, acao: genieOne ?? { rotulo: 'Ver as missões', para: rota('/missoes') }, secundaria: { rotulo: 'Lembrar no calendário', href: '/api/calendario.ics' }, missao: proxima };
  return { fase: 'fim', eyebrow: 'Programa encerrado', titulo: 'Obrigado por participar!', texto: 'Veja sua posição final e as conquistas que você ganhou.', acao: { rotulo: 'Ver o ranking', para: rota('/placar') } };
}

/** Per-person keys in the browser: tours already seen and the snapshot of the last visit. */
const chave = (email: string, k: string) => `missoes-genie:${email}:${k}`;
function ler<T>(k: string): T | null {
  try { const v = window.localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
}
function gravar(k: string, v: unknown) {
  try { window.localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: no memory, the app still works */ }
}

export const jaViu = (email: string, tour: string) => Boolean(ler<boolean>(chave(email, `tour:${tour}`)));
export const marcarVisto = (email: string, tour: string) => gravar(chave(email, `tour:${tour}`), true);

interface Retrato { pontos: number; posicao: number | null; abertas: string[] }
/** Simulated dates keep their own snapshot so an ambassador testing does not change the real one. */
const chaveRetrato = (email: string) => chave(email, hojeParam() ? 'retrato-simulado' : 'retrato');

/** What changed since the last visit (up to three lines). Empty on the first visit. */
export function novidades(me: Me): string[] {
  const p = me.participante;
  const antes = ler<Retrato>(chaveRetrato(me.email));
  if (!antes || !p?.registrado) return [];
  const out: string[] = [];
  const novas = me.missoes.filter((m) => m.estado === 'aberta' && !antes.abertas.includes(m.codigo));
  if (novas.length) out.push(novas.length === 1 ? `A ${novas[0]?.codigo} abriu: ${novas[0]?.titulo}` : `Abriram ${novas.map((m) => m.codigo).join(' e ')}`);
  if (p.pontos > antes.pontos) out.push(`Você ganhou +${p.pontos - antes.pontos} pontos`);
  if (p.posicao && antes.posicao && p.posicao < antes.posicao) out.push(`Você subiu para ${p.posicao}º no placar`);
  else if (p.posicao && antes.posicao && p.posicao > antes.posicao) out.push(`Você caiu para ${p.posicao}º: uma missão em dia recupera`);
  return out.slice(0, 3);
}

export function guardarRetrato(me: Me) {
  const p = me.participante;
  if (!p?.registrado) return;
  gravar(chaveRetrato(me.email), { pontos: p.pontos, posicao: p.posicao, abertas: me.missoes.filter((m) => m.estado === 'aberta').map((m) => m.codigo) } satisfies Retrato);
}

/** Scroll to an element of the page and give it a short highlight. */
export function irPara(id: string) {
  const el = document.getElementById(id);
  if (!el) return false;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('destaque-pulso');
  window.setTimeout(() => el.classList.remove('destaque-pulso'), 1800);
  return true;
}
