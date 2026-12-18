import { useState } from 'react';
import { Link } from './router';
import { tt } from '../i18n/t';

/* Abertura da Arena: o que é, o que muda em relação à mesa e uma ilustração do jogo físico. */

const LIMITS: [string, string][] = [
  [tt("Medidas"), tt("Mesa, bases e gabaritos podem diferir alguns milímetros das peças oficiais.")],
  [tt("Cartas"), tt("Algumas ações de melhoria (como Dimension Door, Fly e Time Stop) ainda não funcionam. Essas ações aparecem desativadas na partida.")],
  [tt("Charm e Suggestion"), tt("A criatura afetada fica sem ação e sem ataque, em vez de obedecer a quem lançou a magia.")],
  [tt("Aventuras"), tt("O app monta as legiões, sem artefatos, e decide o que o livreto deixa aos jogadores (pulsos, basiliscos, armadilhas). A IA ainda mira pouco os objetivos.")],
  [tt("Salvamento"), tt("A partida em andamento fica neste navegador. Quando termina, vai para o seu histórico (na conta, se você entrar).")],
];

export function ArenaIntro() {
  // No computador a lista abre aberta; no celular fica fechada para o início da partida aparecer antes.
  const [wide] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 901px)').matches);
  return (
    <section className="lb-intro">
      <div className="lb-copy">
        <p className="lb-kicker">{tt("D&D Attack Wing · contra a IA")}</p>
        <h1 className="lb-title">{tt("ARENA")}</h1>
        <p className="lb-lead">{tt("Uma partida completa contra a IA. Você planeja os discos e escolhe ações e ataques; o app mede os movimentos, aplica as regras e rola os dados.")}</p>
        <details className="lb-limits" open={wide}>
          <summary>{tt("O que muda em relação à mesa")}</summary>
          <ul>{LIMITS.map(([t, d]) => <li key={t}><b>{t}.</b> {d}</li>)}</ul>
        </details>
        <p className="lb-learn">{tt("Primeira vez?")} <Link className="text-link" to="/aprender">{tt("Aprenda a jogar em 18 passos")}</Link> · <Link className="text-link" to="/regras">{tt("Regras do jogo")}</Link></p>
      </div>
      <RealTable />
    </section>
  );
}

const LEGEND = [tt("Miniatura na base"), tt("Disco de manobras"), tt("Gabarito de movimento"), tt("Dados de ataque e defesa"), tt("Carta da criatura")];

function Marker({ n, x, y }: { n: number; x: number; y: number }) {
  return (
    <g className="lb-mk">
      <circle cx={x} cy={y} r="17" />
      <text x={x} y={y + 6} textAnchor="middle">{n}</text>
    </g>
  );
}

/** Dado de 8 faces visto de cima. */
function Die8({ x, y, r = 0, kind, icon }: { x: number; y: number; r?: number; kind: 'atk' | 'def'; icon?: string }) {
  const s = 23, k = 9.5;
  const pts = [[-k, -s], [k, -s], [s, -k], [s, k], [k, s], [-k, s], [-s, k], [-s, -k]].map((p) => p.join(',')).join(' ');
  return (
    <g transform={`translate(${x} ${y}) rotate(${r})`} filter="url(#lb-sh)">
      <polygon points={pts} fill={kind === 'atk' ? '#b3262b' : '#2f7d45'} stroke={kind === 'atk' ? '#7c1418' : '#1d5530'} strokeWidth="2" />
      <polygon points="0,-13 13,0 0,13 -13,0" fill="#fff" opacity=".12" />
      {icon ? <image href={`/icons/${icon}.png`} x="-11" y="-11" width="22" height="22" /> : <rect x="-8" y="-8" width="16" height="16" rx="3" fill="#fff" opacity=".9" />}
    </g>
  );
}

/** Ilustração de uma partida na mesa física, em leve perspectiva. */
export function RealTable() {
  return (
    <figure className="lb-real">
      <div className="lb-real-view">
        <div className="lb-mat">
          <svg viewBox="0 0 900 620" role="img" aria-label={tt("Ilustração de uma partida de D&D Attack Wing na mesa")}>
            <defs>
              <radialGradient id="lb-felt" cx="50%" cy="45%" r="75%">
                <stop offset="0" stopColor="#3b5560" />
                <stop offset="1" stopColor="#1c2a31" />
              </radialGradient>
              <filter id="lb-sh" x="-30%" y="-30%" width="160%" height="170%">
                <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#000" floodOpacity=".45" />
              </filter>
              <pattern id="lb-a101" patternContentUnits="objectBoundingBox" width="1" height="1">
                <image href="/cards/c-101.webp" x="-0.52" y="-0.3" width="3" height="4.2" preserveAspectRatio="none" />
              </pattern>
              <pattern id="lb-a103" patternContentUnits="objectBoundingBox" width="1" height="1">
                <image href="/cards/c-103.webp" x="-1" y="-0.34" width="3" height="4.2" preserveAspectRatio="none" />
              </pattern>
            </defs>
            <rect width="900" height="620" rx="18" fill="url(#lb-felt)" />
            <rect x="14" y="14" width="872" height="592" rx="12" fill="none" stroke="#fff" strokeOpacity=".08" strokeWidth="2" strokeDasharray="8 10" />

            {/* carta da criatura */}
            <g transform="translate(36 312) rotate(-7)" filter="url(#lb-sh)">
              <image href="/cards/c-101.webp" width="170" height="238" />
            </g>

            {/* disco de manobras */}
            <g transform="translate(140 150)" filter="url(#lb-sh)">
              <circle r="78" fill="#2a2420" stroke="#8a7350" strokeWidth="4" />
              <circle r="60" fill="#3a322b" />
              {Array.from({ length: 12 }).map((_, i) => <line key={i} x1="0" y1="-60" x2="0" y2="-72" stroke="#8a7350" strokeWidth="3" transform={`rotate(${i * 30})`} />)}
              <path d="M-30,-62 A68,68 0 0 1 30,-62 L16,-20 A22,22 0 0 0 -16,-20 Z" fill="#f2e6cc" />
              <path d="M0,-30 V-54 M-8,-46 L0,-56 L8,-46" stroke="#23774a" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              <circle r="12" fill="#8a7350" />
            </g>

            {/* gabarito reto e a base que avança por ele */}
            <g transform="translate(470 250) rotate(-18)">
              <rect x="-26" y="-150" width="52" height="150" rx="4" fill="#ead9b2" stroke="#b49a68" strokeWidth="2" opacity=".95" filter="url(#lb-sh)" />
              <path d="M0,-30 V-118 M-10,-104 L0,-120 L10,-104" stroke="#8c2b22" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity=".55" />
              <text x="0" y="-12" textAnchor="middle" fontSize="20" fontWeight="800" fill="#8c2b22" opacity=".7">3</text>
              <g className="lb-glide">
                <ellipse cx="6" cy="44" rx="40" ry="20" fill="#000" opacity=".35" />
                <rect x="-44" y="0" width="88" height="88" rx="6" fill="#f6efe3" stroke="#8c2b22" strokeWidth="5" filter="url(#lb-sh)" />
                <path d="M-44,0 L0,44 L44,0 Z" fill="#8c2b22" opacity=".18" />
                <rect x="-4" y="16" width="8" height="30" fill="#5c4a35" />
                <circle cx="0" cy="22" r="34" fill="url(#lb-a101)" stroke="#8c2b22" strokeWidth="4" filter="url(#lb-sh)" />
              </g>
            </g>

            {/* criatura do oponente */}
            <g transform="translate(720 140) rotate(200)">
              <ellipse cx="-8" cy="-26" rx="44" ry="22" fill="#000" opacity=".35" />
              <rect x="-46" y="-46" width="92" height="92" rx="6" fill="#f6efe3" stroke="#1f6fb5" strokeWidth="5" filter="url(#lb-sh)" />
              <path d="M-46,-46 L0,0 L46,-46 Z" fill="#1f6fb5" opacity=".18" />
              <circle cx="0" cy="-8" r="36" fill="url(#lb-a103)" stroke="#1f6fb5" strokeWidth="4" filter="url(#lb-sh)" />
            </g>

            {/* fichas */}
            <g filter="url(#lb-sh)">
              <circle cx="600" cy="300" r="17" fill="#fff" stroke="#23774a" strokeWidth="4" />
              <image href="/icons/dodge.png" x="589" y="289" width="22" height="22" />
              <circle cx="636" cy="318" r="17" fill="#fff" stroke="#23774a" strokeWidth="4" />
              <image href="/icons/concentrate.png" x="625" y="307" width="22" height="22" />
            </g>

            {/* dados */}
            <Die8 x={640} y={470} r={8} kind="atk" icon="hit" />
            <Die8 x={698} y={452} r={-14} kind="atk" icon="critical" />
            <Die8 x={676} y={514} r={22} kind="atk" />
            <Die8 x={770} y={486} r={-6} kind="def" icon="dodge" />
            <Die8 x={820} y={520} r={17} kind="def" />

            <Marker n={1} x={772} y={70} />
            <Marker n={2} x={236} y={86} />
            <Marker n={3} x={548} y={150} />
            <Marker n={4} x={606} y={548} />
            <Marker n={5} x={228} y={352} />
          </svg>
        </div>
      </div>
      <figcaption>
        <ol className="lb-legend">{LEGEND.map((l) => <li key={l}>{l}</li>)}</ol>
        <p>{tt("Na mesa física, cada criatura tem miniatura, base, carta e disco de manobras. Os gabaritos, a régua e os dados ficam no meio. Na Arena, tudo isso vira a mesa virtual.")}</p>
      </figcaption>
    </figure>
  );
}
