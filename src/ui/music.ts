/* Músicas da Arena, em loop: "Call to Arms" na abertura (escolha do modo e das legiões)
   e "Clash of Empires" durante a partida. Um só volume vale para as duas; a troca é feita
   com saída e entrada suaves.
   O volume passa por um GainNode do Web Audio porque o Safari do iPhone ignora `audio.volume`.
   O navegador só deixa tocar depois de um clique: se a Arena abre sem clique (endereço digitado,
   partida salva), a música espera o primeiro toque na tela. */

export type MusicTrack = 'lobby' | 'battle';

/** Volume inicial das músicas (0 a 100): baixo, para não cobrir os efeitos. */
export const MUSIC_VOL = 30;

const SRC: Record<MusicTrack, string> = {
  lobby: '/audio/call-to-arms.mp3',
  battle: '/audio/clash-of-empires.mp3',
};
const FADE_IN = 1.2;
const FADE_OUT = 0.8;

interface Ch { el: HTMLAudioElement; gain: GainNode | null; timer: ReturnType<typeof setTimeout> | null }

let ctx: AudioContext | null = null;
let ctxTried = false;
const chs: Partial<Record<MusicTrack, Ch>> = {};
let level = 0.09; // ganho do volume escolhido (padrão 30%)
let current: MusicTrack | null = null;
let waitingGesture = false;

function audioCtx(): AudioContext | null {
  if (ctxTried) return ctx;
  ctxTried = true;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (AC) { try { ctx = new AC(); } catch { ctx = null; } }
  return ctx;
}

function channel(t: MusicTrack): Ch | null {
  if (typeof window === 'undefined') return null;
  const had = chs[t];
  if (had) return had;
  const el = new Audio(SRC[t]);
  el.loop = true;
  el.preload = 'auto';
  let gain: GainNode | null = null;
  const c = audioCtx();
  if (c) {
    try {
      gain = c.createGain();
      gain.gain.value = 0;
      c.createMediaElementSource(el).connect(gain).connect(c.destination);
    } catch { gain = null; }
  }
  if (!gain) el.volume = 0;
  const ch: Ch = { el, gain, timer: null };
  chs[t] = ch;
  return ch;
}

/** Leva o volume do canal ao alvo em `secs` segundos. */
function ramp(ch: Ch, target: number, secs: number) {
  if (ch.gain && ctx) {
    const now = ctx.currentTime;
    ch.gain.gain.cancelScheduledValues(now);
    ch.gain.gain.setValueAtTime(ch.gain.gain.value, now);
    ch.gain.gain.linearRampToValueAtTime(target, now + secs);
  } else {
    ch.el.volume = Math.max(0, Math.min(1, target));
  }
}

function onGesture() {
  waitingGesture = false;
  window.removeEventListener('pointerdown', onGesture, true);
  window.removeEventListener('keydown', onGesture, true);
  if (current) start(current);
}

function waitForGesture() {
  if (waitingGesture) return;
  waitingGesture = true;
  window.addEventListener('pointerdown', onGesture, true);
  window.addEventListener('keydown', onGesture, true);
}

function start(t: MusicTrack) {
  const ch = channel(t);
  if (!ch) return;
  if (ch.timer) { clearTimeout(ch.timer); ch.timer = null; }
  if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => undefined);
  ch.el.play().then(() => {
    if (current !== t) return;
    ramp(ch, level, FADE_IN);
    // Sem clique, o contexto de áudio fica suspenso e nada sai: espera o primeiro toque.
    setTimeout(() => { if (current === t && ctx && ctx.state !== 'running') waitForGesture(); }, 300);
  }).catch(() => waitForGesture());
}

function fadeOut(t: MusicTrack, reset: boolean, now = false) {
  const ch = chs[t];
  if (!ch) return;
  if (ch.timer) clearTimeout(ch.timer);
  const end = () => {
    ch.timer = null;
    if (current === t) return;
    ch.el.pause();
    if (reset) ch.el.currentTime = 0;
  };
  if (now) { ramp(ch, 0, 0.05); end(); return; }
  ramp(ch, 0, FADE_OUT);
  ch.timer = setTimeout(end, FADE_OUT * 1000 + 50);
}

/** Volume de 0 a 100, com curva para o meio do controle não soar alto demais. */
export function musicVolume(v: number) {
  const x = Math.max(0, Math.min(100, v)) / 100;
  level = x * x;
  const ch = current && chs[current];
  if (ch && !ch.el.paused) ramp(ch, level, 0.15);
}

/** Toca a faixa (com entrada suave). A outra sai e volta ao começo. */
export function musicPlay(t: MusicTrack) {
  if (typeof window === 'undefined') return;
  const prev = current;
  current = t;
  if (prev && prev !== t) fadeOut(prev, true);
  start(t);
}

/** Para a música com saída suave. `reset` volta ao começo da faixa; `now` corta na hora. */
export function musicStop(opts: { reset?: boolean; now?: boolean } = {}) {
  const prev = current;
  current = null;
  if (prev) fadeOut(prev, !!opts.reset, opts.now);
  if (opts.now) for (const k of Object.keys(chs) as MusicTrack[]) if (k !== prev) fadeOut(k, true, true);
}
