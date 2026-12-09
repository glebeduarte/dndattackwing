// Peças comuns das cenas do tutorial: arte das criaturas, bases, setas de manobra,
// dados e os ganchos de animação. Medidas das bases e da mesa em milímetros, como em engine/table.
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { applyManeuver, fwd, type Pose } from '../../engine/table';
import { tt } from '../../i18n/t';

export const PAPER = '#efe7da';
export const SEAL = '#8c2b22';
export const BLUE = '#1f6fb5';
export const COPPER = '#b7652b';
export const GOLD = '#b9a57b';
export const INK = '#15120f';
export const MUTED = '#5d554c';
export const GREEN = '#23774a';
export const RED = '#b8262b';
export const LEATHER = '#1d1815';

export const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- animação ---------- */

/** Índice que gira de 0 a n-1 sozinho até o usuário escolher um item. */
export function useCycle(n: number, ms: number) {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto || reduced()) return;
    const t = window.setInterval(() => setI((v) => (v + 1) % n), ms);
    return () => window.clearInterval(t);
  }, [auto, n, ms]);
  const pick = useCallback((k: number) => { setAuto(false); setI(k); }, []);
  const resume = useCallback(() => setAuto(true), []);
  return { i, pick, auto, resume };
}

/** Contador que sobe a cada ms. Serve de chave para remontar e repetir uma animação em CSS. */
export function useTicker(ms: number) {
  const [k, setK] = useState(0);
  useEffect(() => {
    if (reduced()) return;
    const t = window.setInterval(() => setK((v) => v + 1), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return [k, () => setK((v) => v + 1)] as const;
}

/** Roda uma sequência de passos com atraso entre eles; devolve o passo atual. */
export function useTimeline(steps: number, ms: number, loopPause = 0) {
  const [s, setS] = useState(0);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (reduced()) { setS(steps - 1); return; }
    setS(0);
    let k = 0;
    let t: number;
    const next = () => {
      k += 1;
      if (k < steps) { setS(k); t = window.setTimeout(next, ms); }
      else if (loopPause > 0) t = window.setTimeout(() => { k = 0; setS(0); t = window.setTimeout(next, ms); }, loopPause);
    };
    t = window.setTimeout(next, ms);
    return () => window.clearTimeout(t);
  }, [steps, ms, loopPause, run]);
  return [s, () => setRun((v) => v + 1)] as const;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const angLerp = (a: number, b: number, t: number) => {
  const d = ((b - a + 540) % 360) - 180;
  return a + d * t;
};
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Move uma base por uma lista de poses com requestAnimationFrame. */
export function useMover(initial: Pose) {
  const [pose, setPose] = useState<Pose>(initial);
  const raf = useRef(0);
  const run = useCallback((poses: Pose[], ms: number, done?: () => void) => {
    cancelAnimationFrame(raf.current);
    if (reduced() || poses.length < 2) { setPose(poses[poses.length - 1]); done?.(); return; }
    const w: number[] = [];
    for (let i = 1; i < poses.length; i++) {
      const a = poses[i - 1], b = poses[i];
      const da = Math.abs(((b.a - a.a + 540) % 360) - 180);
      w.push(Math.hypot(b.x - a.x, b.y - a.y) + da * 0.7 + 0.001);
    }
    const total = w.reduce((x, y) => x + y, 0);
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      let d = ease(t) * total;
      let i = 0;
      while (i < w.length - 1 && d > w[i]) { d -= w[i]; i++; }
      const k = Math.min(1, d / w[i]);
      const a = poses[i], b = poses[i + 1];
      setPose({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), a: angLerp(a.a, b.a, k) });
      if (t < 1) raf.current = requestAnimationFrame(tick);
      else done?.();
    };
    raf.current = requestAnimationFrame(tick);
  }, []);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return { pose, setPose, run };
}

/** Número que desliza até o novo valor (para geometria SVG que o CSS não anima em todos os navegadores). */
export function useTween(value: number, ms = 800) {
  const [v, setV] = useState(value);
  const from = useRef(value);
  const raf = useRef(0);
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    if (reduced()) { setV(value); from.current = value; return; }
    const a = from.current, t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      const x = a + (value - a) * ease(t);
      from.current = x;
      setV(x);
      if (t < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [value, ms]);
  return v;
}

/** Poses do centro da base durante a manobra: a traseira percorre a própria base e depois o gabarito. */
export function maneuverRun(p: Pose, speed: number, col: number, s: number) {
  const { pose, path } = applyManeuver(p, { speed, col }, s);
  if (speed < 0 || path.length < 2) return { poses: [p, pose], end: pose, path };
  const f0 = fwd(p.a);
  const rear0 = { x: p.x - (f0.x * s) / 2, y: p.y - (f0.y * s) / 2 };
  const rears: Pose[] = [{ ...rear0, a: p.a }, { ...path[0], a: p.a }];
  for (let i = 1; i < path.length; i++) {
    const dx = path[i].x - path[i - 1].x, dy = path[i].y - path[i - 1].y;
    const a = i === path.length - 1 && col !== 5 ? pose.a : (Math.atan2(dx, -dy) * 180) / Math.PI;
    rears.push({ ...path[i], a });
  }
  const poses = rears.map((r) => { const f = fwd(r.a); return { x: r.x + (f.x * s) / 2, y: r.y + (f.y * s) / 2, a: r.a }; });
  if (col === 5) poses.push(pose);
  return { poses, end: pose, path };
}

/* ---------- arte das criaturas ---------- */

/* Recorte da arte da carta: ponto (0 a 1) que fica no centro do círculo. */
const ART: Record<number, { src: string; px: number; py: number }> = {
  101: { src: '/cards/c-101.webp', px: 0.34, py: 0.19 },
  103: { src: '/cards/c-103.webp', px: 0.5, py: 0.2 },
  105: { src: '/cards/c-105.webp', px: 0.74, py: 0.21 },
};
const AVATAR: Record<string, string> = {
  giant: '/avatars/frost-giant.webp',
  aarakocra: '/avatars/aarakocra-troop.webp',
};

/** Estilo de fundo para um círculo em HTML com a arte da carta. */
export function artStyle(uid: number): CSSProperties {
  const a = ART[uid];
  const z = 3, zy = z * 1.4;
  return {
    backgroundImage: `url(${a.src})`,
    backgroundSize: `${z * 100}% ${zy * 100}%`,
    backgroundPosition: `${((a.px * z - 0.5) / (z - 1)) * 100}% ${((a.py * zy - 0.5) / (zy - 1)) * 100}%`,
  };
}

export function Ava({ uid, who, size = 48, ring }: { uid?: number; who?: string; size?: number; ring?: string }) {
  const style: CSSProperties = { width: size, height: size, borderColor: ring ?? 'transparent' };
  if (who) return <img className="tu-ava" src={AVATAR[who]} alt="" width={size} height={size} style={style} />;
  return <span className="tu-ava" style={{ ...style, ...artStyle(uid ?? 101) }} aria-hidden />;
}

/** Padrões SVG com a arte de cada criatura, com ids únicos por desenho. */
export function useArt() {
  const base = useId().replace(/:/g, '');
  const id = (key: number | string) => `${base}-a${key}`;
  const defs = (
    <defs>
      {Object.entries(ART).map(([uid, a]) => {
        const z = 3, zy = z * 1.4;
        return (
          <pattern key={uid} id={id(uid)} patternContentUnits="objectBoundingBox" width="1" height="1">
            <image href={a.src} x={-(a.px * z - 0.5)} y={-(a.py * zy - 0.5)} width={z} height={zy} preserveAspectRatio="none" />
          </pattern>
        );
      })}
      {Object.entries(AVATAR).map(([k, src]) => (
        <pattern key={k} id={id(k)} patternContentUnits="objectBoundingBox" width="1" height="1">
          <image href={src} x="0" y="0" width="1" height="1" preserveAspectRatio="xMidYMid slice" />
        </pattern>
      ))}
    </defs>
  );
  return { defs, id };
}

/** Base vista de cima: quadrado, cunha do arco frontal, arte no centro e o bico que indica a frente. */
export function Base({ pose, s, color, art, dim, ghost, children }: {
  pose: Pose; s: number; color: string; art?: string; dim?: boolean; ghost?: boolean; children?: ReactNode;
}) {
  const h = s / 2;
  return (
    <g transform={`translate(${pose.x} ${pose.y}) rotate(${pose.a})`} opacity={dim ? 0.35 : 1}>
      {ghost ? (
        <rect x={-h} y={-h} width={s} height={s} rx={s * 0.06} fill="none" stroke={color} strokeWidth={s * 0.035} strokeDasharray={`${s * 0.1} ${s * 0.07}`} />
      ) : (
        <>
          <rect x={-h} y={-h} width={s} height={s} rx={s * 0.06} fill="#fbf8f3" stroke={color} strokeWidth={s * 0.05} />
          <path d={`M ${-h} ${-h} L 0 0 L ${h} ${-h} Z`} fill={color} opacity={0.16} />
          <circle r={s * 0.31} fill={art ? `url(#${art})` : color} stroke={color} strokeWidth={s * 0.035} />
          <path d={`M ${-s * 0.13} ${-h + s * 0.02} L 0 ${-h - s * 0.13} L ${s * 0.13} ${-h + s * 0.02} Z`} fill={color} />
        </>
      )}
      {children}
    </g>
  );
}

/* ---------- setas e manobras ---------- */

const ARROWS: Record<string, [string, string]> = {
  '2': ['M12 21 V5', 'M7 10 L12 4 L17 10'],
  '1': ['M15 21 V13 L7.5 5.5', 'M7 12 V5 H14'],
  '3': ['M9 21 V13 L16.5 5.5', 'M10 5 H17 V12'],
  '0': ['M17 21 V12 Q17 7 12 7 H5', 'M9.5 2.5 L5 7 L9.5 11.5'],
  '4': ['M7 21 V12 Q7 7 12 7 H19', 'M14.5 2.5 L19 7 L14.5 11.5'],
  '5': ['M7 21 V9 Q7 3.5 12 3.5 Q17 3.5 17 9 V15', 'M12.5 11 L17 16 L21.5 11'],
  back: ['M12 3 V19', 'M7 14 L12 20 L17 14'],
};

/** Seta de manobra no estilo do disco. col: 0 curva acentuada esq. ... 4 curva acentuada dir., 5 volta. */
export function Arrow({ col, size = 24, color = 'currentColor', back }: { col: number; size?: number; color?: string; back?: boolean }) {
  const [a, b] = ARROWS[back ? 'back' : String(col)];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      <path d={a} />
      <path d={b} />
    </svg>
  );
}

export const COL_NAME = [tt("Curva acentuada à esquerda"), tt("Curva para a esquerda"), tt("Reta"), tt("Curva para a direita"), tt("Curva acentuada à direita"), tt("Volta")];
export const COL_SHORT = [tt("Acentuada esq."), tt("Curva esq."), tt("Reta"), tt("Curva dir."), tt("Acentuada dir."), tt("Volta")];
export const DIFF_NAME: Record<string, string> = { g: tt("verde"), w: tt("branca"), r: tt("vermelha") };
export const DIFF_COLOR: Record<string, string> = { g: GREEN, w: '#ffffff', r: RED };

/* ---------- dados ---------- */

export type Face = 'hit' | 'crit' | 'eye' | 'blank' | 'dodge';
const FACE_ICON: Record<Face, string | null> = { hit: 'hit', crit: 'critical', eye: 'concentrate', blank: null, dodge: 'dodge' };
export const FACE_NAME: Record<Face, string> = { hit: tt("acerto"), crit: tt("crítico"), eye: tt("olho"), blank: tt("branco"), dodge: tt("esquiva") };

const ROLL_FACES: Record<'atk' | 'def', Face[]> = { atk: ['hit', 'blank', 'crit', 'eye', 'hit', 'blank'], def: ['dodge', 'blank', 'eye', 'dodge', 'blank'] };

export function Die({ kind, face, rolling, cancel, absorbed, fresh, delay = 0 }: {
  kind: 'atk' | 'def'; face: Face; rolling?: boolean; cancel?: boolean; absorbed?: boolean; fresh?: boolean; delay?: number;
}) {
  const [spin, setSpin] = useState<Face | null>(rolling && !reduced() ? ROLL_FACES[kind][0] : null);
  useEffect(() => {
    if (!rolling || reduced()) { setSpin(null); return; }
    let n = 0;
    const t = window.setInterval(() => { n += 1; setSpin(ROLL_FACES[kind][n % ROLL_FACES[kind].length]); }, 90);
    const stop = window.setTimeout(() => { window.clearInterval(t); setSpin(null); }, 700 + delay);
    return () => { window.clearInterval(t); window.clearTimeout(stop); };
  }, [rolling, kind, delay]);
  const shown = spin ?? face;
  const icon = FACE_ICON[shown];
  const cls = ['tu-die', `tu-die-${kind}`, rolling ? 'is-rolling' : '', spin ? 'is-spin' : '', cancel ? 'is-cancel' : '', absorbed ? 'is-absorbed' : '', fresh ? 'is-fresh' : ''].join(' ');
  return (
    <span className={cls} style={{ animationDelay: `${delay}ms` }} title={FACE_NAME[face]}>
      {icon ? <img src={`/icons/${icon}.png`} alt={FACE_NAME[shown]} width={30} height={30} /> : <span className="tu-die-blank" aria-label={FACE_NAME[shown]} />}
    </span>
  );
}

/** Ficha redonda com ícone do jogo. */
export function Chip({ icon, label, tone = 'green', className = '' }: { icon?: string; label?: string; tone?: 'green' | 'red' | 'dark' | 'gold'; className?: string }) {
  return (
    <span className={`tu-chip tu-chip-${tone} ${className}`} title={label}>
      {icon ? <img src={`/icons/${icon}.png`} alt={label ?? ''} width={22} height={22} /> : <b>{label?.slice(0, 1)}</b>}
    </span>
  );
}
