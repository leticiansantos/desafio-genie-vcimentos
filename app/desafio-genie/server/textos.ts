import type { NextFunction, Request, Response } from 'express';

/**
 * Server messages that reach participants, in English and Spanish. The routes keep writing Portuguese; a single
 * middleware swaps the "error" text on the way out when the browser asks for another language (X-Idioma header).
 * Messages only ambassadors see stay in Portuguese (their area is in Portuguese).
 */
export type Idioma = 'pt' | 'en' | 'es';
export const idiomaDe = (req: Request): Idioma => {
  const h = String(req.header('x-idioma') ?? '').slice(0, 2).toLowerCase();
  return h === 'en' || h === 'es' ? h : 'pt';
};

const ERROS: Record<string, { en: string; es: string }> = {
  'Erro interno': { en: 'Internal error', es: 'Error interno' },
  'Sessão sem usuário identificado': { en: 'Session without an identified user', es: 'Sesión sin usuario identificado' },
  'O banco do app não está pronto. Avise os embaixadores.': { en: 'The app database is not ready. Let the ambassadors know.', es: 'La base de datos de la app no está lista. Avise a los embajadores.' },
  'O programa ainda está sendo configurado pelos embaixadores': { en: 'The ambassadors are still setting up the program', es: 'Los embajadores todavía están configurando el programa' },
  'Informe nome e área e aceite aparecer no placar e na comunidade': { en: 'Enter your name and area, and agree to appear on the leaderboard and in the community', es: 'Indique su nombre y área, y acepte aparecer en el ranking y en la comunidad' },
  'Pergunta inválida': { en: 'Invalid question', es: 'Pregunta no válida' },
  'Faça o cadastro primeiro': { en: 'Sign up first', es: 'Regístrese primero' },
  'Missão não encontrada': { en: 'Mission not found', es: 'Misión no encontrada' },
  'Esta missão não está aberta hoje': { en: 'This mission is not open today', es: 'Esta misión no está abierta hoy' },
  'Resposta inválida': { en: 'Invalid answer', es: 'Respuesta no válida' },
  'Primeiro faça uma pergunta ao Genie nesta missão': { en: 'First ask Genie a question in this mission', es: 'Primero haga una pregunta a Genie en esta misión' },
  'Escreva a pergunta que você fez no Genie One (pelo menos 5 caracteres)': { en: 'Write the question you asked in Genie One (at least 5 characters)', es: 'Escriba la pregunta que hizo en Genie One (al menos 5 caracteres)' },
  'A tarefa agendada vale na M2': { en: 'The scheduled task counts in M2', es: 'La tarea programada vale en la M2' },
  'A ideia é enviada na M5': { en: 'The idea is sent in M5', es: 'La idea se envía en la M5' },
  'Preencha título, problema, pergunta e resultado': { en: 'Fill in title, problem, question and result', es: 'Complete título, problema, pregunta y resultado' },
  'Confirme a saída do programa': { en: 'Confirm that you are leaving the program', es: 'Confirme la salida del programa' },
  'Idioma inválido': { en: 'Invalid language', es: 'Idioma no válido' },
  'Conclua o registro com uma pergunta ao Genie antes de publicar': { en: 'Finish signing up with a question to Genie before posting', es: 'Complete el registro con una pregunta a Genie antes de publicar' },
  'Título de 3 a 120 caracteres, texto de 10 a 600 e a pergunta ao Genie (5 a 300), sem HTML': { en: 'Title of 3 to 120 characters, text of 10 to 600 and the question to Genie (5 to 300), no HTML', es: 'Título de 3 a 120 caracteres, texto de 10 a 600 y la pregunta a Genie (5 a 300), sin HTML' },
  'Publicação inválida': { en: 'Invalid post', es: 'Publicación no válida' },
  'Publicação não encontrada': { en: 'Post not found', es: 'Publicación no encontrada' },
  'Não vale marcar a própria publicação': { en: 'You cannot mark your own post', es: 'No vale marcar su propia publicación' },
  'Vídeo não encontrado': { en: 'Video not found', es: 'Video no encontrado' },
  // Genie Pitch
  'Ideia não encontrada': { en: 'Idea not found', es: 'Idea no encontrada' },
  'Modo inválido': { en: 'Invalid mode', es: 'Modo no válido' },
  'Esta instalação ainda não tem o modelo de fala configurado': { en: 'This installation does not have the speech model set up yet', es: 'Esta instalación todavía no tiene el modelo de voz configurado' },
  'Conclua o registro com uma pergunta ao Genie antes de apresentar a sua ideia': { en: 'Finish signing up with a question to Genie before presenting your idea', es: 'Complete el registro con una pregunta a Genie antes de presentar su idea' },
  'Apresentação já encerrada': { en: 'Presentation already finished', es: 'Presentación ya finalizada' },
  'Trecho inválido': { en: 'Invalid segment', es: 'Fragmento no válido' },
  'Trecho de áudio grande demais': { en: 'Audio segment too large', es: 'Fragmento de audio demasiado grande' },
  'Áudio inválido': { en: 'Invalid audio', es: 'Audio no válido' },
  'Imagem inválida': { en: 'Invalid image', es: 'Imagen no válida' },
  'A banca não conseguiu avaliar agora. Tente de novo em instantes; sua fala não foi perdida.': { en: 'The panel could not evaluate right now. Try again in a moment; your talk was not lost.', es: 'El jurado no pudo evaluar ahora. Intente de nuevo en unos instantes; su presentación no se perdió.' },
  'Frase inválida': { en: 'Invalid phrase', es: 'Frase no válida' },
  'Sem voz servida': { en: 'No voice served', es: 'Sin voz disponible' },
};

/** Translates a known Portuguese message; unknown ones (and Portuguese requests) pass through unchanged. */
export function traduzirErro(msg: string, l: Idioma): string {
  return l === 'pt' ? msg : ERROS[msg]?.[l] ?? msg;
}

/** Express middleware: swaps body.error on the way out for en and es requests. */
export function traduzirRespostas(req: Request, res: Response, next: NextFunction): void {
  const l = idiomaDe(req);
  if (l !== 'pt') {
    const json = res.json.bind(res);
    res.json = (body?: unknown) => {
      if (body && typeof body === 'object' && 'error' in body && typeof (body as { error: unknown }).error === 'string') {
        const b = body as { error: string };
        return json({ ...b, error: traduzirErro(b.error, l) });
      }
      return json(body);
    };
  }
  next();
}

/** Badge titles and criteria in English and Spanish, by badge id ({{n}} = goal of the badge). */
const BADGES: Record<string, { en: [string, string]; es: [string, string] }> = {
  primeira: { en: ['First question', 'Finish signing up with a question answered by Genie'], es: ['Primera pregunta', 'Completar el registro con una pregunta respondida por Genie'] },
  quiz: { en: ['Quiz ace', 'Get 3 mission quizzes right'], es: ['Quiz certero', 'Acertar 3 quizzes de misión'] },
  bolso: { en: ['Genie in your pocket', 'Complete M2 with the scheduled task on your phone'], es: ['Genie en el bolsillo', 'Completar la M2 con la tarea programada en el celular'] },
  dezembro: { en: ['December streak', 'Complete M1 and M2'], es: ['Racha de diciembre', 'Completar la M1 y la M2'] },
  recesso: { en: ['Steady over the holidays', 'Complete M3, between 12/22 and 01/02'], es: ['Firme en las fiestas', 'Completar la M3, entre el 22/12 y el 02/01'] },
  janeiro: { en: ['January streak', 'Complete M4, M5 and M6'], es: ['Racha de enero', 'Completar la M4, la M5 y la M6'] },
  ideia: { en: ['Idea launched', 'Send an idea to the Genie Idea (M5)'], es: ['Idea en marcha', 'Enviar una idea al Genie Idea (M5)'] },
  destaque: { en: ['Highlight of the week', 'Have a post chosen by the ambassadors in the Community'], es: ['Destacado de la semana', 'Tener una publicación elegida por los embajadores en la Comunidad'] },
  aprendiz: { en: ['Genie learner', 'Mark {{n}} videos in the Learn area as watched'], es: ['Aprendiz Genie', 'Marcar {{n}} videos del área Aprenda como vistos'] },
  hackday: { en: ['Presentation delivered', 'Give an evaluated presentation of the Genie Idea in the app'], es: ['Presentación entregada', 'Hacer una presentación evaluada del Genie Idea en la app'] },
  nota80: { en: ['Idea score 80+', 'Score 80 or more in an evaluated idea'], es: ['Idea nota 80+', 'Obtener 80 o más en una idea evaluada'] },
  top10: { en: ['Genie Idea Top 10', 'Be among the 10 highest idea scores when the Genie Idea closes'], es: ['Top 10 del Genie Idea', 'Estar entre las 10 notas más altas de las ideas cuando cierre el Genie Idea'] },
  valor: { en: ['Valuable question', 'Ask {{n}} complete questions about the data (period, metric, breakdown and focus)'], es: ['Pregunta de valor', 'Hacer {{n}} preguntas completas sobre los datos (período, métrica, desglose y foco)'] },
  completa: { en: ['Full journey', 'Complete the 7 missions of the program'], es: ['Recorrido completo', 'Completar las 7 misiones del programa'] },
};

/** Badge with title, criterion and detail in the requested language (Portuguese stays as written by the route). */
export function traduzirBadge<T extends { id: string; titulo: string; criterio: string; detalhe?: string | null; progresso?: { meta: number } }>(b: T, l: Idioma): T {
  const tr = l === 'pt' ? null : BADGES[b.id]?.[l];
  if (!tr) return b;
  const n = String(b.progresso?.meta ?? '');
  const detalhe = !b.detalhe ? b.detalhe : b.detalhe
    .replace(/^maior nota (\d+)$/, l === 'en' ? 'highest score $1' : 'nota más alta $1')
    .replace(/^(\d+)º lugar( \(provisório\))?$/, (_, p: string, prov?: string) => (l === 'en' ? `#${p}${prov ? ' (provisional)' : ''}` : `${p}.º lugar${prov ? ' (provisional)' : ''}`));
  return { ...b, titulo: tr[0], criterio: tr[1].replace('{{n}}', n), detalhe };
}
