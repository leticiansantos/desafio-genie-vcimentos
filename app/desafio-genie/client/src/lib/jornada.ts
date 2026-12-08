import { fmtData, hojeParam, type Me, type MissaoView } from '../api';
import { idiomaAtual, t } from '../i18n';

/** Steps of a mission in the order the guide shows them (same ids as the guide: `passo-<id>`). */
export type PassoId = 'pergunta' | 'quiz' | 'tarefa' | 'ideia' | 'treino' | 'pitch' | 'genieone';
export interface PassoResumo { id: PassoId; titulo: string; feito: boolean }

export function passosDaMissao(me: Me, m: MissaoView): PassoResumo[] {
  const s = m.status;
  const p: PassoResumo[] = [];
  if (m.codigo !== 'M7') p.push({ id: 'pergunta', titulo: t('inicio.passo.pergunta'), feito: s.perguntaOk });
  if (m.quiz) p.push({ id: 'quiz', titulo: t('inicio.passo.quiz'), feito: s.quizOk });
  if (m.codigo === 'M2') p.push({ id: 'tarefa', titulo: t('inicio.passo.tarefa'), feito: s.tarefa });
  if (m.codigo === 'M5') p.push({ id: 'ideia', titulo: t('inicio.passo.ideia'), feito: Boolean(me.ideia) });
  if (m.codigo === 'M6') p.push({ id: 'treino', titulo: t('inicio.passo.treino'), feito: me.pitchTreino });
  if (m.codigo === 'M7') p.push({ id: 'pitch', titulo: t('inicio.passo.pitch'), feito: me.pitchAvaliado });
  p.push({ id: 'genieone', titulo: t('inicio.passo.genieone'), feito: s.genieOne });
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
  const genieOne: Acao | undefined = me.genieOneUrl ? { rotulo: t('inicio.jornada.perguntarGenieOne'), href: me.genieOneUrl, externo: true } : undefined;
  if (!p) return { fase: 'cadastro', eyebrow: t('inicio.jornada.cadastroEyebrow'), titulo: t('inicio.jornada.cadastroTitulo'), texto: t('inicio.jornada.cadastroTexto'), acao: { rotulo: t('inicio.jornada.entrarPrograma'), alvo: 'cadastro' } };
  if (!p.registrado) return { fase: 'primeira', eyebrow: t('inicio.jornada.primeiraEyebrow'), titulo: t('inicio.jornada.primeiraTitulo'), texto: t('inicio.jornada.primeiraTexto', { pontos: me.regras.registro }), acao: { rotulo: t('inicio.jornada.fazerMinhaPergunta'), alvo: 'chat-programa' } };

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
      fase: 'passo',
      eyebrow: t('inicio.jornada.passoEyebrow', { codigo: m.codigo, data: fmtData(m.fecha), feitos, total: passos.length }),
      titulo: pend.titulo,
      texto: t('inicio.jornada.passoTexto', { titulo: m.titulo, detalhe: noPitch ? t('inicio.jornada.detalhePitch') : t('inicio.jornada.detalheGuia') }),
      acao: noPitch ? { rotulo: t('inicio.jornada.irPitch'), para: rota('/pitch') } : { rotulo: t('inicio.jornada.fazerAgora'), alvo: `passo-${pend.id}` },
      missao: m, passo: pend, feitos, total: passos.length,
    };
  }

  const proxima = me.missoes.find((m) => m.estado === 'bloqueada' && !m.status.concluida);
  const aguardando = me.missoes.find((m) => m.aguardando);
  if (aguardando) return { fase: 'aguardando', eyebrow: t('inicio.jornada.aguardandoEyebrow', { codigo: aguardando.codigo }), titulo: aguardando.titulo, texto: t('inicio.jornada.aguardandoTexto'), acao: genieOne, missao: aguardando };
  const ultima = abertas[0];
  if (ultima) {
    return {
      fase: 'completa',
      eyebrow: t('inicio.jornada.completaEyebrow', { codigo: ultima.codigo }),
      titulo: proxima ? t('inicio.proximaEm', { codigo: proxima.codigo, data: fmtData(proxima.abre) }) : t('inicio.jornada.completaTudo'),
      texto: proxima ? t('inicio.jornada.completaTexto', { titulo: proxima.titulo }) : t('inicio.jornada.completaFim'),
      acao: proxima ? { rotulo: t('inicio.jornada.lembrarCalendario'), href: `/api/calendario.ics?lang=${idiomaAtual()}` } : { rotulo: t('inicio.jornada.verRanking'), para: rota('/placar') },
      secundaria: genieOne, missao: ultima,
    };
  }
  if (proxima) return {
    fase: 'entre',
    eyebrow: t('inicio.jornada.entreEyebrow'),
    titulo: t('inicio.proximaEm', { codigo: proxima.codigo, data: fmtData(proxima.abre) }),
    texto: t('inicio.jornada.entreTexto', { titulo: proxima.titulo, ini: fmtData(proxima.abre), fim: fmtData(proxima.fecha) }),
    acao: genieOne ?? { rotulo: t('inicio.jornada.verMissoes'), para: rota('/missoes') },
    secundaria: { rotulo: t('inicio.jornada.lembrarCalendario'), href: `/api/calendario.ics?lang=${idiomaAtual()}` },
    missao: proxima,
  };
  return { fase: 'fim', eyebrow: t('inicio.jornada.fimEyebrow'), titulo: t('inicio.jornada.fimTitulo'), texto: t('inicio.jornada.fimTexto'), acao: { rotulo: t('inicio.jornada.verRanking'), para: rota('/placar') } };
}

/** Per-person keys in the browser: tours already seen and the snapshot of the last visit. */
const chave = (email: string, k: string) => `missoes-genie:${email}:${k}`;
function ler<T>(k: string): T | null {
  try { const v = window.localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
}
function gravar(k: string, v: unknown) {
  try { window.localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: no memory, the app still works */ }
}

// Without browser storage (private mode, blocked) a closed tour would open again on the next render: remember in memory too.
const vistosNaSessao = new Set<string>();
export const jaViu = (email: string, tour: string) => vistosNaSessao.has(chave(email, `tour:${tour}`)) || Boolean(ler<boolean>(chave(email, `tour:${tour}`)));
export const marcarVisto = (email: string, tour: string) => { vistosNaSessao.add(chave(email, `tour:${tour}`)); gravar(chave(email, `tour:${tour}`), true); };

interface Retrato { pontos: number; posicao: number | null; abertas: string[] }
/** Simulated dates keep their own snapshot so an ambassador testing does not change the real one. */
const chaveRetrato = (email: string) => chave(email, hojeParam() ? 'retrato-simulado' : 'retrato');

/** One line of "what changed": a text key and its values, translated where it is shown (so a language change applies). */
export interface Novidade { chave: string; vars: Record<string, string | number> }

/** What changed since the last visit (up to three lines). Empty on the first visit. */
export function novidades(me: Me): Novidade[] {
  const p = me.participante;
  const antes = ler<Retrato>(chaveRetrato(me.email));
  if (!antes || !Array.isArray(antes.abertas) || !p?.registrado) return [];
  const out: Novidade[] = [];
  const novas = me.missoes.filter((m) => m.estado === 'aberta' && !antes.abertas.includes(m.codigo));
  const primeira = novas[0];
  if (primeira && novas.length === 1) out.push({ chave: 'inicio.novidade.abriu', vars: { codigo: primeira.codigo, titulo: primeira.titulo } });
  else if (novas.length) out.push({ chave: 'inicio.novidade.abriram', vars: { codigos: novas.map((m) => m.codigo).join(t('inicio.eLista')) } });
  if (p.pontos > antes.pontos) out.push({ chave: 'inicio.novidade.pontos', vars: { pontos: p.pontos - antes.pontos } });
  if (p.posicao && antes.posicao && p.posicao < antes.posicao) out.push({ chave: 'inicio.novidade.subiu', vars: { posicao: p.posicao } });
  else if (p.posicao && antes.posicao && p.posicao > antes.posicao) out.push({ chave: 'inicio.novidade.caiu', vars: { posicao: p.posicao } });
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
