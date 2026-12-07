import { forwardRef, useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { tt } from '../i18n/t';

/* Carta com inclinação 3D e brilho holográfico que acompanham o ponteiro.
   Só reage com mouse ou caneta (hover e ponteiro fino) e sem preferência por movimento reduzido.
   No teclado, o foco recebe o mesmo destaque do hover. */
const FINE = tt("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
const MAX = 10; // graus

export const TiltCard = forwardRef<HTMLDivElement, { children: ReactNode; className?: string; style?: CSSProperties; label?: string }>(
  function TiltCard({ children, className, style, label }, outer) {
    const ref = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
      const el = ref.current;
      if (!el || !window.matchMedia(FINE).matches) return;
      let frame = 0;
      const set = (px: number, py: number) => {
        el.style.setProperty('--rx', `${((0.5 - py) * 2 * MAX).toFixed(2)}deg`);
        el.style.setProperty('--ry', `${((px - 0.5) * 2 * MAX).toFixed(2)}deg`);
        el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
        el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
        // A sombra vai para o lado oposto da inclinação.
        el.style.setProperty('--sx', `${((0.5 - px) * 24).toFixed(1)}px`);
        el.style.setProperty('--sy', `${((0.5 - py) * 24).toFixed(1)}px`);
      };
      const move = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        const py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          el.classList.add('is-tilting');
          set(px, py);
        });
      };
      const leave = () => {
        cancelAnimationFrame(frame);
        el.classList.remove('is-tilting');
        set(0.5, 0.5);
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerleave', leave);
      return () => {
        cancelAnimationFrame(frame);
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerleave', leave);
      };
    }, []);

    return (
      <div
        ref={(n) => {
          ref.current = n;
          if (typeof outer === 'function') outer(n);
          else if (outer) outer.current = n;
        }}
        className={`tilt${className ? ` ${className}` : ''}`}
        style={style}
        tabIndex={0}
        role={label ? 'img' : undefined}
        aria-label={label}
      >
        <div className="tilt-in">{children}</div>
      </div>
    );
  },
);
