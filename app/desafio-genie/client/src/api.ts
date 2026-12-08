import { z } from 'zod';
import { idiomaAtual } from './i18n';

const StatusSchema = z.object({
  perguntaOk: z.boolean(), quizOk: z.boolean(), quizTentativas: z.number(), genieOne: z.boolean(), tarefa: z.boolean(), concluida: z.boolean(),
});
const MissaoSchema = z.object({
  codigo: z.string(), titulo: z.string(), abre: z.string(), fecha: z.string(), janela: z.string(), tema: z.string(),
  pontosMissao: z.number(), pontosQuiz: z.number(), estado: z.enum(['bloqueada', 'aberta', 'encerrada']),
  modo: z.enum(['auto', 'manual']).default('auto'), aguardando: z.boolean().default(false),
  quiz: z.object({ pergunta: z.string(), dica: z.string(), opcoes: z.array(z.string()) }).nullable(),
  status: StatusSchema,
});
export const MeSchema = z.object({
  pendentesModeracao: z.number().default(0), meta: z.number().default(300), programaInicio: z.string().default(''), programaFim: z.string().default(''),
  operacao: z.object({ rotulo: z.string(), linhaExemplo: z.string(), perguntaExemplo: z.string().default('Qual linha produziu mais toneladas em novembro?'), ilustracao: z.string().default('com a maior tonelagem'),
    boasPerguntas: z.array(z.object({ ruim: z.string(), bom: z.string(), porque: z.string() })).default([]) })
    .default({ rotulo: 'usina fictícia', linhaExemplo: 'Laminação a Quente', perguntaExemplo: 'Qual linha produziu mais toneladas em novembro?', ilustracao: 'com a maior tonelagem', boasPerguntas: [] }),
  email: z.string(), hoje: z.string(), empresa: z.string(), empresaCurta: z.string(), embaixadores: z.array(z.string()), areas: z.array(z.string()),
  embaixador: z.boolean(), genieOneUrl: z.string(), logo: z.string().nullable(), corDestaque: z.string().nullable(), boasVindas: z.string(), tourVisto: z.boolean(), idioma: z.enum(['pt', 'en', 'es']).nullable().default(null), perguntas: z.object({ custoVisivel: z.boolean(), moeda: z.enum(['USD', 'BRL']), cambio: z.number(), dicas: z.boolean() })
    .default({ custoVisivel: true, moeda: 'USD', cambio: 5.5, dicas: true }), setupPendente: z.boolean().default(false), jornada: z.enum(['missoes', 'dados']).default('missoes'), datasJornada: z.object({ fase1Fim: z.string(), fase2Inicio: z.string(), fase2Fim: z.string() }).nullable().default(null), textosMarca: z.record(z.string(), z.record(z.string(), z.string())).nullable().default(null),
  programa: z.object({ nome: z.string(), resumo: z.string(), chamada: z.string(), link: z.string().nullable(), fonte: z.string().nullable(), imagem: z.string().nullable(), logo: z.boolean().default(false),
    itens: z.array(z.object({ titulo: z.string(), texto: z.string() })), numeros: z.array(z.object({ valor: z.string(), rotulo: z.string() })) }).nullable().default(null), genieGeral: z.boolean().default(false), genieGeralUrl: z.string().nullable().default(null), perguntasAgente: z.array(z.string()).default([]), fotoCamiseta: z.boolean().default(false), fotoCamisetaUrl: z.string().nullable().default(null), chatDados: z.boolean().default(false), casos: z.boolean().default(false), dadosAbas: z.array(z.string()).default(['casos', 'chat', 'ontologia', 'mapa']),
  regras: z.object({ pesquisaCaso: z.number().default(30), registro: z.number(), genieOneMes: z.number(), tarefa: z.number(), sequencia: z.number(), ideia: z.number(), hackdayPart: z.number(), notaMaxPontos: z.number().optional(), destaque: z.number().default(20),
    hackdayPos: z.record(z.string(), z.number()), hackdayPosDemais: z.number() }),
  participante: z.object({ nome: z.string(), area: z.string(), registrado: z.boolean(), pontos: z.number(),
    detalhes: z.record(z.string(), z.number()), posicao: z.number().nullable() }).nullable(),
  totalParticipantes: z.number(), missaoAtual: z.string().nullable(),
  ideia: z.object({ titulo: z.string(), problema: z.string(), pergunta: z.string(), resultado: z.string() }).nullable(),
  pitchTreino: z.boolean(), pitchAvaliado: z.boolean(),
  missoes: z.array(MissaoSchema),
});
export type Me = z.infer<typeof MeSchema>;
export type MissaoView = z.infer<typeof MissaoSchema>;

export const PlacarSchema = z.object({
  pessoas: z.array(z.object({ posicao: z.number(), nome: z.string(), area: z.string(), pontos: z.number(), alcancadoEm: z.string().nullish(), eu: z.boolean() })),
  eu: z.object({ posicao: z.number(), pontos: z.number(), acima: z.number().nullable() }).nullable(),
  areas: z.array(z.object({ area: z.string(), pessoas: z.number(), pontos: z.number(), media: z.number() })),
  total: z.number(),
});
export type Placar = z.infer<typeof PlacarSchema>;

export const SobreSchema = z.object({
  meta: z.number().default(300),
  empresa: z.string(), empresaCurta: z.string(), embaixadores: z.array(z.string()), objetivo: z.string(),
  premios: z.array(z.object({ titulo: z.string(), texto: z.string(), imagem: z.string().optional() })), canalTeams: z.string(),
  programa: z.array(z.object({ item: z.string(), valor: z.string() })),
  regras: z.array(z.object({ acao: z.string(), pontos: z.number(), observacao: z.string() })),
  regulamento: z.array(z.string()), regulamentoReferencia: z.boolean().default(false), faq: z.array(z.object({ pergunta: z.string(), resposta: z.string() })),
});
export type Sobre = z.infer<typeof SobreSchema>;

export const ConquistasSchema = z.object({
  empresaCurta: z.string(),
  conquistas: z.array(z.object({
    id: z.string(), missoes: z.array(z.string()), titulo: z.string(), criterio: z.string(), icone: z.string(), cor: z.string(), ganho: z.boolean(),
    quando: z.string().nullable(), progresso: z.object({ atual: z.number(), meta: z.number() }).optional(), detalhe: z.string().nullable().optional(),
  })),
});
export type Conquista = z.infer<typeof ConquistasSchema>['conquistas'][number];

const PublicacaoSchema = z.object({
  id: z.string(), tipo: z.string(), titulo: z.string(), texto: z.string(), pergunta: z.string().nullable(), status: z.string(),
  motivo: z.string().nullable(), destaque: z.string().nullable(), criadoEm: z.string(), nome: z.string(), area: z.string(),
  uteis: z.number(), meu: z.boolean(), reagi: z.boolean(),
});
export type Publicacao = z.infer<typeof PublicacaoSchema>;
export const ComunidadeSchema = z.object({
  publicacoes: z.array(PublicacaoSchema), minhas: z.array(PublicacaoSchema),
  hall: z.object({
    lideres: z.array(z.object({ posicao: z.number(), nome: z.string(), area: z.string(), pontos: z.number() })),
    hackday: z.array(z.object({ posicao: z.number(), nome: z.string(), area: z.string(), nota: z.number() })), hackdayProvisorio: z.boolean(),
  }),
  pontosDestaque: z.number(),
});
export type Comunidade = z.infer<typeof ComunidadeSchema>;
export const ModeracaoSchema = z.array(PublicacaoSchema.extend({ email: z.string(), moderadoPor: z.string().nullable() }));
export type ItemModeracao = z.infer<typeof ModeracaoSchema>[number];

export const AprendaSchema = z.object({
  videos: z.array(z.object({ id: z.string(), titulo: z.string(), resumo: z.string(), nivel: z.string(), comecar: z.boolean().default(false), minutos: z.number().nullable(), visto: z.boolean() })),
  cursos: z.array(z.object({ titulo: z.string(), publico: z.string(), duracao: z.string(), detalhe: z.string(), url: z.string(), gratuito: z.boolean() })),
  vistos: z.number(), metaBadge: z.number(),
});
export type Aprenda = z.infer<typeof AprendaSchema>;
export type Video = Aprenda['videos'][number];
export const AdminVideosSchema = z.array(z.object({ id: z.string(), titulo: z.string(), resumo: z.string(), nivel: z.string(), extra: z.boolean(), oculto: z.boolean(), vistos: z.number() }));
export type AdminVideo = z.infer<typeof AdminVideosSchema>[number];

const CriterioSchema = z.object({ id: z.string(), nome: z.string(), peso: z.number(), procura: z.string(), regra: z.string() });
export const PitchConfigSchema = z.object({
  rubrica: z.array(CriterioSchema), duracaoMax: z.number(), abertura: z.string(), encerramento: z.string(), exemplo: z.string(),
  janela: z.object({ abre: z.string(), fecha: z.string() }), aberto: z.boolean(), treinoAberto: z.boolean().optional(), hoje: z.string(), temFala: z.boolean(), temVoz: z.boolean(),
});
export type PitchConfig = z.infer<typeof PitchConfigSchema>;
export const AvaliacaoSchema = z.object({
  caso: z.string(), nota: z.number(),
  criterios: z.array(z.object({ id: z.string(), nota: z.number(), evidencia: z.string(), faltou: z.string(), comentario: z.string() })),
  pontos_fortes: z.array(z.string()), melhorias: z.array(z.string()),
});
export type Avaliacao = z.infer<typeof AvaliacaoSchema>;
export const PitchSchema = z.object({
  id: z.string(), modo: z.string(), status: z.string(), iniciadoEm: z.string(), duracao: z.number(), caso: z.string(), nota: z.number().nullable(),
  transcricao: z.string(), telas: z.array(z.string()), avaliacao: AvaliacaoSchema.nullable().catch(null), motivo: z.string().nullable(),
});
export type Pitch = z.infer<typeof PitchSchema>;
export const MeusPitchesSchema = z.object({ pitches: z.array(PitchSchema), melhor: z.number().nullable(), posicao: z.number().nullable(), totalRanking: z.number(), provisorio: z.boolean() });

export function hojeParam(): string {
  const h = new URLSearchParams(window.location.search).get('hoje');
  return h ? `?hoje=${encodeURIComponent(h)}` : '';
}

export async function getJson<T>(url: string, schema: z.ZodType<T>): Promise<T> {
  let r: Response;
  try { r = await fetch(url, { headers: { Accept: 'application/json', 'X-Idioma': idiomaAtual() } }); }
  catch { throw new Error(ERRO_REDE); }
  const j: unknown = await r.json().catch(() => null);
  if (!r.ok) throw new Error(RespSchema.safeParse(j).data?.error || `HTTP ${r.status}`);
  const p = schema.safeParse(j);
  if (!p.success) throw new Error('Resposta inesperada do servidor');
  return p.data;
}

const RespSchema = z.object({ error: z.string().optional(), correta: z.boolean().optional(), registrouAgora: z.boolean().optional() });
export type Resp = z.infer<typeof RespSchema> & { ok: boolean };

/** Message for a request that never reached the server (network down, VPN, expired session redirect). */
export const ERRO_REDE = 'Sem conexão com o app agora. Confira a internet e tente de novo.';
export async function post(url: string, body: unknown, method: 'POST' | 'DELETE' = 'POST'): Promise<Resp> {
  let r: Response;
  try { r = await fetch(url + hojeParam(), { method, headers: { 'Content-Type': 'application/json', 'X-Idioma': idiomaAtual() }, body: JSON.stringify(body) }); }
  catch { return { ok: false, error: ERRO_REDE }; }
  const j: unknown = await r.json().catch(() => ({}));
  const d = RespSchema.safeParse(j).data ?? {};
  if (!r.ok) return { ok: false, error: d.error || `HTTP ${r.status}` };
  return { ...d, ok: true };
}

/** POST that also returns the parsed body (for screens that redraw from the server answer). */
export async function postJson<T>(url: string, body: unknown, schema: z.ZodType<T>): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  let r: Response;
  try { r = await fetch(url + hojeParam(), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Idioma': idiomaAtual() }, body: JSON.stringify(body) }); }
  catch { return { ok: false, error: ERRO_REDE }; }
  const j: unknown = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: RespSchema.safeParse(j).data?.error || `HTTP ${r.status}` };
  const p = schema.safeParse(j);
  return p.success ? { ok: true, data: p.data } : { ok: false, error: 'Resposta inesperada do servidor' };
}

/** Day and month of an ISO date: DD/MM in Portuguese and Spanish, MM/DD in English. */
export const fmtData = (iso: string) => { const [, m, d] = iso.split('-'); return idiomaAtual() === 'en' ? `${m}/${d}` : `${d}/${m}`; };
