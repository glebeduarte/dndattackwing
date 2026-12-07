import { useEffect, useRef, useState } from 'react';
import { tt } from '../i18n/t';

type Lenis = { scrollTo: (t: number, o?: { duration?: number }) => void };

/* Botão fixo no canto de baixo que volta ao topo. Funciona com a rolagem da janela
   (página inicial) e com a de qualquer painel que role por dentro (a folha do portal). */
export function BackToTop({ threshold = 400 }: { threshold?: number }) {
  const [show, setShow] = useState(false);
  const target = useRef<HTMLElement | Window>(window);

  useEffect(() => {
    const onScroll = (e: Event) => {
      const t = e.target;
      const el = t === document || t === window ? window : (t as HTMLElement);
      // Ignora listas que rolam de lado ou caixas pequenas.
      if (el !== window && (el as HTMLElement).clientHeight < window.innerHeight * 0.5) return;
      const top = el === window ? window.scrollY : (el as HTMLElement).scrollTop;
      target.current = el;
      setShow(top > threshold);
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', onScroll, { capture: true });
  }, [threshold]);

  const goTop = () => {
    const el = target.current;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lenis = (window as unknown as { __lenis?: Lenis }).__lenis;
    if (el === window && lenis) { lenis.scrollTo(0, { duration: 1.1 }); return; }
    el.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <button
      type="button"
      className={`to-top${show ? ' is-on' : ''}`}
      onClick={goTop}
      aria-label={tt("Voltar ao topo")}
      title={tt("Voltar ao topo")}
      tabIndex={show ? 0 : -1}
      aria-hidden={!show}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 19V5M5 12l7-7 7 7" />
      </svg>
    </button>
  );
}
