/* Efeitos sonoros do jogo contra a IA, sintetizados com Web Audio (sem arquivos de áudio).
   Tudo passa por um volume geral; `setSfxOn(false)` silencia. O contexto só abre depois de um clique,
   como os navegadores exigem. */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let on = true;
let noiseBuf: AudioBuffer | null = null;

export function setSfxOn(v: boolean) { on = v; }
export const sfxOn = () => on;

function ac(): AudioContext | null {
  if (!on || typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function noise(c: AudioContext): AudioBuffer {
  if (noiseBuf) return noiseBuf;
  const b = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noiseBuf = b;
  return b;
}

/** Ruído filtrado com envelope: base de batidas, chiados e explosões. */
function burst(c: AudioContext, t: number, dur: number, opts: { type?: BiquadFilterType; f0: number; f1?: number; q?: number; vol?: number; attack?: number }) {
  const src = c.createBufferSource();
  src.buffer = noise(c);
  const f = c.createBiquadFilter();
  f.type = opts.type ?? 'bandpass';
  f.Q.value = opts.q ?? 1;
  f.frequency.setValueAtTime(opts.f0, t);
  if (opts.f1) f.frequency.exponentialRampToValueAtTime(opts.f1, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.vol ?? 0.5, t + (opts.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master!);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

/** Oscilador com queda de frequência: impactos graves e toques. */
function tone(c: AudioContext, t: number, dur: number, opts: { type?: OscillatorType; f0: number; f1?: number; vol?: number; attack?: number }) {
  const o = c.createOscillator();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(opts.f0, t);
  if (opts.f1) o.frequency.exponentialRampToValueAtTime(opts.f1, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.vol ?? 0.4, t + (opts.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** Dados chacoalhando no copo e caindo na mesa. */
export function sfxRoll(n = 3, dur = 0.9) {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const hits = Math.round(8 + n * 3);
  for (let i = 0; i < hits; i++) {
    const at = t + (i / hits) * dur * (0.6 + Math.random() * 0.4);
    burst(c, at, 0.035, { f0: 1800 + Math.random() * 2500, q: 6, vol: 0.12 + Math.random() * 0.12 });
  }
  for (let i = 0; i < Math.min(n, 6); i++) burst(c, t + dur + i * 0.05, 0.06, { f0: 900 + Math.random() * 500, q: 3, vol: 0.35 });
}

/** Um dado parando com resultado bom (acerto ou esquiva). */
export function sfxTick(good = true) {
  const c = ac(); if (!c) return;
  tone(c, c.currentTime, 0.12, { type: 'triangle', f0: good ? 880 : 330, f1: good ? 1320 : 260, vol: 0.18 });
}

/** Golpe que acerta: pancada grave com estalo. */
export function sfxHit(power = 1) {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  tone(c, t, 0.35, { f0: 160, f1: 40, vol: 0.55 + 0.1 * Math.min(power, 4) });
  burst(c, t, 0.18, { type: 'lowpass', f0: 2500, f1: 300, vol: 0.45 });
  burst(c, t + 0.01, 0.05, { type: 'highpass', f0: 3000, vol: 0.25 });
}

/** Crítico: pancada mais forte, com um brilho metálico por cima. */
export function sfxCrit() {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  sfxHit(3);
  [1046, 1568, 2093].forEach((f, i) => tone(c, t + 0.05 + i * 0.06, 0.6, { type: 'triangle', f0: f, vol: 0.12 }));
}

/** Defesa que segura tudo: deslize de ar e um toque de escudo. */
export function sfxBlock() {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  burst(c, t, 0.35, { f0: 600, f1: 3000, q: 2, vol: 0.3, attack: 0.08 });
  tone(c, t + 0.12, 0.5, { type: 'triangle', f0: 620, f1: 600, vol: 0.18 });
  tone(c, t + 0.12, 0.5, { type: 'triangle', f0: 930, f1: 900, vol: 0.1 });
}

/** Criatura derrotada: queda grave e longa. */
export function sfxDefeat() {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  tone(c, t, 1.2, { type: 'sawtooth', f0: 220, f1: 35, vol: 0.25 });
  burst(c, t, 1.1, { type: 'lowpass', f0: 1200, f1: 80, vol: 0.5, attack: 0.02 });
}

/** Chamada de vez: dois toques de corneta, mais altos para você, mais graves para a IA. */
export function sfxTurn(mine: boolean) {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const base = mine ? 392 : 262;
  [base, base * 1.5].forEach((f, i) => {
    tone(c, t + i * 0.16, 0.28, { type: 'sawtooth', f0: f, vol: 0.09, attack: 0.02 });
    tone(c, t + i * 0.16, 0.28, { type: 'square', f0: f / 2, vol: 0.05, attack: 0.02 });
  });
}

/** Movimento na mesa: asas para quem voa, passos para quem anda. */
export function sfxMove(flying: boolean, dur = 1.2) {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  if (flying) {
    const beats = Math.max(2, Math.round(dur / 0.38));
    for (let i = 0; i < beats; i++) burst(c, t + i * 0.38, 0.3, { type: 'lowpass', f0: 900, f1: 200, vol: 0.32, attack: 0.08 });
  } else {
    const steps = Math.max(3, Math.round(dur / 0.28));
    for (let i = 0; i < steps; i++) {
      burst(c, t + i * 0.28, 0.09, { type: 'lowpass', f0: 500, f1: 120, vol: 0.4 });
      tone(c, t + i * 0.28, 0.12, { f0: 90, f1: 50, vol: 0.2 });
    }
  }
}

/** Som do elemento do ataque, tocado quando o golpe sai. */
export function sfxElement(el?: string | null, kind?: 'Melee' | 'Ranged') {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  switch ((el ?? '').toLowerCase()) {
    case 'fire':
      burst(c, t, 0.9, { type: 'lowpass', f0: 400, f1: 3000, q: 0.7, vol: 0.55, attack: 0.1 });
      burst(c, t + 0.1, 0.8, { f0: 1200, q: 0.5, vol: 0.2, attack: 0.2 });
      break;
    case 'cold':
      burst(c, t, 0.8, { type: 'highpass', f0: 5000, f1: 9000, vol: 0.25, attack: 0.05 });
      [1760, 2349, 2637, 3520].forEach((f, i) => tone(c, t + i * 0.07, 0.5, { type: 'sine', f0: f, vol: 0.07 }));
      break;
    case 'lightning':
      for (let i = 0; i < 5; i++) burst(c, t + i * 0.03, 0.06, { type: 'highpass', f0: 2000, vol: 0.5 });
      tone(c, t, 0.4, { type: 'sawtooth', f0: 1400, f1: 80, vol: 0.2 });
      break;
    case 'thunder':
      burst(c, t, 1.3, { type: 'lowpass', f0: 300, f1: 40, vol: 0.8, attack: 0.03 });
      tone(c, t, 1, { f0: 70, f1: 30, vol: 0.5 });
      break;
    case 'acid':
    case 'poison':
    case 'disease':
      burst(c, t, 0.9, { type: 'highpass', f0: 2500, f1: 5000, vol: 0.3, attack: 0.05 });
      for (let i = 0; i < 6; i++) tone(c, t + 0.1 + i * 0.09, 0.08, { type: 'sine', f0: 300 + Math.random() * 500, f1: 900, vol: 0.12 });
      break;
    case 'negative':
      tone(c, t, 1, { type: 'sawtooth', f0: 110, f1: 55, vol: 0.18, attack: 0.15 });
      tone(c, t, 1, { type: 'sawtooth', f0: 116, f1: 58, vol: 0.18, attack: 0.15 });
      break;
    case 'positive':
      [523, 659, 784, 1046].forEach((f, i) => tone(c, t + i * 0.05, 0.8, { type: 'triangle', f0: f, vol: 0.1, attack: 0.05 }));
      break;
    default:
      if (kind === 'Ranged') burst(c, t, 0.35, { f0: 3000, f1: 800, q: 4, vol: 0.3, attack: 0.02 });
      else burst(c, t, 0.25, { f0: 700, f1: 2500, q: 1.5, vol: 0.35, attack: 0.04 });
  }
}

/** Carta de dano comprada. */
export function sfxCard() {
  const c = ac(); if (!c) return;
  burst(c, c.currentTime, 0.15, { type: 'highpass', f0: 1500, f1: 4000, vol: 0.25, attack: 0.02 });
}
