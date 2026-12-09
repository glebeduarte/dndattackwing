// Demo da home para o tutorial: Balagos revela o disco e faz uma manobra no gabarito, em ciclo.
// Usa a mesma geometria do jogo (applyManeuver) e as peças do tutorial, sem carregar o catálogo.
import { useEffect, useRef, useState } from 'react';
import { Arrow, Base, COL_NAME, DIFF_COLOR, DIFF_NAME, MUTED, PAPER, SEAL, maneuverRun, reduced, useArt, useMover } from '../pages/rules/tutorialKit';
import type { Pose } from '../engine/table';
import { tt } from '../i18n/t';

const START: Pose = { x: 0, y: 0, a: 0 };
const S = 76;
// Manobras do disco de voo de Balagos, com a cor que elas têm no cartão dele.
const SEQ: { col: number; speed: number; c: 'g' | 'w' | 'r' }[] = [
  { col: 2, speed: 2, c: 'g' },
  { col: 3, speed: 2, c: 'w' },
  { col: 0, speed: 2, c: 'r' },
  { col: 1, speed: 3, c: 'w' },
  { col: 5, speed: 3, c: 'r' },
];

export function LearnDemo() {
  const { defs, id } = useArt();
  const { pose, setPose, run } = useMover(START);
  const [k, setK] = useState(0);
  const [phase, setPhase] = useState<'dial' | 'move' | 'rest'>('dial');
  const [visible, setVisible] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const m = SEQ[k];
  const path = maneuverRun(START, m.speed, m.col, S);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (reduced()) { setPose(path.end); setPhase('rest'); return; }
    if (!visible) return;
    let t = 0;
    setPose(START);
    setPhase('dial');
    t = window.setTimeout(() => {
      setPhase('move');
      run(path.poses, 1500 + m.speed * 250, () => {
        setPhase('rest');
        t = window.setTimeout(() => setK((v) => (v + 1) % SEQ.length), 1600);
      });
    }, 1300);
    return () => window.clearTimeout(t);
  }, [k, visible]);

  const d = `M ${path.path.map((p) => `${p.x} ${p.y}`).join(' L ')}`;
  const color = DIFF_COLOR[m.c];
  return (
    <div className="h-learn-demo" ref={box}>
      <svg viewBox="-230 -292 460 362" role="img" aria-label={tt("Balagos faz a manobra {0} {1} sobre o gabarito", COL_NAME[m.col], m.speed)}>
        {defs}
        <rect x="-230" y="-292" width="460" height="362" rx="14" fill={PAPER} />
        {[-150, -75, 0, 75, 150].map((v) => <line key={v} x1={v} y1="-292" x2={v} y2="70" stroke="#ddd2bf" strokeWidth="1" />)}
        <Base pose={START} s={S} color={MUTED} ghost />
        {phase !== 'dial' && path.path.length > 1 && (
          <g className="h-learn-tpl" key={k}>
            <path d={d} fill="none" stroke={m.c === 'w' ? '#cfc2ad' : color} strokeWidth="20" opacity="0.75" />
            {m.c === 'w' && <path d={d} fill="none" stroke="#fff" strokeWidth="15" />}
          </g>
        )}
        <Base pose={pose} s={S} color={SEAL} art={id(101)} />
      </svg>
      <div className={`h-learn-dial${phase === 'dial' ? ' is-closed' : ''}`} key={`d${k}`} aria-hidden>
        <span className="h-learn-dial-back">?</span>
        <span className="h-learn-dial-face">
          <Arrow col={m.col} size={30} color={m.c === 'w' ? '#fff' : color} />
          <b>{m.speed}</b>
        </span>
      </div>
      <p className="h-learn-cap" aria-live="off">
        {phase === 'dial' ? tt("Disco virado para baixo. Revelando...") : `${COL_NAME[m.col]} ${m.speed}, ${DIFF_NAME[m.c]}`}
      </p>
    </div>
  );
}
