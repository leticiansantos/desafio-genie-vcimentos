import { WorkspaceClient } from '@databricks/sdk-experimental';

/**
 * Model endpoints of the pitch, bound to the app in databricks.yml (CAN_QUERY) and named by install.sh.
 * Called straight through the SDK: the AppKit serving plugin drops audio and image parts (lesson from Process Discovery).
 */
export type Alias = 'default' | 'fast' | 'stt' | 'tts';
const ENV: Record<Alias, string> = {
  default: 'DATABRICKS_SERVING_ENDPOINT_NAME',
  fast: 'DATABRICKS_SERVING_ENDPOINT_FAST',
  stt: 'DATABRICKS_SERVING_ENDPOINT_STT',
  tts: 'DATABRICKS_SERVING_ENDPOINT_TTS',
};
export const temModelo = (a: Alias) => Boolean(process.env[ENV[a]]);

let client: WorkspaceClient | null = null;
async function chamar(alias: Alias, payload: unknown): Promise<unknown> {
  const name = process.env[ENV[alias]];
  if (!name) throw new Error(`Modelo "${alias}" não configurado`);
  client ??= new WorkspaceClient({});
  // No call waits forever: a slow endpoint must not hang the end of a pitch.
  // A served Whisper on CPU takes about as long as the audio (60 s chunks): it gets more room than the chat models.
  const limite = alias === 'tts' ? 20_000 : alias === 'stt' ? 150_000 : 120_000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tempo = new Promise<never>((_ok, falha) => { timer = setTimeout(() => falha(new Error(`Modelo "${alias}" não respondeu em ${limite / 1000} s`)), limite); });
  try { return await Promise.race([pedido(name, payload), tempo]); } finally { clearTimeout(timer); }
}
function pedido(name: string, payload: unknown): Promise<unknown> {
  return (client as WorkspaceClient).apiClient.request({
    path: `/serving-endpoints/${encodeURIComponent(name)}/invocations`,
    method: 'POST',
    headers: new Headers({ 'Content-Type': 'application/json', Accept: 'application/json' }),
    payload,
    raw: false,
  });
}

/** Text of a chat completion, whether content comes as a string or as parts. */
function texto(raw: unknown): string {
  const msg = (raw as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]?.message?.content;
  if (typeof msg === 'string') return msg;
  if (Array.isArray(msg)) return msg.map((p) => (typeof p === 'object' && p && 'text' in p ? String((p as { text: unknown }).text) : '')).join('');
  return '';
}

/** Chat completion. No temperature: the current Claude endpoints refuse the parameter (BAD_REQUEST). */
export async function chat(alias: 'default' | 'fast' | 'stt', messages: unknown[], maxTokens: number): Promise<string> {
  const raw = await chamar(alias, { messages, max_tokens: maxTokens });
  const t = texto(raw).trim();
  // Reasoning models (GPT-OSS) spend part of max_tokens thinking: when the answer comes empty or cut, say why in the log.
  const c = (raw as { choices?: { finish_reason?: string }[]; usage?: unknown })?.choices?.[0];
  if (!t || c?.finish_reason === 'length') console.log(`[modelos] ${alias}: resposta ${t ? 'cortada' : 'vazia'} (finish_reason=${c?.finish_reason ?? '?'}, usage=${JSON.stringify((raw as { usage?: unknown })?.usage ?? null).slice(0, 300)})`);
  return t;
}

export const silencio = (t: string) => t.trim() === '' || /^\[?\s*sil[êe]ncio\s*\]?\.?$/i.test(t.trim());

/**
 * Vocabulary the transcription must keep, given to Whisper as a short sentence in the language spoken. A bare word list
 * ("Genie, Genie One, Databricks.") made Whisper loop on it in Spanish ("Genie One, Genie One, ...") and decode up to 4 times.
 */
const VOCABULARIO: Record<'pt' | 'en' | 'es', string> = {
  pt: 'Falo do Genie One e do Genie Pitch da Databricks.',
  en: 'I talk about Genie One and the Genie Pitch by Databricks.',
  es: 'Hablo del Genie One y del Genie Pitch de Databricks.',
};
/**
 * Which kind of endpoint transcribes: a chat model that hears audio (Gemini, the default) or the Whisper served by
 * scripts/registrar_whisper.py for workspaces without Gemini (MODEL_STT_TIPO=whisper in the installation file).
 */
const sttWhisper = () => (process.env.DATABRICKS_SERVING_ENDPOINT_STT_TIPO ?? '').trim().toLowerCase() === 'whisper';

// At most 2 transcriptions at a time: more would only make every chunk slower on a CPU endpoint (and pass the time limit).
// The queue is capped and a waiter gives up after FILA_ESPERA_MS, so a cold endpoint cannot pile up requests without end.
export class FilaCheia extends Error {
  constructor() { super('A banca está ocupada agora. Tente de novo em instantes.'); this.name = 'FilaCheia'; }
}
export function criarFila(max = 2, maxFila = 20, esperaMs = 120_000) {
  let emUso = 0; const fila: (() => void)[] = [];
  const estado = () => ({ emUso, esperando: fila.length });
  async function naFila<T>(f: () => Promise<T>): Promise<T> {
    if (emUso >= max && fila.length >= maxFila) throw new FilaCheia();
    while (emUso >= max) {
      await new Promise<void>((ok, nao) => {
        const t = setTimeout(() => { fila.splice(fila.indexOf(acordar), 1); nao(new FilaCheia()); }, esperaMs);
        const acordar = () => { clearTimeout(t); ok(); };
        fila.push(acordar);
      });
    }
    emUso++;
    try { return await f(); } finally { emUso--; fila.shift()?.(); }
  }
  return { naFila, estado };
}
const { naFila } = criarFila();
/** Whisper sometimes returns the vocabulary sentence itself on a silent chunk: that is not speech. */
export function ecoDoVocabulario(t: string): boolean {
  const n = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const v = n(t);
  return v.length > 0 && Object.values(VOCABULARIO).some((f) => n(f).includes(v) || v === n(f));
}
async function transcreverWhisper(wav: Buffer, idioma: 'pt' | 'en' | 'es'): Promise<string> {
  const out = (await chamar('stt', { dataframe_records: [{ audio: wav.toString('base64'), language: idioma, prompt: VOCABULARIO[idioma] }] })) as { predictions?: { text?: string }[] | { text?: string[] } };
  const p = out.predictions;
  const t = (Array.isArray(p) ? p[0]?.text : p?.text?.[0]) ?? '';
  // Whisper writes the brand as it hears it: fix "Jini One", "GenAI One" and the like. A plain "GenAI" stays (it is a real term).
  return t.replace(/(^|[^\p{L}])(G[eê]n[ií]e?|Jini|GenAI|Eugenie)\s+(One|Uan|Wan)(?![\p{L}])/giu, '$1Genie One').replace(/(^|[^\p{L}])(Jini|Gen[ií])(?![\p{L}])/giu, '$1Genie').trim();
}

/** Literal transcription of one audio chunk of the pitch (WAV, 16 kHz mono). The audio is discarded right after. */
export async function transcrever(wav: Buffer, idioma: 'pt' | 'en' | 'es' = 'pt'): Promise<string> {
  if (sttWhisper()) {
    // A served Whisper may still be waking up (it scales to zero): one more try before losing a minute of the pitch.
    // One more try only for a connection or wake-up error: after a timeout the endpoint is still working on the same chunk,
    // and sending it again would double its load.
    const w = await naFila(() => transcreverWhisper(wav, idioma)).catch((e: unknown) => {
      const m = (e as Error).message;
      if (e instanceof FilaCheia || /não respondeu em/.test(m)) throw e;
      console.log('[pitch] transcrição: nova tentativa:', m);
      return naFila(() => transcreverWhisper(wav, idioma));
    });
    return silencio(w) || ecoDoVocabulario(w) ? '' : w;
  }
  const t = await chat('stt', [{
    role: 'user',
    content: [
      { type: 'text', text: `Transcreva literalmente, em ${({ pt: 'português do Brasil', en: 'inglês', es: 'espanhol' })[idioma]}, o que a pessoa fala neste áudio. O tema é o Genie da Databricks: escreva sempre "Genie", "Genie One" e "Databricks" com essa grafia (a fala pode soar como "Jini", "Gení" ou "GenAI"). Responda só com a transcrição, em texto corrido e com pontuação, sem comentários. Se não houver fala inteligível, responda exatamente [silêncio].` },
      { type: 'audio_url', audio_url: { url: `data:audio/wav;base64,${wav.toString('base64')}` } },
    ],
  }], 1500);
  return silencio(t) ? '' : t;
}

/** What a shared screen shows, in a few sentences, without personal data. The image is never stored. */
export async function descreverTela(imagem: string): Promise<string> {
  return chat('fast', [{
    role: 'user',
    content: [
      { type: 'text', text: 'Esta é a tela que uma pessoa compartilhou durante um pitch sobre um caso de uso do Genie (Databricks). Descreva em até 4 frases, em português do Brasil: se é o Genie One (ou outra tela da Databricks, ou outro sistema), a pergunta feita ao Genie que aparece, a resposta mostrada (números, tabela, gráfico) e a consulta, se visível. Se não for o Genie, diga o que é. Não transcreva nomes de pessoas, e-mails ou documentos pessoais.' },
      { type: 'image_url', image_url: { url: imagem } },
    ],
  }], 400);
}

// ---------- voz da banca (Kokoro servido; o navegador fala quando não há modelo) ----------
const cacheVoz = new Map<string, Buffer>();
export async function sintetizar(frase: string): Promise<Buffer> {
  const hit = cacheVoz.get(frase);
  if (hit) return hit;
  const out = (await chamar('tts', { dataframe_records: [{ text: frase, voice: 'pf_dora', speed: 1.0 }] })) as { predictions?: { audio?: string }[] | { audio?: string[] } };
  const p = out.predictions;
  const b64 = Array.isArray(p) ? p[0]?.audio : p?.audio?.[0];
  if (!b64) throw new Error('A voz servida não devolveu áudio');
  const wav = Buffer.from(b64, 'base64');
  cacheVoz.set(frase, wav);
  if (cacheVoz.size > 20) cacheVoz.delete(cacheVoz.keys().next().value as string);
  return wav;
}
let ultimoDespertarStt = 0;
/** A served Whisper also scales to zero: opening the pitch room wakes it with half a second of silence. */
export function despertarStt(): void {
  if (!sttWhisper() || !temModelo('stt') || Date.now() - ultimoDespertarStt < 5 * 60_000) return;
  ultimoDespertarStt = Date.now();
  const n = 8000; // 0.5 s at 16 kHz, 16-bit mono
  const wav = Buffer.alloc(44 + n * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVE', 8); wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
  transcreverWhisper(wav, 'pt').catch((e: unknown) => console.log('[pitch] transcrição acordando:', (e as Error).message));
}
let ultimoDespertar = 0;
/** The voice endpoint scales to zero: opening the pitch room wakes it, at most once every 5 minutes. */
export function despertarVoz(frase: string): void {
  if (!temModelo('tts') || Date.now() - ultimoDespertar < 5 * 60_000) return;
  ultimoDespertar = Date.now();
  sintetizar(frase).catch((e: unknown) => console.log('[pitch] voz acordando:', (e as Error).message));
}
