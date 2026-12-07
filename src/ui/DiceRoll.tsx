import { useRef, useState } from 'react';
import { tt } from '../i18n/t';

/* Dados de ataque em CSS 3D. O resultado segue as chances do dado de 8 faces do jogo
   (3 acertos, 1 crítico, 4 sem efeito); o cubo mostra 6 dessas faces. */
type Result = 'acerto' | 'crítico' | 'erro';
const FACES: { kind: Result; glyph: string; name: string }[] = [
  { kind: 'acerto', glyph: '✦', name: 'acerto' },
  { kind: 'crítico', glyph: '✲', name: 'crítico' },
  { kind: 'acerto', glyph: '✦', name: 'acerto' },
  { kind: 'erro', glyph: '◉', name: 'foco' },
  { kind: 'erro', glyph: '', name: tt("em branco") },
  { kind: 'acerto', glyph: '✦', name: 'acerto' },
];
// Rotação do cubo que deixa cada face de frente.
const FACE_ROT: [number, number][] = [[0, 0], [0, 180], [0, -90], [0, 90], [-90, 0], [90, 0]];

function sample(): number {
  const r = Math.random() * 8;
  const kind: Result = r < 3 ? 'acerto' : r < 4 ? 'crítico' : 'erro';
  const options = FACES.map((f, i) => [f, i] as const).filter(([f]) => f.kind === kind);
  return options[Math.floor(Math.random() * options.length)][1];
}

export function DiceRoll({ count = 2 }: { count?: number }) {
  const cubes = useRef<(HTMLDivElement | null)[]>([]);
  const [faces, setFaces] = useState<number[]>(() => Array.from({ length: count }, (_, i) => [0, 2][i % 2]));
  const [rolling, setRolling] = useState(false);
  const [rolled, setRolled] = useState(false);

  const roll = () => {
    const next = faces.map(() => sample());
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setRolling(!still);
    import('gsap').then(({ gsap }) => next.forEach((f, i) => {
      const el = cubes.current[i];
      if (!el) return;
      const [x, y] = FACE_ROT[f];
      if (still) { gsap.set(el, { rotationX: x, rotationY: y }); return; }
      const cx = (gsap.getProperty(el, 'rotationX') as number) % 360;
      const cy = (gsap.getProperty(el, 'rotationY') as number) % 360;
      gsap.set(el, { rotationX: cx, rotationY: cy });
      gsap.to(el, {
        rotationX: x + 360 * (2 + i),
        rotationY: y + 360 * (1 + i),
        duration: 0.9,
        ease: 'power3.out',
        onComplete: () => { if (i === next.length - 1) setRolling(false); },
      });
    }));
    setFaces(next);
    setRolled(true);
  };

  const results = faces.map((f) => FACES[f].kind);
  const hits = results.filter((r) => r === 'acerto').length;
  const crits = results.filter((r) => r === 'crítico').length;

  return (
    <div className="dice">
      <div className="dice-row">
        {faces.map((f, i) => (
          <div key={i} className="die" aria-hidden>
            <div className="die-cube" ref={(n) => { cubes.current[i] = n; }} style={{ transform: `rotateX(${FACE_ROT[f][0]}deg) rotateY(${FACE_ROT[f][1]}deg)` }}>
              {FACES.map((face, k) => (
                <span key={k} className={`die-face die-f${k + 1}`} data-kind={face.kind}>{face.glyph}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="dice-side">
        <button type="button" className="h-btn h-btn-light" onClick={roll}>{tt("Rolar dados de ataque")}</button>
        <p className="dice-result" aria-live="polite">
          {!rolled ? tt("Dois dados de ataque prontos para rolar.") : rolling ? tt("Rolando…") : results.join(tt(' e '))}
          {rolled && !rolling && <span>{hits + crits ? tt(" · {0} dano{1}{2}", hits + crits, hits + crits > 1 ? 's' : '', crits ? tt(", {0} crítico", crits) : '') : tt(" · nenhum dano")}</span>}
        </p>
      </div>
    </div>
  );
}
