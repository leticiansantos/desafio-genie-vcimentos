import type { Forma } from './secao';
import { aprenda } from './textos/aprenda';
import { chat } from './textos/chat';
import { comunidade } from './textos/comunidade';
import { geral } from './textos/geral';
import { inicio } from './textos/inicio';
import { dados } from './textos/dados';
import { jornada } from './textos/jornada';
import { minhas } from './textos/minhas';
import { missao } from './textos/missao';
import { onboarding } from './textos/onboarding';
import { pitch } from './textos/pitch';
import { ranking } from './textos/ranking';
import { sobre } from './textos/sobre';
import { tours } from './textos/tours';

/** Every area of the app, by key. Each area file has its pt, en and es texts side by side. */
export const AREAS = { geral, onboarding, tours, inicio, missao, chat, pitch, ranking, comunidade, aprenda, sobre, minhas, dados, jornada };

/** Portuguese texts: the source language. */
export const pt = {
  idioma: {
    rotulo: 'Idioma',
    trocar: 'Trocar idioma',
    pt: 'Português',
    en: 'English',
    es: 'Español',
    soPortugues: 'Esta área está em português.',
  },
  geral: geral.pt, onboarding: onboarding.pt, tours: tours.pt, inicio: inicio.pt, missao: missao.pt, chat: chat.pt,
  pitch: pitch.pt, ranking: ranking.pt, comunidade: comunidade.pt, aprenda: aprenda.pt, sobre: sobre.pt, minhas: minhas.pt, dados: dados.pt, jornada: jornada.pt,
};

export type Textos = Forma<typeof pt>;
