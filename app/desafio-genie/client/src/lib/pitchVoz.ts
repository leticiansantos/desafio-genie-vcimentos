/**
 * Audio of the pitch room, adapted from Process Discovery (client/src/lib/voice.ts): a continuous recorder that hands
 * over one WAV chunk about every 60 s (so transcription runs while the person is still talking), the panel's voice
 * (served Kokoro with the browser as fallback) and an optional screen share that only takes still frames.
 * Nothing is recorded to disk: chunks go to the server, become text and are dropped.
 */

const TARGET_RATE = 16000;
export const TRECHO_SEGUNDOS = 60;

function encodeWav(samples: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (off: number, s: string) => [...s].forEach((c, i) => v.setUint8(off + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

function resample(input: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return input;
  const ratio = from / to;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    // Average the source window: a cheap low-pass that avoids aliasing when downsampling.
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j] ?? 0;
    out[i] = end > start ? sum / (end - start) : 0;
  }
  return out;
}

const rms = (frame: Float32Array) => {
  let sum = 0;
  for (const s of frame) sum += s * s;
  return Math.sqrt(sum / Math.max(frame.length, 1));
};

export class Gravador {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private frames: Float32Array[] = [];
  private segundos = 0;
  private ativo = false;
  private ordem = 0;

  private eventos: { onNivel?: (n: number) => void; onTrecho: (wav: Blob, segundos: number, ordem: number) => void; onPerdido?: () => void };

  constructor(eventos: Gravador['eventos']) {
    this.eventos = eventos;
  }

  /** Call inside a click, so the browser shows the permission prompt. */
  async abrir(): Promise<void> {
    if (this.ctx) return;
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    try {
      this.stream.getAudioTracks().forEach((t) => t.addEventListener('ended', () => this.eventos.onPerdido?.()));
      this.ctx = new AudioContext();
      await this.ctx.resume();
      this.source = this.ctx.createMediaStreamSource(this.stream);
      this.node = this.ctx.createScriptProcessor(4096, 1, 1);
      this.node.onaudioprocess = (e) => this.quadro(new Float32Array(e.inputBuffer.getChannelData(0)));
      this.source.connect(this.node);
      this.node.connect(this.ctx.destination);
    } catch (e) {
      // The microphone is already open: do not leave its indicator on when the audio chain fails.
      this.fechar();
      throw e;
    }
  }

  iniciar(): void { this.frames = []; this.segundos = 0; this.ordem = 0; this.ativo = true; }

  /** Ends the pitch: the last chunk is handed over even if short. */
  parar(): void {
    if (!this.ativo) return;
    this.ativo = false;
    this.entregar();
  }

  fechar(): void {
    this.ativo = false;
    this.node?.disconnect(); this.source?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.ctx = null; this.stream = null; this.node = null; this.source = null;
  }

  private quadro(f: Float32Array): void {
    this.eventos.onNivel?.(Math.min(1, rms(f) * 8));
    if (!this.ativo) return;
    const rate = this.ctx?.sampleRate ?? 48000;
    this.frames.push(f);
    this.segundos += f.length / rate;
    if (this.segundos >= TRECHO_SEGUNDOS) this.entregar();
  }

  private entregar(): void {
    const rate = this.ctx?.sampleRate ?? 48000;
    const total = this.frames.reduce((n, f) => n + f.length, 0);
    if (total === 0) return;
    const all = new Float32Array(total);
    let off = 0;
    for (const f of this.frames) { all.set(f, off); off += f.length; }
    const seg = total / rate;
    this.frames = []; this.segundos = 0;
    this.eventos.onTrecho(encodeWav(resample(all, rate, TARGET_RATE), TARGET_RATE), seg, this.ordem++);
  }
}

export interface SpeakerOptions {
  /** The served voice for one sentence (WAV). Without it, or when it fails or is slow, the browser speaks. */
  fetchAudio?: (text: string, signal: AbortSignal) => Promise<ArrayBuffer>;
  /** Output level 0..1 while a served sentence plays, for the face to move its mouth. */
  onLevel?: (level: number) => void;
  /** A sentence started to sound, with which voice. */
  onStart?: (voice: 'served' | 'browser') => void;
  /** Language of the conversation, for the browser's voice (pt-BR, en, es). */
  lang?: string;
}

interface Item {
  text: string;
  audio: Promise<AudioBuffer | null> | null;
  abort: AbortController | null;
}

/**
 * A served sentence that takes longer than this, once it is its turn, is spoken by the browser instead: 3 seconds,
 * or what the endpoint normally needs for a long sentence (about 1 s plus 40 ms per character on a small CPU).
 */
const servedWaitMs = (text: string) => Math.max(3000, 1200 + text.length * 40);

/**
 * Speech output. Sentences are queued and spoken in order; each one is fetched from the served voice as soon as it
 * arrives, so the next is ready while the previous plays. Everything can be cut off at once (barge-in).
 */
export class Speaker {
  private voice: SpeechSynthesisVoice | null = null;
  private lang: string;
  private onState: (speaking: boolean) => void;
  private opts: SpeakerOptions;
  private queue: Item[] = [];
  private playing = false;
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private raf = 0;
  // After repeated failures the served voice rests for a while and the browser speaks.
  private failures = 0;
  private restUntil = 0;
  private generation = 0;
  // One sentence is synthesized at a time, in order: in parallel they compete for the same small endpoint.
  private chain: Promise<unknown> = Promise.resolve();
  // Once a sentence of a reply fell back to the browser, the rest of that reply does too: no switching voices mid-speech.
  private browserUntilIdle = false;

  constructor(onState: (speaking: boolean) => void, opts: SpeakerOptions = {}) {
    this.onState = onState;
    this.opts = opts;
    this.lang = opts.lang ?? 'pt-BR';
    if (!('speechSynthesis' in window)) return;
    const base = this.lang.slice(0, 2).toLowerCase();
    // Portuguese prefers Brazil and English the US; Spanish takes any Spanish voice.
    const region = base === 'pt' ? 'br' : base === 'en' ? 'us' : '';
    const pick = () => {
      const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(base));
      const local = region ? voices.filter((v) => v.lang.toLowerCase().includes(region)) : voices;
      const pool = local.length > 0 ? local : voices;
      // Prefer the more natural network or premium voices when the system has them.
      this.voice =
        pool.find((v) => /natural|neural|premium|enhanced/i.test(v.name)) ??
        pool.find((v) => /google/i.test(v.name)) ??
        pool.find((v) => /luciana|francisca|fernanda/i.test(v.name)) ??
        pool[0] ??
        null;
    };
    pick();
    window.speechSynthesis.addEventListener('voiceschanged', pick);
  }

  get available(): boolean {
    return 'speechSynthesis' in window || Boolean(this.opts.fetchAudio);
  }

  /** Call inside a click: browsers only let a page play sound after a gesture. */
  unlock(): void {
    if (!this.opts.fetchAudio) return;
    this.ctx ??= new AudioContext();
    void this.ctx.resume();
  }

  private served(): boolean {
    return Boolean(this.opts.fetchAudio && this.ctx && !this.browserUntilIdle && Date.now() > this.restUntil);
  }

  /** Queue something to say. Longer texts are said sentence by sentence, so the voice starts sooner. */
  say(text: string): void {
    for (const sentence of text.split(/(?<=[.!?…])\s+/)) this.sayOne(sentence);
  }

  private sayOne(text: string): void {
    const t = text.trim();
    if (!t || !this.available) return;
    let item: Item = { text: t, audio: null, abort: null };
    if (this.served() && this.opts.fetchAudio && this.ctx) {
      const abort = new AbortController();
      const ctx = this.ctx;
      const fetchAudio = this.opts.fetchAudio;
      const audio = this.chain
        .then(() => (abort.signal.aborted ? null : fetchAudio(t, abort.signal)))
        .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
        .catch(() => null);
      this.chain = audio;
      item = { text: t, audio, abort };
    }
    this.queue.push(item);
    if (!this.playing) {
      this.playing = true;
      this.onState(true);
      void this.next(this.generation);
    }
  }

  private async next(gen: number): Promise<void> {
    if (gen !== this.generation) return;
    const item = this.queue.shift();
    if (!item) {
      this.playing = false;
      this.browserUntilIdle = false;
      this.opts.onLevel?.(0);
      this.onState(false);
      return;
    }
    let buffer: AudioBuffer | null = null;
    if (item.audio) {
      let timer = 0;
      const late = new Promise<null>((r) => {
        timer = window.setTimeout(() => r(null), servedWaitMs(item.text));
      });
      buffer = await Promise.race([item.audio, late]);
      window.clearTimeout(timer);
      if (gen !== this.generation) return;
      if (buffer) this.failures = 0;
      else {
        item.abort?.abort();
        this.failures += 1;
        if (this.failures >= 2) this.restUntil = Date.now() + 2 * 60_000;
        // The rest of this reply is said by the browser as well.
        this.browserUntilIdle = true;
        for (const rest of this.queue) {
          rest.abort?.abort();
          rest.audio = null;
        }
      }
    }
    const done = () => void this.next(gen);
    if (buffer && this.ctx) this.playBuffer(buffer, done);
    else this.speakBrowser(item.text, done);
  }

  private playBuffer(buffer: AudioBuffer, done: () => void): void {
    const ctx = this.ctx as AudioContext;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    src.connect(analyser);
    analyser.connect(ctx.destination);
    const data = new Float32Array(analyser.fftSize);
    const tick = () => {
      analyser.getFloatTimeDomainData(data);
      this.opts.onLevel?.(Math.min(1, rms(data) * 6));
      this.raf = requestAnimationFrame(tick);
    };
    src.onended = () => {
      cancelAnimationFrame(this.raf);
      if (this.source === src) this.source = null;
      done();
    };
    this.source = src;
    this.opts.onStart?.('served');
    src.start();
    tick();
  }

  private speakBrowser(text: string, done: () => void): void {
    if (!('speechSynthesis' in window)) return done();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = this.voice?.lang ?? this.lang;
    if (this.voice) u.voice = this.voice;
    u.rate = 1.04;
    u.onstart = () => this.opts.onStart?.('browser');
    u.onend = done;
    u.onerror = done;
    window.speechSynthesis.speak(u);
  }

  /** Barge-in: stop talking immediately and drop what was still to be said. */
  stop(): void {
    this.generation += 1;
    for (const i of this.queue) i.abort?.abort();
    this.queue = [];
    this.chain = Promise.resolve();
    this.browserUntilIdle = false;
    cancelAnimationFrame(this.raf);
    if (this.source) {
      this.source.onended = null;
      try {
        this.source.stop();
      } catch {
        // already stopped
      }
      this.source = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    this.playing = false;
    this.opts.onLevel?.(0);
    this.onState(false);
  }
}

/** Optional screen share for the whole pitch: kept open, a still frame taken when asked. Never recorded. */
export class Tela {
  private stream: MediaStream | null = null;
  readonly video = document.createElement('video');

  async abrir(aoFechar: () => void): Promise<MediaStream> {
    this.stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    this.stream.getVideoTracks().forEach((t) => t.addEventListener('ended', aoFechar));
    this.video.srcObject = this.stream; this.video.muted = true;
    await this.video.play();
    return this.stream;
  }

  get aberta(): boolean { return Boolean(this.stream?.active); }

  quadro(maxWidth = 1280): string | null {
    if (!this.aberta || !this.video.videoWidth) return null;
    const scale = Math.min(1, maxWidth / this.video.videoWidth);
    const c = document.createElement('canvas');
    c.width = Math.round(this.video.videoWidth * scale); c.height = Math.round(this.video.videoHeight * scale);
    c.getContext('2d')?.drawImage(this.video, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.6);
  }

  fechar(): void { this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.video.srcObject = null; }
}

/** Short beep for the time alerts. */
export function bipe(freq = 880, ms = 180): void {
  try {
    const ctx = new AudioContext(); const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.value = freq; g.gain.value = 0.08; o.connect(g); g.connect(ctx.destination);
    o.start(); window.setTimeout(() => { o.stop(); void ctx.close(); }, ms);
  } catch { /* no audio */ }
}
