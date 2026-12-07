import { useLayoutEffect, type RefObject } from 'react';
import { tt } from '../i18n/t';
import 'lenis/dist/lenis.css';

type Gsap = typeof import('gsap').gsap;
type ST = typeof import('gsap/ScrollTrigger').ScrollTrigger;
type LenisCtor = typeof import('lenis').default;

const MOTION = tt("(prefers-reduced-motion: no-preference)");
const DESKTOP = tt("(min-width: 900px) and (prefers-reduced-motion: no-preference)");
const SMOOTH = tt("(min-width: 900px) and (pointer: fine) and (prefers-reduced-motion: no-preference)");

/* Todo o movimento da página inicial. Tudo o que é criado aqui é desfeito ao sair da rota
   (gsap.context().revert() e gsap.matchMedia().revert()), para não vazar entre páginas. */
export function useScrollFx(root: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const reveal = setupReveal(el);
    const counters = runCounters(el);
    let dispose = () => {};
    let cancelled = false;
    // O GSAP e o Lenis chegam depois da primeira pintura, para não atrasar a capa.
    Promise.all([import('gsap'), import('gsap/ScrollTrigger'), import('lenis')]).then(([g, st, l]) => {
      if (cancelled) return;
      dispose = setupFx(el, g.gsap, st.ScrollTrigger, l.default);
    });
    return () => {
      cancelled = true;
      dispose();
      counters();
      reveal();
    };
  }, [root]);
}

function setupFx(el: HTMLElement, gsap: Gsap, ScrollTrigger: ST, Lenis: LenisCtor) {
    gsap.registerPlugin(ScrollTrigger);
    const q = <T extends Element = HTMLElement>(s: string) => Array.from(el.querySelectorAll<T & Element>(s)) as unknown as T[];
    const one = <T extends Element = HTMLElement>(s: string) => el.querySelector(s) as T | null;
    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => {
      /* ---------- capa ---------- */
      mm.add(MOTION, () => {
        const art = one('.h-hero-art');
        const mist = one('.h-hero-mist');
        const hero = one('.h-hero');
        if (hero && art && mist) {
          gsap.to(art, { yPercent: 15, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
          gsap.to(mist, { yPercent: 30, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
          if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
            const ax = gsap.quickTo(art, 'x', { duration: 0.8, ease: 'power3' });
            const ay = gsap.quickTo(art, 'y', { duration: 0.8, ease: 'power3' });
            const mx = gsap.quickTo(mist, 'x', { duration: 1.1, ease: 'power3' });
            const my = gsap.quickTo(mist, 'y', { duration: 1.1, ease: 'power3' });
            const onMove = (e: PointerEvent) => {
              const r = hero.getBoundingClientRect();
              const dx = ((e.clientX - r.left) / r.width - 0.5) * 2;
              const dy = ((e.clientY - r.top) / r.height - 0.5) * 2;
              ax(dx * -6); ay(dy * -6); mx(dx * 12); my(dy * 12);
            };
            hero.addEventListener('pointermove', onMove);
            return () => hero.removeEventListener('pointermove', onMove);
          }
        }
      });

      /* ---------- leque de cartas ---------- */
      mm.add(MOTION, () => {
        const fan = one('.h-fan');
        const cards = q('.h-fan > .tilt');
        if (!fan || !cards.length) return;
        const angles = [-12, -4, 4, 12];
        gsap.fromTo(
          cards,
          {
            '--fx': (_i: number, c: HTMLElement) => `${fan.clientWidth / 2 - (c.offsetLeft + c.offsetWidth / 2)}px`,
            '--fr': '0deg',
            '--fy': '0px',
          },
          {
            '--fx': '0px',
            '--fr': (i: number) => `${angles[i] ?? 0}deg`,
            '--fy': (i: number) => (i === 0 || i === cards.length - 1 ? '18px' : '0px'),
            ease: 'none',
            scrollTrigger: { trigger: fan, start: 'top 80%', end: 'center center', scrub: true, invalidateOnRefresh: true },
          },
        );
      });

      /* ---------- anatomia pinada ---------- */
      mm.add(DESKTOP, () => {
        const sec = one('.h-game');
        const fig = one('.h-anatomy');
        const items = q('.h-anatomy dl > div');
        const halos = q('.h-halo');
        const svg = one<SVGSVGElement>('.h-lines');
        if (!sec || !fig || !svg || !items.length) return;
        const paths = q<SVGPathElement>('.h-lines path');
        const draw = () => {
          const f = fig.getBoundingClientRect();
          const card = fig.querySelector('.h-anatomy-card')?.getBoundingClientRect();
          svg.setAttribute('viewBox', `0 0 ${f.width} ${f.height}`);
          paths.forEach((p, i) => {
            const h = halos.find((x) => x.dataset.step === String(i));
            const dt = items[i]?.querySelector('dt');
            if (!h || !dt) return;
            const a = h.getBoundingClientRect();
            const b = dt.getBoundingClientRect();
            const x1 = (card ? Math.max(a.right, card.right) : a.right) - f.left + 6, y1 = a.top + a.height / 2 - f.top;
            const x2 = b.left - f.left - 10, y2 = b.top + b.height / 2 - f.top;
            const mid = x1 + (x2 - x1) * 0.55;
            p.setAttribute('d', `M${a.right - f.left},${y1} L${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`);
            const len = p.getTotalLength();
            p.style.strokeDasharray = `${len}`;
          });
        };
        draw();
        gsap.set(items, { opacity: 0.3 });
        gsap.set(halos, { opacity: 0, scale: 0.8 });
        gsap.set(paths, { strokeDashoffset: (_i: number, p: SVGPathElement) => p.getTotalLength() });
        svg.classList.add('is-on');
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: { trigger: sec, start: 'center center', end: '+=250%', pin: true, scrub: 0.5, onRefreshInit: draw },
        });
        items.forEach((it, i) => {
          const hs = halos.filter((x) => x.dataset.step === String(i));
          const at = i;
          if (i > 0) {
            tl.to(halos.filter((x) => x.dataset.step === String(i - 1)), { opacity: 0, duration: 0.3 }, at);
            tl.to(paths[i - 1], { opacity: 0, duration: 0.3 }, at);
          }
          tl.to(it, { opacity: 1, duration: 0.4 }, at);
          tl.to(hs, { opacity: 1, scale: 1, duration: 0.4 }, at);
          tl.to(paths[i], { strokeDashoffset: 0, opacity: 1, duration: 0.6 }, at);
        });
        tl.to({}, { duration: 0.6 });
        return () => svg.classList.remove('is-on');
      });

      /* ---------- linha do tempo das ondas ---------- */
      mm.add(DESKTOP, () => {
        const sec = one('.h-timeline');
        const view = one('.h-wave-view');
        const list = one('.h-wave-list');
        const bar = one('.h-wave-bar > i');
        if (!sec || !view || !list) return;
        sec.classList.add('is-pinned');
        const dist = () => Math.max(0, list.scrollWidth - view.clientWidth);
        const tween = gsap.to(list, {
          x: () => -dist(),
          ease: 'none',
          scrollTrigger: {
            trigger: sec, start: 'top top', end: () => `+=${dist()}`, pin: true, scrub: 1, invalidateOnRefresh: true,
            onUpdate: (st) => { if (bar) gsap.set(bar, { scaleX: st.progress }); },
          },
        });
        for (const li of q('.h-wave-list > li')) {
          ScrollTrigger.create({
            trigger: li, containerAnimation: tween, start: 'left 62%',
            onEnter: () => li.classList.add('is-up'), onLeaveBack: () => li.classList.remove('is-up'),
          });
        }
        return () => sec.classList.remove('is-pinned');
      });

      /* ---------- cartas de dano: saem do monte e viram ---------- */
      mm.add(MOTION, () => {
        const wrap = one('.h-play-cards');
        const pile = one('.h-pile');
        const cards = q('.h-play-cards > .tilt');
        if (!wrap || !pile || !cards.length) return;
        const angles = [-8, 0, 8];
        const fromPile = (c: HTMLElement) => {
          const p = pile.getBoundingClientRect(), r = c.getBoundingClientRect();
          return `${p.left + p.width / 2 - (r.left + r.width / 2)}px`;
        };
        const tl = gsap.timeline({ scrollTrigger: { trigger: wrap, start: 'top 75%', once: true } });
        cards.forEach((c, i) => {
          const flip = c.querySelector('.h-flip');
          tl.fromTo(c, { '--fx': fromPile(c), '--fr': '0deg' }, { '--fx': '0px', '--fr': `${angles[i]}deg`, duration: 0.7, ease: 'power3.out' }, i * 0.28);
          if (flip) tl.fromTo(flip, { rotationY: 180 }, { rotationY: 0, duration: 0.7, ease: 'power2.out' }, i * 0.28 + 0.1);
        });
      });

      /* ---------- seções escuras sobem por cima ---------- */
      mm.add(MOTION, () => {
        for (const dark of q('.h-rise')) {
          const prev = dark.previousElementSibling as HTMLElement | null;
          if (!prev) continue;
          gsap.fromTo(prev, { scale: 1 }, { scale: 0.96, transformOrigin: '50% 100%', ease: 'none', scrollTrigger: { trigger: dark, start: 'top bottom', end: 'top top', scrub: true } });
        }
      });

      /* ---------- rolagem suave no desktop ---------- */
      mm.add(SMOOTH, () => {
        const lenis = new Lenis({ lerp: 0.1, anchors: true });
        lenis.on('scroll', ScrollTrigger.update);
        // O botão de subir usa a mesma rolagem suave quando ela existe.
        (window as unknown as { __lenis?: unknown }).__lenis = lenis;
        const raf = (t: number) => lenis.raf(t * 1000);
        gsap.ticker.add(raf);
        gsap.ticker.lagSmoothing(0);
        return () => {
          gsap.ticker.remove(raf);
          gsap.ticker.lagSmoothing(500, 33);
          delete (window as unknown as { __lenis?: unknown }).__lenis;
          lenis.destroy();
        };
      });
    }, el);

    // As imagens mudam a altura das seções; recalcula os gatilhos quando carregam.
    const imgs = q<HTMLImageElement>('img');
    const refresh = () => ScrollTrigger.refresh();
    imgs.forEach((i) => { if (!i.complete) i.addEventListener('load', refresh, { once: true }); });

    ScrollTrigger.refresh();
    return () => {
      imgs.forEach((i) => i.removeEventListener('load', refresh));
      mm.revert();
      ctx.revert();
    };
}

/* Contadores da capa: sobem de 0 ao valor em 1,4 s ao abrir a página. */
function runCounters(el: HTMLElement) {
  const nodes = Array.from(el.querySelectorAll<HTMLElement>('[data-count]'));
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const t0 = performance.now() + 400;
  let frame = 0;
  const tick = (t: number) => {
    const k = Math.min(1, Math.max(0, (t - t0) / 1400));
    const e = 1 - Math.pow(1 - k, 3);
    nodes.forEach((n) => { n.textContent = String(Math.round(Number(n.dataset.count) * e)); });
    if (k < 1) frame = requestAnimationFrame(tick);
  };
  nodes.forEach((n) => { n.textContent = '0'; });
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    nodes.forEach((n) => { n.textContent = n.dataset.count ?? ''; });
  };
}

/* Revelação por bloco: cada filho de .h-reveal entra com opacidade e 16px de subida,
   em cascata de 0,06 s por filho (no máximo 6 passos). Com 30% da área na tela,
   tudo fica opaco na hora, sem esperar a cascata. */
function setupReveal(el: HTMLElement) {
  const blocks = Array.from(el.querySelectorAll<HTMLElement>('.h-reveal'));
  if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  blocks.forEach((b) => Array.from(b.children).forEach((c, i) => (c as HTMLElement).style.setProperty('--d', `${Math.min(i, 5) * 0.06}s`)));
  el.classList.add('h-anim');
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const t = e.target as HTMLElement;
        const vh = e.rootBounds?.height ?? window.innerHeight;
        if (e.intersectionRatio >= 0.15 || e.intersectionRect.height >= vh * 0.15) t.classList.add('is-in');
        if (e.intersectionRatio >= 0.3 || e.intersectionRect.height >= vh * 0.3) {
          t.classList.add('is-in', 'is-done');
          io.unobserve(t);
        }
      }
    },
    { threshold: [0, 0.15, 0.3], rootMargin: '0px 0px -10% 0px' },
  );
  blocks.forEach((b) => io.observe(b));
  return () => {
    io.disconnect();
    el.classList.remove('h-anim');
  };
}
