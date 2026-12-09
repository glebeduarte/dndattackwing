// Cenas ilustradas e animadas do tutorial, uma por passo.
import { useEffect, useMemo, useState, type CSSProperties, type ReactElement } from 'react';
import { catalog } from '../../store';
import { DAMAGE_CARDS } from '../../data/damage';
import { DamageCardView } from '../../ui/DamageCard';
import { tt } from '../../i18n/t';
import type { Pose } from '../../engine/table';
import {
  Arrow, Ava, Base, BLUE, Chip, COL_NAME, COL_SHORT, COPPER, DIFF_COLOR, DIFF_NAME, Die, GOLD, GREEN, MUTED, PAPER, RED, SEAL,
  maneuverRun, reduced, useArt, useCycle, useMover, useTicker, useTimeline, useTween, type Face,
} from './tutorialKit';

/* ============ 1. a mesa ============ */

export function SceneIntro() {
  const { defs, id } = useArt();
  const [k] = useTicker(6000);
  return (
    <figure className="tu-fig">
      <svg viewBox="0 0 400 300" className="tu-svg" role="img" aria-label={tt("Duas legiões, uma de cada lado da mesa")}>
        {defs}
        <rect width="400" height="300" rx="10" fill={PAPER} />
        <rect x="0" y="0" width="400" height="56" fill={BLUE} opacity="0.14" />
        <rect x="0" y="244" width="400" height="56" fill={SEAL} opacity="0.14" />
        <text x="14" y="22" className="tu-svg-label">{tt("Legião do oponente")}</text>
        <text x="14" y="288" className="tu-svg-label">{tt("Sua legião")}</text>
        <g key={k}>
          <g className="tu-a-north"><Base pose={{ x: 250, y: 40, a: 180 }} s={50} color={BLUE} art={id(103)} /></g>
          <g className="tu-a-south"><Base pose={{ x: 150, y: 260, a: 0 }} s={50} color={SEAL} art={id(101)} /></g>
          <g className="tu-a-clash"><circle cx="200" cy="150" r="20" fill="#f3c24f" opacity="0.85" /><circle cx="200" cy="150" r="34" fill="none" stroke="#f3c24f" strokeWidth="3" /></g>
        </g>
      </svg>
      <figcaption>{tt("Balagos e Eshaedra, dois dragões da caixa básica, avançam um contra o outro numa mesa de 90 x 90 cm.")}</figcaption>
    </figure>
  );
}

/* ============ 2. a caixa ============ */

const BOX: { t: string; d: string; art: () => ReactElement }[] = [
  { t: tt("Miniatura na base"), d: tt("A criatura em si. Voadoras ficam sobre um pino transparente; as do chão, sobre um conector baixo."), art: () => (
    <div className="tu-box-mini"><Ava uid={101} size={46} ring={SEAL} /><span className="tu-box-pin" /><span className="tu-box-base" /></div>
  ) },
  { t: tt("Ficha da base"), d: tt("Encaixa na base. Mostra o arco frontal, o nível e os valores principais durante o movimento."), art: () => (
    <svg viewBox="0 0 60 60" width="64"><rect x="4" y="4" width="52" height="52" rx="4" fill="#fbf8f3" stroke={SEAL} strokeWidth="2.5" /><path d="M4 4 L30 30 L56 4 Z" fill={SEAL} opacity=".18" /><circle cx="30" cy="40" r="9" fill={SEAL} /><text x="30" y="44" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="700">8</text></svg>
  ) },
  { t: tt("Carta de criatura"), d: tt("Custo, nível, ataque, defesa, vida, armadura, ações e armas. É a ficha completa da criatura."), art: () => <img src="/cards/c-101.webp" alt="" className="tu-box-card" /> },
  { t: tt("Cartas de melhoria"), d: tt("Sopros, magias, armas e talentos que você compra com pontos e equipa nas criaturas."), art: () => <img src="/cards/u-108.webp" alt="" className="tu-box-card" /> },
  { t: tt("Disco de manobras"), d: tt("Um por criatura. Você escolhe a manobra em segredo, girando o disco."), art: () => (
    <svg viewBox="0 0 60 60" width="64"><circle cx="30" cy="30" r="27" fill="#2a221d" stroke={GOLD} strokeWidth="2" /><rect x="21" y="9" width="18" height="24" rx="3" fill="#fff" /><path d="M30 29 V15 M26 19 L30 14 L34 19" stroke={GREEN} strokeWidth="2.6" fill="none" strokeLinecap="round" /><circle cx="30" cy="30" r="3" fill={GOLD} /></svg>
  ) },
  { t: tt("Gabaritos"), d: tt("Peças de papelão com o formato exato de cada manobra. Mostram para onde a criatura vai."), art: () => (
    <svg viewBox="0 0 80 60" width="84"><rect x="6" y="8" width="9" height="46" rx="2" fill={GOLD} /><path d="M26 54 V34 Q26 20 42 12" stroke={GOLD} strokeWidth="9" fill="none" /><path d="M54 54 V40 Q54 26 70 26" stroke={GOLD} strokeWidth="9" fill="none" /></svg>
  ) },
  { t: tt("Régua de alcance"), d: tt("Quatro trechos numerados. Mede a distância entre as bases na hora de atacar."), art: () => (
    <div className="tu-box-ruler">{[1, 2, 3, 4].map((n) => <span key={n}>{n}</span>)}</div>
  ) },
  { t: tt("Dados"), d: tt("Vermelhos para atacar, verdes para defender."), art: () => (
    <div className="tu-box-dice"><Die kind="atk" face="hit" /><Die kind="def" face="dodge" /></div>
  ) },
  { t: tt("Cartas de dano"), d: tt("Cada ferimento vira uma carta. Viradas para cima, trazem um efeito ruim."), art: () => (
    <div className="tu-box-dmg"><span className="tu-cardback" /><span className="tu-cardback is-up">✦</span></div>
  ) },
  { t: tt("Fichas"), d: tt("Marcam ações, exaustão, altitude e a duração das melhorias."), art: () => (
    <div className="tu-box-chips"><Chip icon="dodge" /><Chip icon="target" /><Chip icon="concentrate" /></div>
  ) },
];

export function SceneBox() {
  const { i, pick } = useCycle(BOX.length, 2600);
  return (
    <div className="tu-box">
      <ul className="tu-box-grid">
        {BOX.map((b, k) => (
          <li key={b.t} style={{ animationDelay: `${k * 70}ms` }}>
            <button type="button" className={k === i ? 'is-on' : ''} onClick={() => pick(k)} aria-pressed={k === i}>
              <span className="tu-box-art">{b.art()}</span>
              <span className="tu-box-name">{b.t}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="tu-callout" key={i}><strong>{BOX[i].t}.</strong> {BOX[i].d}</p>
    </div>
  );
}

/* ============ 3 e 4. ler uma carta ============ */

export interface Zone { t: string; d: string; x: number; y: number; w: number; h: number; round?: boolean }

export function CardZones({ src, alt, zones, ms = 3400 }: { src: string; alt: string; zones: Zone[]; ms?: number }) {
  const { i, pick, auto, resume } = useCycle(zones.length, ms);
  const z = zones[i];
  return (
    <div className="tu-cz">
      <div className="tu-cz-card">
        <img src={src} alt={alt} />
        <span
          className={`tu-cz-ring${z.round ? ' is-round' : ''}`}
          style={{ left: `${z.x}%`, top: `${z.y}%`, width: `${z.w}%`, height: `${z.h}%` }}
          aria-hidden
        />
      </div>
      <div className="tu-cz-side">
        <div className="tu-cz-now" key={i} aria-live="polite">
          <span className="tu-cz-count">{i + 1} / {zones.length}</span>
          <h3>{z.t}</h3>
          <p>{z.d}</p>
        </div>
        <ul className="tu-cz-list">
          {zones.map((zz, k) => (
            <li key={zz.t}><button type="button" className={k === i ? 'is-on' : ''} onClick={() => pick(k)}>{zz.t}</button></li>
          ))}
        </ul>
        {!auto && <button type="button" className="tu-link" onClick={resume}>{tt("Voltar a passar sozinho")}</button>}
      </div>
    </div>
  );
}

export const CREATURE_ZONES: Zone[] = [
  { t: tt("Custo"), d: tt("42 pontos de legião. O anel dourado marca uma carta de nome único: só pode haver uma na legião."), x: 2, y: 0.5, w: 21, h: 11.5, round: true },
  { t: tt("Espaços de melhoria"), d: tt("Cada ícone da coluna escura recebe uma melhoria do mesmo símbolo. Balagos tem três espaços de Dragão e um Arcano."), x: 3, y: 12, w: 15.5, h: 36 },
  { t: tt("Nível"), d: tt("Balagos tem nível 8. O nível decide a ordem: nível baixo move primeiro, nível alto ataca primeiro."), x: 75, y: 33, w: 20, h: 13, round: true },
  { t: tt("Nome e tipo"), d: tt("Balagos, um Dragão Vermelho Adulto. Algumas cartas citam o tipo, como \"só para dragões\"."), x: 52, y: 45, w: 47, h: 12 },
  { t: tt("Ataque (vermelho)"), d: tt("Quantos dados de ataque ele rola com as armas naturais: 5."), x: 0, y: 48.5, w: 23, h: 8.8 },
  { t: tt("Agilidade (verde)"), d: tt("Quantos dados de defesa ele rola quando é atacado: 1."), x: 0, y: 57, w: 23, h: 8.8 },
  { t: tt("Vida (amarelo)"), d: tt("Quantas cartas de dano ele aguenta: 6. Ao chegar a 6 cartas, é derrotado."), x: 0, y: 65.5, w: 23, h: 8.8 },
  { t: tt("Armadura (azul)"), d: tt("Quantos acertos normais ele ignora em cada ataque: 2. Críticos passam pela armadura."), x: 0, y: 74, w: 23, h: 8.8 },
  { t: tt("Habilidade especial"), d: tt("Uma regra só dele. Balagos rola 1 dado de ataque a mais contra quem tem menos cartas de dano do que ele."), x: 23, y: 59, w: 52, h: 21 },
  { t: tt("Ações"), d: tt("Os ícones no pé da carta: Investida, Esquiva e Adquirir alvo. Depois de mover, ele escolhe uma."), x: 30, y: 81, w: 40, h: 9.5 },
  { t: tt("Armas"), d: tt("Mordida no arco frontal e Cauda no traseiro, as duas corpo a corpo até Alcance 2. O número no triângulo é o alcance."), x: 74, y: 58, w: 25, h: 39 },
  { t: tt("Energia"), d: tt("Balagos é de Fogo. Um ataque de melhoria de Fogo contra ele começa com uma esquiva a favor dele."), x: 83, y: 0.5, w: 16, h: 11.5, round: true },
  { t: tt("Alinhamento"), d: tt("Mau. Algumas cartas só funcionam com criaturas de certo alinhamento."), x: 1.5, y: 89, w: 13.5, h: 10.5, round: true },
];

export const UPGRADE_ZONES: Zone[] = [
  { t: tt("Custo"), d: tt("O asterisco quer dizer custo variável: o valor de ataque da criatura, mais 5 se ela não for de Fogo. Em Balagos, sai por 5 pontos."), x: 1.5, y: 0.5, w: 18, h: 12.5, round: true },
  { t: tt("Tipo da melhoria"), d: tt("A silhueta mostra que é uma melhoria de Dragão. Ela só entra num espaço de Dragão."), x: 22, y: 4, w: 58, h: 36 },
  { t: tt("Nome"), d: tt("Fire Breath, o sopro de fogo. Embaixo, a categoria: arma de sopro."), x: 1, y: 40, w: 62, h: 14 },
  { t: tt("Alcance e tipo de ataque"), d: tt("Alcance 3, ataque à distância. O desenho no escudo indica a área: um cone que sai da frente do dragão."), x: 73, y: 37, w: 26.5, h: 18 },
  { t: tt("Efeito"), d: tt("Ataque: Balagos rola 5 dados contra cada criatura dentro do cone. Depois, a carta recebe 3 fichas de duração e só volta a ser usada quando todas saírem."), x: 2, y: 58, w: 96, h: 34 },
  { t: tt("Energia"), d: tt("O ataque é de Fogo. Criaturas de Fogo que forem atingidas por ele ganham uma esquiva extra."), x: 83, y: 0.5, w: 16, h: 11.5, round: true },
];

/* ============ 4. equipar ============ */

export function SceneUpgrade() {
  const [tab, setTab] = useState<'ler' | 'equipar'>('ler');
  return (
    <div className="tu-tabs-wrap">
      <div className="tu-seg" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'ler'} className={tab === 'ler' ? 'is-on' : ''} onClick={() => setTab('ler')}>{tt("Ler a carta")}</button>
        <button type="button" role="tab" aria-selected={tab === 'equipar'} className={tab === 'equipar' ? 'is-on' : ''} onClick={() => setTab('equipar')}>{tt("Equipar em Balagos")}</button>
      </div>
      {tab === 'ler' ? <CardZones src="/cards/u-108.webp" alt="Fire Breath" zones={UPGRADE_ZONES} /> : <Equip />}
    </div>
  );
}

function Equip() {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n === 0 || n >= 2) return;
    const t = window.setTimeout(() => setN((v) => v + 1), reduced() ? 0 : 1100);
    return () => window.clearTimeout(t);
  }, [n]);
  const total = 42 + (n >= 1 ? 5 : 0) + (n >= 2 ? 5 : 0);
  const slots: { icon: string; card?: ReactElement }[] = [
    { icon: 'dragon', card: n >= 1 ? <img src="/cards/u-108.webp" alt="Fire Breath" /> : undefined },
    { icon: 'dragon' },
    { icon: 'dragon' },
    { icon: 'arcane', card: n >= 2 ? <span className="tu-fake-card"><img src="/icons/arcane.png" alt="" width={22} height={22} /><b>Haste</b><small>{tt("Magia arcana")}</small></span> : undefined },
  ];
  return (
    <div className="tu-equip">
      <div className="tu-equip-board">
        <div className="tu-equip-who"><Ava uid={101} size={64} ring={SEAL} /><div><strong>Balagos</strong><span>{tt("42 pontos")}</span></div></div>
        <ol className="tu-slots">
          {slots.map((s, k) => (
            <li key={k} className={s.card ? 'is-full' : ''}>
              <img className="tu-slot-icon" src={`/icons/${s.icon}.png`} alt={s.icon === 'dragon' ? tt("Espaço de Dragão") : tt("Espaço Arcano")} width={26} height={26} />
              {s.card && <span className="tu-slot-card">{s.card}</span>}
            </li>
          ))}
        </ol>
      </div>
      <div className="tu-equip-sum">
        <p><span>Balagos</span><b className="num">42</b></p>
        <p className={n >= 1 ? 'is-in' : 'is-out'}><span>Fire Breath</span><b className="num">+5</b></p>
        <p className={n >= 2 ? 'is-in' : 'is-out'}><span>Haste</span><b className="num">+5</b></p>
        <p className="tu-equip-total"><span>{tt("Total da criatura")}</span><b className="num" key={total}>{total}</b></p>
      </div>
      <div className="tu-row">
        <button type="button" className="btn btn-primary" onClick={() => setN(1)} disabled={n > 0}>{tt("Equipar as melhorias")}</button>
        <button type="button" className="btn btn-secondary" onClick={() => setN(0)} disabled={n === 0}>{tt("Tirar")}</button>
      </div>
    </div>
  );
}

/* ============ 5. legião ============ */

const LEGION = [
  { name: 'Balagos', pts: 42, ava: <Ava uid={101} size={40} ring={SEAL} /> },
  { name: 'Fire Breath', pts: 5, ava: <img src="/icons/dragon.png" alt="" width={28} height={28} /> },
  { name: 'Haste', pts: 5, ava: <img src="/icons/arcane.png" alt="" width={28} height={28} /> },
  { name: 'Frost Giant Fighter', pts: 25, ava: <Ava who="giant" size={40} ring={BLUE} /> },
  { name: 'Aaqa Elite Squadron', pts: 24, ava: <Ava who="aarakocra" size={40} ring={COPPER} /> },
];
const LIMIT = 120;

export function SceneLegion() {
  const [s, replay] = useTimeline(LEGION.length + 3, 1200, 3200);
  const shown = LEGION.slice(0, Math.min(s + 1, LEGION.length));
  const total = shown.reduce((t, x) => t + x.pts, 0);
  const tryDup = s === LEGION.length;
  const done = s >= LEGION.length + 1;
  return (
    <div className="tu-legion">
      <div className="tu-meter" role="img" aria-label={tt("{0} de {1} pontos", total, LIMIT)}>
        <div className="tu-meter-bar">
          {shown.map((x, k) => (
            <span key={x.name} className={`tu-meter-seg tu-seg-${k}`} style={{ width: `${(x.pts / LIMIT) * 100}%` }} />
          ))}
        </div>
        <p className="tu-meter-num"><b className="num">{total}</b> / {LIMIT} {tt("pontos")}</p>
      </div>
      <ul className="tu-legion-list">
        {shown.map((x) => (
          <li key={x.name} className="tu-pop">
            <span className="tu-legion-ava">{x.ava}</span>
            <span>{x.name}</span>
            <b className="num">{x.pts}</b>
          </li>
        ))}
        {tryDup && (
          <li className="tu-legion-no tu-shake">
            <span className="tu-legion-ava"><Ava uid={101} size={40} ring={RED} /></span>
            <span>{tt("Balagos de novo?")}</span>
            <b>{tt("Não pode: nome único")}</b>
          </li>
        )}
      </ul>
      {done && <p className="tu-callout tu-pop">{tt("Legião pronta com {0} pontos. Sobram {1}, e quem gasta menos escolhe quem fica com a iniciativa.", total, LIMIT - total)}</p>}
      <button type="button" className="tu-link" onClick={replay}>{tt("Montar de novo")}</button>
    </div>
  );
}

/* ============ 6. posicionar ============ */

export function SceneSetup() {
  const { defs, id } = useArt();
  const [k] = useTicker(7500);
  return (
    <figure className="tu-fig">
      <svg viewBox="-40 -10 980 920" className="tu-svg" role="img" aria-label={tt("Mesa de 90 por 90 centímetros com as áreas iniciais")} key={k}>
        {defs}
        <rect x="0" y="0" width="900" height="900" rx="14" fill={PAPER} />
        {[150, 300, 450, 600, 750].map((v) => <line key={v} x1={v} y1="0" x2={v} y2="900" stroke="#d9cdb9" strokeWidth="2" />)}
        {[150, 300, 450, 600, 750].map((v) => <line key={`h${v}`} x1="0" y1={v} x2="900" y2={v} stroke="#d9cdb9" strokeWidth="2" />)}
        <g className="tu-a-fade" style={{ animationDelay: '200ms' }}>
          <rect x="0" y="0" width="900" height="150" fill={BLUE} opacity="0.22" />
          <text x="30" y="88" className="tu-svg-big" fill={BLUE}>{tt("Área inicial do oponente")}</text>
        </g>
        <g className="tu-a-fade" style={{ animationDelay: '500ms' }}>
          <rect x="0" y="750" width="900" height="150" fill={SEAL} opacity="0.22" />
          <text x="30" y="838" className="tu-svg-big" fill={SEAL}>{tt("Sua área inicial")}</text>
        </g>
        <g className="tu-a-slide" style={{ animationDelay: '900ms' }}>
          <rect x="-34" y="750" width="26" height="75" fill="#3c6e8f" />
          <rect x="-34" y="825" width="26" height="75" fill="#5689ab" />
          <text x="-21" y="795" textAnchor="middle" fill="#fff" fontSize="26" fontWeight="700">2</text>
          <text x="-21" y="870" textAnchor="middle" fill="#fff" fontSize="26" fontWeight="700">1</text>
        </g>
        <g className="tu-a-drop" style={{ animationDelay: '1700ms' }}>
          <Base pose={{ x: 640, y: 830, a: 0 }} s={76} color={SEAL} art={id(101)} />
          <circle cx="698" cy="772" r="26" fill={SEAL} /><text x="698" y="781" textAnchor="middle" fill="#fff" fontSize="26" fontWeight="700">1º</text>
        </g>
        <g className="tu-a-drop" style={{ animationDelay: '3000ms' }}>
          <Base pose={{ x: 700, y: 70, a: 180 }} s={76} color={BLUE} art={id(103)} />
          <circle cx="758" cy="128" r="26" fill={BLUE} /><text x="758" y="137" textAnchor="middle" fill="#fff" fontSize="26" fontWeight="700">2º</text>
        </g>
      </svg>
      <figcaption>{tt("A régua mostra a profundidade da área: dois trechos. Balagos (nível 8) é posicionado antes de Eshaedra (nível 9).")}</figcaption>
    </figure>
  );
}

/* ============ 7. fases ============ */

const PHASES = [
  { t: tt("Planejamento"), d: tt("Todos escolhem, em segredo, a manobra de cada criatura.") },
  { t: tt("Ativação"), d: tt("Do menor nível para o maior: cada criatura revela o disco, se move e faz uma ação.") },
  { t: tt("Combate"), d: tt("Do maior nível para o menor: cada criatura pode fazer um ataque.") },
  { t: tt("Final"), d: tt("Saem as criaturas derrotadas e as fichas que sobraram. Começa outra rodada.") },
];

function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`;
}

export function ScenePhases() {
  const { i, pick } = useCycle(4, 2800);
  const [rot, setRot] = useState({ i: 0, deg: 45 });
  useEffect(() => { setRot((r) => (r.i === i ? r : { i, deg: r.deg + ((i - r.i + 4) % 4) * 90 })); }, [i]);
  return (
    <div className="tu-phases">
      <div className="tu-ring">
        <svg viewBox="0 0 300 300" aria-hidden>
          {PHASES.map((p, k) => {
            const a0 = k * 90 + 5, a1 = k * 90 + 85;
            const mid = ((a0 + a1) / 2) * (Math.PI / 180);
            return (
              <g key={p.t} className={`tu-ring-seg${k === i ? ' is-on' : ''}`} onClick={() => pick(k)}>
                <path d={arc(150, 150, 118, a0, a1)} strokeWidth="44" fill="none" />
                <text x={150 + 118 * Math.sin(mid)} y={150 - 118 * Math.cos(mid) + 7} textAnchor="middle">{k + 1}</text>
              </g>
            );
          })}
          <g className="tu-ring-ptr" style={{ transform: `rotate(${rot.deg}deg)` }}>
            <path d="M150 64 L141 80 L159 80 Z" fill={SEAL} />
          </g>
        </svg>
        <div className="tu-ring-center" key={i}>
          <span>{tt("Fase {0}", i + 1)}</span>
          <strong>{PHASES[i].t}</strong>
        </div>
      </div>
      <ol className="tu-phase-list">
        {PHASES.map((p, k) => (
          <li key={p.t}>
            <button type="button" className={k === i ? 'is-on' : ''} onClick={() => pick(k)}>
              <b>{k + 1}. {p.t}</b>
              <span>{p.d}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ============ 8. planejamento ============ */

function balagos() { return catalog.creatureByUid.get(101)!; }
type Grid = Record<string, unknown>;
const flightGrid = () => balagos().movement?.flight as unknown as Grid;
const cellColor = (g: Grid, speed: number, col: number) => ((g[String(speed)] as (string | null)[] | undefined)?.[col] ?? null);

export function ScenePlanning() {
  const g = flightGrid();
  const [pickM, setPick] = useState<{ speed: number; col: number }>({ speed: 2, col: 2 });
  const [closed, setClosed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const color = cellColor(g, pickM.speed, pickM.col) ?? 'w';
  const speeds = [4, 3, 2, 1].filter((s) => Array.isArray(g[String(s)]));
  const choose = (speed: number, col: number) => { setPick({ speed, col }); setClosed(false); setRevealed(false); };
  return (
    <div className="tu-plan">
      <div className="tu-plan-grid" role="group" aria-label={tt("Cartão de manobras de Balagos, voando")}>
        <p className="tu-mini-title">{tt("Cartão de manobras de Balagos (voando)")}</p>
        <table>
          <tbody>
            {speeds.map((s) => (
              <tr key={s}>
                <th className="num">{s}</th>
                {[0, 1, 2, 3, 4, 5].map((c) => {
                  const cc = cellColor(g, s, c);
                  const on = pickM.speed === s && pickM.col === c;
                  return (
                    <td key={c}>
                      {cc ? (
                        <button type="button" className={`tu-cell mv-${cc}${on ? ' is-on' : ''}`} onClick={() => choose(s, c)} title={`${COL_NAME[c]} ${s}, ${DIFF_NAME[cc]}`} aria-pressed={on}>
                          <Arrow col={c} size={22} />
                        </button>
                      ) : <span className="tu-cell is-none" />}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="tu-small">{tt("Toque numa seta para girar o disco até ela.")}</p>
      </div>
      <div className="tu-plan-dials">
        <div className="tu-dial-wrap">
          <span className="tu-mini-title">Balagos</span>
          <div className={`tu-dial${closed && !revealed ? ' is-closed' : ''}`}>
            <div className="tu-dial-face">
              <div className="tu-dial-disc" style={{ transform: `rotate(${(pickM.col - 2) * 30 + (pickM.speed - 2) * 12}deg)` }} />
              <div className="tu-dial-window" style={{ color: DIFF_COLOR[color] }}>
                <Arrow col={pickM.col} size={44} color={color === 'w' ? '#fff' : DIFF_COLOR[color]} />
                <b className="num">{pickM.speed}</b>
              </div>
            </div>
            <div className="tu-dial-back"><span>?</span></div>
          </div>
          <span className="tu-dial-cap">{COL_NAME[pickM.col]} {pickM.speed}, {DIFF_NAME[color]}</span>
        </div>
        <div className="tu-dial-wrap">
          <span className="tu-mini-title">Eshaedra</span>
          <div className={`tu-dial${revealed ? '' : ' is-closed'}`}>
            <div className="tu-dial-face">
              <div className="tu-dial-disc" style={{ transform: 'rotate(40deg)' }} />
              <div className="tu-dial-window"><Arrow col={3} size={44} color="#fff" /><b className="num">3</b></div>
            </div>
            <div className="tu-dial-back"><span>?</span></div>
          </div>
          <span className="tu-dial-cap">{revealed ? `${COL_NAME[3]} 3, ${DIFF_NAME.w}` : tt("Disco fechado")}</span>
        </div>
      </div>
      <div className="tu-row">
        {!closed && <button type="button" className="btn btn-primary" onClick={() => setClosed(true)}>{tt("Fechar o disco")}</button>}
        {closed && !revealed && <button type="button" className="btn btn-primary" onClick={() => setRevealed(true)}>{tt("Revelar os discos")}</button>}
        {revealed && <button type="button" className="btn btn-secondary" onClick={() => { setClosed(false); setRevealed(false); }}>{tt("Planejar de novo")}</button>}
      </div>
    </div>
  );
}

/* ============ 9. mover ============ */

const START: Pose = { x: 0, y: 0, a: 0 };
const S_LARGE = 76;

export function SceneManeuver() {
  const g = flightGrid();
  const { defs, id } = useArt();
  const [col, setCol] = useState(2);
  const [speed, setSpeed] = useState(2);
  const { pose, setPose, run } = useMover(START);
  const [moving, setMoving] = useState(false);
  const [shown, setShown] = useState<{ col: number; speed: number } | null>(null);
  const diff = cellColor(g, speed, col);
  const plan = useMemo(() => maneuverRun(START, speed, col, S_LARGE), [speed, col]);
  const templ = shown ? maneuverRun(START, shown.speed, shown.col, S_LARGE).path : plan.path;
  const tColor = DIFF_COLOR[(shown ? cellColor(g, shown.speed, shown.col) : diff) ?? 'w'];
  const go = () => {
    if (!diff) return;
    setShown({ col, speed });
    setPose(START);
    setMoving(true);
    window.setTimeout(() => run(plan.poses, 1300 + speed * 250, () => setMoving(false)), 250);
  };
  const reset = () => { setPose(START); setShown(null); };
  const d = templ.length > 1 ? `M ${templ.map((p) => `${p.x} ${p.y}`).join(' L ')}` : '';
  return (
    <div className="tu-move">
      <svg viewBox="-230 -292 460 362" className="tu-svg tu-move-svg" role="img" aria-label={tt("Balagos faz a manobra escolhida")}>
        {defs}
        <rect x="-230" y="-292" width="460" height="362" rx="10" fill={PAPER} />
        {[-150, -75, 0, 75, 150].map((v) => <line key={v} x1={v} y1="-292" x2={v} y2="70" stroke="#ddd2bf" strokeWidth="1" />)}
        <Base pose={START} s={S_LARGE} color={MUTED} ghost />
        {d && <path d={d} fill="none" stroke={tColor === '#ffffff' ? '#cfc2ad' : tColor} strokeWidth="20" strokeLinecap="butt" opacity={shown ? 0.75 : 0.28} />}
        {d && tColor === '#ffffff' && <path d={d} fill="none" stroke="#fff" strokeWidth="15" opacity={shown ? 0.95 : 0.5} />}
        <Base pose={pose} s={S_LARGE} color={SEAL} art={id(101)} />
      </svg>
      <div className="tu-move-ctl">
        <div className="tu-ctl-row" role="group" aria-label={tt("Direção")}>
          {[0, 1, 2, 3, 4, 5].map((c) => {
            const any = [1, 2, 3, 4].some((s) => cellColor(g, s, c));
            return (
              <button key={c} type="button" className={`tu-ctl${c === col ? ' is-on' : ''}`} disabled={!any || moving} onClick={() => { setCol(c); reset(); }} aria-pressed={c === col}>
                <Arrow col={c} size={22} /><span>{COL_SHORT[c]}</span>
              </button>
            );
          })}
        </div>
        <div className="tu-ctl-row" role="group" aria-label={tt("Velocidade")}>
          <span className="tu-ctl-label">{tt("Velocidade")}</span>
          {[1, 2, 3, 4].map((s) => {
            const c = cellColor(g, s, col);
            return (
              <button key={s} type="button" className={`tu-ctl tu-ctl-num${s === speed ? ' is-on' : ''}${c ? ` mv-${c}` : ''}`} disabled={!c || moving} onClick={() => { setSpeed(s); reset(); }} aria-pressed={s === speed}>
                <b className="num">{s}</b>
              </button>
            );
          })}
        </div>
        <div className="tu-row">
          <button type="button" className="btn btn-primary" onClick={go} disabled={!diff || moving}>{tt("Mover Balagos")}</button>
          <span className="tu-move-now">{diff ? `${COL_NAME[col]} ${speed}, ${DIFF_NAME[diff]}` : tt("Balagos não tem essa manobra no disco de voo.")}</span>
        </div>
      </div>
    </div>
  );
}

/* ============ 10. exaustão ============ */

export function SceneExhaust() {
  const { defs, id } = useArt();
  const [ex, setEx] = useState(0);
  const [msg, setMsg] = useState<string>(tt("Escolha uma manobra para Balagos."));
  const [hop, setHop] = useState(0);
  const act = (c: 'g' | 'w' | 'r') => {
    setHop((v) => v + 1);
    if (c === 'r' && ex > 0) { setMsg(tt("Balagos está exausto e não pode fazer manobra vermelha. O oponente escolhe para ele outra manobra do disco que não seja vermelha.")); return; }
    if (c === 'r') { setEx(1); setMsg(tt("Manobra vermelha: Balagos recebe 1 ficha de exaustão. Nesta rodada já não faz ação.")); }
    if (c === 'w') setMsg(ex ? tt("Manobra branca: nada muda. Ele continua exausto.") : tt("Manobra branca: nada muda."));
    if (c === 'g') { setMsg(ex ? tt("Manobra verde: a ficha de exaustão sai. Balagos volta a fazer ações e manobras vermelhas.") : tt("Manobra verde: Balagos não tinha exaustão, então nada muda.")); setEx(0); }
  };
  return (
    <div className="tu-ex">
      <svg viewBox="0 0 300 200" className="tu-svg" aria-hidden>
        {defs}
        <rect width="300" height="200" rx="10" fill={PAPER} />
        <g key={hop} className="tu-a-hop"><Base pose={{ x: 150, y: 110, a: 0 }} s={70} color={SEAL} art={id(101)} /></g>
        {ex > 0 && (
          <g className="tu-a-drop">
            <circle cx="215" cy="70" r="24" fill="#3a2f28" stroke="#d9a63a" strokeWidth="3" />
            <text x="215" y="78" textAnchor="middle" fill="#f3c24f" fontSize="22" fontWeight="800">Z</text>
          </g>
        )}
      </svg>
      <div className="tu-ex-status">
        <p><b>{tt("Fichas de exaustão:")}</b> <span className="num">{ex}</span></p>
        <p className="tu-ex-icons">
          <span className={ex ? 'is-off' : ''}><img src="/icons/dodge.png" alt="" width={24} height={24} /><img src="/icons/target.png" alt="" width={24} height={24} /><img src="/icons/charge.png" alt="" width={24} height={24} /> {tt("ações")}</span>
          <span className={ex ? 'is-off' : ''}><span className="tu-mvsq mv-r"><Arrow col={2} size={16} color="#fff" /></span> {tt("manobras vermelhas")}</span>
        </p>
      </div>
      <p className="tu-callout" key={msg}>{msg}</p>
      <div className="tu-row">
        <button type="button" className="tu-mvbtn mv-g" onClick={() => act('g')}><Arrow col={2} size={20} color="#fff" /> {tt("Verde")}</button>
        <button type="button" className="tu-mvbtn mv-w" onClick={() => act('w')}><Arrow col={2} size={20} /> {tt("Branca")}</button>
        <button type="button" className="tu-mvbtn mv-r" onClick={() => act('r')}><Arrow col={2} size={20} color="#fff" /> {tt("Vermelha")}</button>
      </div>
    </div>
  );
}

/* ============ 11. ordem pelo nível ============ */

const TRIO = [
  { uid: 101, name: 'Balagos', lvl: 8, color: SEAL, pose: { x: 90, y: 230, a: 20 } },
  { uid: 103, name: 'Eshaedra', lvl: 9, color: BLUE, pose: { x: 300, y: 70, a: 200 } },
  { uid: 105, name: 'Galadaeros', lvl: 10, color: COPPER, pose: { x: 330, y: 240, a: 300 } },
];

export function SceneOrder() {
  const { defs, id } = useArt();
  const { i, pick } = useCycle(6, 1700);
  const combat = i >= 3;
  const who = combat ? TRIO[5 - i] : TRIO[i];
  return (
    <div className="tu-order">
      <svg viewBox="0 0 420 300" className="tu-svg" aria-hidden>
        {defs}
        <rect width="420" height="300" rx="10" fill={PAPER} />
        {TRIO.map((c) => {
          const on = c === who;
          return (
            <g key={c.uid}>
              {on && <circle cx={c.pose.x} cy={c.pose.y} r="52" fill="none" stroke={c.color} strokeWidth="4" className="tu-a-pulse" />}
              <g key={`${i}-${c.uid}`} className={on ? (combat ? 'tu-a-strike' : 'tu-a-hop') : ''}>
                <Base pose={c.pose} s={60} color={c.color} art={id(c.uid)} dim={!on} />
              </g>
              <circle cx={c.pose.x + 34} cy={c.pose.y - 34} r="15" fill={c.color} />
              <text x={c.pose.x + 34} y={c.pose.y - 29} textAnchor="middle" fill="#fff" fontSize="15" fontWeight="700">{c.lvl}</text>
            </g>
          );
        })}
      </svg>
      <div className="tu-order-rows">
        <div className={!combat ? 'is-on' : ''}>
          <p>{tt("Ativação: menor nível primeiro")}</p>
          <ol>{TRIO.map((c, k) => <li key={c.uid}><button type="button" className={!combat && i === k ? 'is-on' : ''} onClick={() => pick(k)} style={{ '--c': c.color } as CSSProperties}><b>{c.lvl}</b> {c.name}</button></li>)}</ol>
        </div>
        <div className={combat ? 'is-on' : ''}>
          <p>{tt("Combate: maior nível primeiro")}</p>
          <ol>{[...TRIO].reverse().map((c, k) => <li key={c.uid}><button type="button" className={combat && i === 3 + k ? 'is-on' : ''} onClick={() => pick(3 + k)} style={{ '--c': c.color } as CSSProperties}><b>{c.lvl}</b> {c.name}</button></li>)}</ol>
        </div>
      </div>
    </div>
  );
}

/* ============ 12. ações ============ */

const ACTIONS = [
  { k: 'dodge', icon: 'dodge', t: tt("Esquiva"), mine: true, d: tt("Balagos pega uma ficha de Esquiva. Quando for atacado, gasta a ficha para somar uma esquiva aos dados de defesa.") },
  { k: 'target', icon: 'target', t: tt("Adquirir alvo"), mine: true, d: tt("Balagos aponta um inimigo e só então mede. Se estiver a Alcance 1 a 4, ganha uma ficha de Alvo. No ataque, gasta a ficha para rolar de novo quantos dados quiser.") },
  { k: 'charge', icon: 'charge', t: tt("Investida"), mine: true, d: tt("Balagos pega uma ficha de Investida. No combate, gasta a ficha para avançar com a reta 1 antes de atacar e rola 1 dado a mais contra quem estiver à frente. Nessa rodada, só ataca corpo a corpo.") },
  { k: 'focus', icon: 'concentrate', t: tt("Concentração"), mine: false, d: tt("De outras criaturas. A ficha transforma os olhos dos dados em acertos, ao atacar, ou em esquivas, ao defender.") },
  { k: 'feint', icon: 'feint', t: tt("Finta"), mine: false, d: tt("De outras criaturas. A base desliza de lado o comprimento da reta 1, sem girar, e a criatura recebe uma ficha de exaustão.") },
];

export function SceneActions() {
  const { defs, id } = useArt();
  const { i, pick } = useCycle(ACTIONS.length, 3600);
  const a = ACTIONS[i];
  const me: Pose = a.k === 'feint' ? { x: 200, y: 215, a: 0 } : a.k === 'charge' ? { x: 130, y: 215, a: 0 } : { x: 130, y: 215, a: 0 };
  return (
    <div className="tu-actions">
      <svg viewBox="0 0 320 300" className="tu-svg" aria-hidden key={i}>
        {defs}
        <rect width="320" height="300" rx="10" fill={PAPER} />
        <Base pose={{ x: 160, y: 55, a: 180 }} s={60} color={BLUE} art={id(103)} />
        {a.k === 'target' && (
          <g className="tu-a-ruler">
            <rect x="124" y="145" width="12" height="40" fill="#3c6e8f" /><rect x="124" y="105" width="12" height="40" fill="#5689ab" /><rect x="124" y="86" width="12" height="19" fill="#77a5c4" />
          </g>
        )}
        {a.k === 'charge' && <path d="M130 170 V120 M118 132 L130 116 L142 132" stroke={SEAL} strokeWidth="6" fill="none" strokeLinecap="round" className="tu-a-fade" style={{ animationDelay: '300ms' }} />}
        {a.k === 'feint' && <g className="tu-a-fade"><Base pose={{ x: 130, y: 215, a: 0 }} s={60} color={MUTED} ghost /></g>}
        <g className={a.k === 'feint' ? 'tu-a-feint' : ''}><Base pose={me} s={60} color={SEAL} art={id(101)} /></g>
        <g className="tu-a-drop" style={{ animationDelay: a.k === 'target' ? '700ms' : '200ms' }}>
          <circle cx={me.x + 62} cy={me.y + 6} r="22" fill="#fff" stroke={a.k === 'feint' ? '#d9a63a' : GREEN} strokeWidth="3" />
          <image href={`/icons/${a.icon}.png`} x={me.x + 48} y={me.y - 8} width="28" height="28" />
        </g>
        {a.k === 'feint' && (
          <g className="tu-a-drop" style={{ animationDelay: '700ms' }}>
            <circle cx={me.x + 62} cy={me.y + 56} r="17" fill="#3a2f28" stroke="#d9a63a" strokeWidth="3" />
            <text x={me.x + 62} y={me.y + 63} textAnchor="middle" fill="#f3c24f" fontSize="18" fontWeight="800">Z</text>
          </g>
        )}
      </svg>
      <div className="tu-act-list" role="group" aria-label={tt("Ações")}>
        {ACTIONS.map((x, k) => (
          <button key={x.k} type="button" className={`tu-act${k === i ? ' is-on' : ''}`} onClick={() => pick(k)} aria-pressed={k === i}>
            <img src={`/icons/${x.icon}.png`} alt="" width={28} height={28} />
            <span>{x.t}</span>
            {x.mine && <small>{tt("na carta de Balagos")}</small>}
          </button>
        ))}
      </div>
      <p className="tu-callout" key={a.k}><strong>{a.t}.</strong> {a.d}</p>
    </div>
  );
}

/* ============ 13. altitude ============ */

const ALT = [
  { k: 'air', t: tt("Voando"), y: 22, bite: false, hit: false, d: tt("No ar, a mordida de Balagos só alcança quem também voa. O gigante no chão também não consegue atingi-lo corpo a corpo.") },
  { k: 'swoop', t: tt("Rasante"), y: 78, bite: true, hit: true, d: tt("Em rasante, Balagos morde o gigante. O preço é ficar ao alcance: o gigante também pode atacá-lo corpo a corpo.") },
  { k: 'ground', t: tt("No solo"), y: 118, bite: true, hit: true, d: tt("Pousado, Balagos usa o disco de Solo e luta corpo a corpo com quem está no chão. Para voar de novo, levanta voo depois de mover.") },
];

export function SceneAltitude() {
  const { defs, id } = useArt();
  const { i, pick } = useCycle(ALT.length, 3200);
  const a = ALT[i];
  const cy = useTween(a.y + 36, 800);
  return (
    <div className="tu-alt">
      <svg viewBox="0 0 400 240" className="tu-svg" aria-hidden>
        {defs}
        <rect width="400" height="240" rx="10" fill="#e7eef3" />
        <rect y="198" width="400" height="42" fill="#d8ccb6" />
        <line x1="130" y1={cy + 34} x2="130" y2="190" stroke="#9cc2dc" strokeWidth="6" className="tu-alt-pin" />
        <circle cx="130" cy={cy} r="34" fill={`url(#${id(101)})`} stroke={SEAL} strokeWidth="4" className="tu-alt-dragon" />
        <rect x="96" y="188" width="68" height="10" rx="3" fill="#fbf8f3" stroke={SEAL} strokeWidth="3" />
        <circle cx="292" cy="146" r="40" fill={`url(#${id('giant')})`} stroke={BLUE} strokeWidth="4" />
        <rect x="252" y="188" width="80" height="10" rx="3" fill="#fbf8f3" stroke={BLUE} strokeWidth="3" />
        <line x1="166" y1={cy} x2="250" y2="146" stroke={a.bite ? GREEN : RED} strokeWidth="4" strokeDasharray="8 7" className="tu-alt-line" />
        <g transform={`translate(${(166 + 250) / 2} ${(cy + 146) / 2})`}>
          <circle r="16" fill={a.bite ? GREEN : RED} />
          <text y="6" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="800">{a.bite ? '✓' : '✕'}</text>
        </g>
        {i === 1 && <g className="tu-a-drop"><circle cx="186" cy={cy - 30} r="14" fill="#fff" stroke={COPPER} strokeWidth="3" /><text x="186" y={cy - 25} textAnchor="middle" fontSize="13" fontWeight="800" fill={COPPER}>R</text></g>}
        {i === 2 && <g className="tu-a-drop"><circle cx="186" cy={cy - 30} r="14" fill="#fff" stroke={MUTED} strokeWidth="3" /><text x="186" y={cy - 25} textAnchor="middle" fontSize="13" fontWeight="800" fill={MUTED}>S</text></g>}
      </svg>
      <div className="tu-seg" role="group" aria-label={tt("Altitude")}>
        {ALT.map((x, k) => <button key={x.k} type="button" className={k === i ? 'is-on' : ''} onClick={() => pick(k)} aria-pressed={k === i}>{x.t}</button>)}
      </div>
      <dl className="tu-alt-facts">
        <div><dt>{tt("Balagos morde o gigante?")}</dt><dd className={a.bite ? 'is-yes' : 'is-no'}>{a.bite ? tt("Sim") : tt("Não")}</dd></div>
        <div><dt>{tt("O gigante ataca Balagos corpo a corpo?")}</dt><dd className={a.hit ? 'is-yes' : 'is-no'}>{a.hit ? tt("Sim") : tt("Não")}</dd></div>
        <div><dt>{tt("Ataques à distância")}</dt><dd className="is-yes">{tt("Sempre alcançam")}</dd></div>
      </dl>
      <p className="tu-callout" key={a.k}>{a.d}</p>
    </div>
  );
}

/* ============ 14. alcance e arcos ============ */

const TARGETS = [
  { k: 'front', t: tt("À frente, perto"), pos: { x: 0, y: -186 }, dir: { x: 0, y: -1 }, from: { x: 0, y: -38 }, len: 110, ok: true, d: tt("Alcance 2 e dentro do arco frontal. A Mordida de Balagos chega até Alcance 2: o ataque vale.") },
  { k: 'side', t: tt("Ao lado"), pos: { x: 120, y: 0 }, dir: { x: 1, y: 0 }, from: { x: 38, y: 0 }, len: 44, ok: false, d: tt("Bem perto, mas fora dos dois arcos. Balagos não pode atacá-lo; precisa manobrar até deixá-lo na frente ou atrás.") },
  { k: 'far', t: tt("À frente, longe"), pos: { x: 0, y: -336 }, dir: { x: 0, y: -1 }, from: { x: 0, y: -38 }, len: 260, ok: false, d: tt("No arco, mas a Alcance 4. A Mordida só chega a 2. Um sopro de alcance 4 chegaria, e a Alcance 4 o defensor rola 1 dado de defesa a mais.") },
  { k: 'rear', t: tt("Atrás"), pos: { x: 0, y: 120 }, dir: { x: 0, y: 1 }, from: { x: 0, y: 38 }, len: 44, ok: true, d: tt("No arco traseiro, a Alcance 1. Quem ataca é a Cauda, que também vai até Alcance 2.") },
];

export function SceneRange() {
  const { defs, id } = useArt();
  const clip = `${id('clip')}`;
  const { i, pick } = useCycle(TARGETS.length, 3600);
  const t = TARGETS[i];
  const segs = [0, 1, 2, 3].filter((n) => n * 75 < t.len + 2);
  return (
    <div className="tu-range">
      <svg viewBox="-270 -400 540 560" className="tu-svg" role="img" aria-label={t.d}>
        {defs}
        <clipPath id={clip}><rect x="-270" y="-400" width="540" height="560" rx="12" /></clipPath>
        <g clipPath={`url(#${clip})`}>
        <rect x="-270" y="-400" width="540" height="560" rx="12" fill={PAPER} />
        <path d="M0 0 L-380 -380 L380 -380 Z" fill={SEAL} opacity="0.12" />
        <path d="M0 0 L-380 -380 M0 0 L380 -380" stroke={SEAL} strokeWidth="2" opacity="0.5" />
        <path d="M0 0 L-200 200 L200 200 Z" fill={BLUE} opacity="0.1" />
        </g>
        <text x="-250" y="-370" className="tu-svg-label" fill={SEAL}>{tt("Arco frontal")}</text>
        <text x="-250" y="145" className="tu-svg-label" fill={BLUE}>{tt("Arco traseiro")}</text>
        <g key={i}>
          {segs.map((n) => {
            const a = Math.min(75, t.len - n * 75);
            const x0 = t.from.x + t.dir.x * n * 75, y0 = t.from.y + t.dir.y * n * 75;
            const w = t.dir.x ? a : 22, h = t.dir.y ? a : 22;
            const rx = t.dir.x > 0 ? x0 : t.dir.x < 0 ? x0 - a : x0 - 11;
            const ry = t.dir.y > 0 ? y0 : t.dir.y < 0 ? y0 - a : y0 - 11;
            return (
              <g key={n} className="tu-a-fade" style={{ animationDelay: `${300 + n * 350}ms` }}>
                <rect x={rx} y={ry} width={w} height={h} fill={['#3c6e8f', '#5689ab', '#77a5c4', '#9cc2dc'][n]} />
                <text x={rx + w / 2} y={ry + h / 2 + 7} textAnchor="middle" fill="#fff" fontSize="20" fontWeight="700">{a > 30 ? n + 1 : ''}</text>
              </g>
            );
          })}
        </g>
        <Base pose={{ x: 0, y: 0, a: 0 }} s={76} color={SEAL} art={id(101)} />
        <g className="tu-range-target" style={{ transform: `translate(${t.pos.x}px, ${t.pos.y}px)` }}>
          <Base pose={{ x: 0, y: 0, a: 180 }} s={76} color={BLUE} art={id(103)} />
          <g transform="translate(52 -52)">
            <g key={i} className="tu-a-drop" style={{ animationDelay: `${300 + segs.length * 350}ms` }}>
              <circle r="22" fill={t.ok ? GREEN : RED} stroke="#fff" strokeWidth="3" />
              <text y="8" textAnchor="middle" fill="#fff" fontSize="24" fontWeight="800">{t.ok ? '✓' : '✕'}</text>
            </g>
          </g>
        </g>
      </svg>
      <div className="tu-seg tu-seg-wrap" role="group" aria-label={tt("Onde está o alvo")}>
        {TARGETS.map((x, k) => <button key={x.k} type="button" className={k === i ? 'is-on' : ''} onClick={() => pick(k)} aria-pressed={k === i}>{x.t}</button>)}
      </div>
      <p className="tu-callout" key={t.k}>{t.d}</p>
    </div>
  );
}

/* ============ 15. combate ============ */

const COMBAT_STEPS = [
  tt("Eshaedra vai atacar Balagos com a Mordida. Ele está no arco frontal dela, a Alcance 2. Ela tem uma ficha de Alvo; ele tem uma de Esquiva."),
  tt("Eshaedra rola 4 dados de ataque, o seu valor vermelho. Saem dois acertos e dois brancos."),
  tt("Ela gasta a ficha de Alvo e rola de novo os dois brancos. Agora saem um acerto e um crítico."),
  tt("Balagos rola 1 dado de defesa, o seu valor verde, e tira uma esquiva. Depois gasta a ficha de Esquiva para somar mais uma."),
  tt("Cada esquiva cancela um acerto. As duas esquivas cancelam dois acertos. Sobram um acerto e um crítico."),
  tt("A Armadura 2 de Balagos ignora o acerto normal que sobrou. O crítico atravessa a armadura."),
  tt("Balagos recebe 1 carta de dano virada para cima, por causa do crítico, e aplica o efeito dela."),
];

export function SceneCombat() {
  const [s, setS] = useState(0);
  const [roll, setRoll] = useState(0);
  const next = () => { setS((v) => Math.min(COMBAT_STEPS.length - 1, v + 1)); setRoll((v) => v + 1); };
  const atk: Face[] = s >= 2 ? ['hit', 'hit', 'hit', 'crit'] : ['hit', 'hit', 'blank', 'blank'];
  const def: Face[] = s >= 3 ? ['dodge', 'dodge'] : [];
  const crit = DAMAGE_CARDS.find((c) => c.id === 'crippled')!;
  return (
    <div className="tu-combat">
      <div className="tu-duel">
        <div className="tu-fighter">
          <Ava uid={103} size={56} ring={BLUE} />
          <div><strong>Eshaedra</strong><span>{tt("Ataque 4")}</span></div>
          <Chip icon="target" label={tt("Alvo")} className={s >= 2 ? 'is-spent' : ''} />
        </div>
        <span className="tu-duel-vs">→</span>
        <div className="tu-fighter">
          <Ava uid={101} size={56} ring={SEAL} />
          <div><strong>Balagos</strong><span>{tt("Agilidade 1 · Armadura 2")}</span></div>
          <Chip icon="dodge" label={tt("Esquiva")} className={s >= 3 ? 'is-spent' : ''} />
        </div>
      </div>
      <div className="tu-dice-zone">
        <div className="tu-dice-row">
          <span className="tu-dice-label">{tt("Ataque")}</span>
          {s >= 1 ? atk.map((f, k) => (
            <Die key={`${k}-${s >= 2 && k >= 2 ? 'r' : 'o'}`} kind="atk" face={f}
              rolling={(s === 1 && roll > 0) || (s === 2 && k >= 2)} delay={k * 90}
              fresh={s === 2 && k >= 2}
              cancel={s >= 4 && k < 2}
              absorbed={s >= 5 && k === 2} />
          )) : <span className="tu-dice-wait">{tt("ainda não rolou")}</span>}
        </div>
        <div className="tu-dice-row">
          <span className="tu-dice-label">{tt("Defesa")}</span>
          {s >= 3 ? def.map((f, k) => <Die key={k} kind="def" face={f} rolling={s === 3} delay={k * 400} />) : <span className="tu-dice-wait">{tt("ainda não rolou")}</span>}
          {s >= 3 && <span className="tu-dice-note">{tt("1 rolado + 1 da ficha")}</span>}
        </div>
        {s >= 5 && (
          <div className="tu-armor tu-pop">
            <span className="tu-shield">2</span>
            <span>{tt("A armadura segura o acerto. O crítico passa.")}</span>
          </div>
        )}
        {s >= 6 && <div className="tu-dmg-out tu-flip"><DamageCardView card={crit} /></div>}
      </div>
      <ol className="tu-combat-steps">
        {COMBAT_STEPS.map((t, k) => <li key={k} className={k === s ? 'is-on' : k < s ? 'is-done' : ''}>{k + 1}</li>)}
      </ol>
      <p className="tu-callout" key={s} aria-live="polite">{COMBAT_STEPS[s]}</p>
      <div className="tu-row">
        {s < COMBAT_STEPS.length - 1
          ? <button type="button" className="btn btn-primary" onClick={next}>{[tt("Rolar o ataque"), tt("Gastar a ficha de Alvo"), tt("Rolar a defesa"), tt("Comparar"), tt("Aplicar a armadura"), tt("Dar o dano")][s]}</button>
          : <button type="button" className="btn btn-primary" onClick={() => { setS(0); setRoll(0); }}>{tt("Ver de novo")}</button>}
        {s > 0 && s < COMBAT_STEPS.length - 1 && <button type="button" className="btn btn-secondary" onClick={() => { setS(0); setRoll(0); }}>{tt("Recomeçar")}</button>}
      </div>
    </div>
  );
}

/* ============ 16. dano ============ */

export function SceneDamage() {
  const [cards, setCards] = useState<('n' | 'c')[]>([]);
  const [gone, setGone] = useState(false);
  const life = 6;
  const dead = cards.length >= life;
  const add = (k: 'n' | 'c') => { if (!dead) setCards((c) => [...c, k]); };
  const reset = () => { setCards([]); setGone(false); };
  const crits = ['crippled', 'dazed', 'staggered', 'shattered', 'fatigued', 'subdued'];
  return (
    <div className="tu-dmg">
      <div className={`tu-dmg-who${gone ? ' is-gone' : ''}`}>
        <Ava uid={101} size={72} ring={SEAL} />
        <div>
          <strong>Balagos</strong>
          <div className="tu-life" aria-label={tt("{0} de {1} cartas de dano", cards.length, life)}>
            {Array.from({ length: life }, (_, k) => <span key={k} className={k < cards.length ? 'is-hit' : ''} />)}
          </div>
          <span className="tu-small">{tt("Vida 6: {0} cartas de dano", cards.length)}</span>
        </div>
      </div>
      <div className={`tu-dmg-pile${gone ? ' is-gone' : ''}`}>
        {cards.map((c, k) => (
          <span key={k} className={`tu-dmg-card tu-a-deal ${c === 'c' ? 'is-up' : ''}`} style={{ left: `${k * 13}%` }}>
            {c === 'c' ? <span className="tu-dmg-name">{DAMAGE_CARDS.find((x) => x.id === crits[k % crits.length])!.pt}</span> : <span className="tu-dmg-back">✦</span>}
          </span>
        ))}
        {cards.length === 0 && <span className="tu-dice-wait">{tt("Nenhuma carta de dano ainda")}</span>}
      </div>
      <p className="tu-callout" key={`${cards.length}-${gone}`}>
        {gone
          ? tt("Fase final: Balagos sai da mesa. As cartas de dano dele vão para o descarte.")
          : dead
            ? tt("Seis cartas: a Vida acabou. Balagos ainda ataca nesta rodada, se a vez dele não passou, e sai da mesa na fase final.")
            : cards.length && cards[cards.length - 1] === 'c'
              ? tt("Crítico: a carta vem virada para cima, e o efeito escrito nela passa a valer.")
              : cards.length
                ? tt("Acerto: a carta vem virada para baixo e só conta como dano.")
                : tt("Aplique acertos e críticos e veja a Vida de Balagos acabar.")}
      </p>
      <div className="tu-row">
        <button type="button" className="btn btn-secondary" onClick={() => add('n')} disabled={dead}><img src="/icons/hit.png" alt="" width={20} height={20} /> {tt("Sofrer um acerto")}</button>
        <button type="button" className="btn btn-secondary" onClick={() => add('c')} disabled={dead}><img src="/icons/critical.png" alt="" width={20} height={20} /> {tt("Sofrer um crítico")}</button>
        {dead && !gone && <button type="button" className="btn btn-primary" onClick={() => setGone(true)}>{tt("Fase final")}</button>}
        {(cards.length > 0) && <button type="button" className="tu-link" onClick={reset}>{tt("Recomeçar")}</button>}
      </div>
    </div>
  );
}

/* ============ 17. fase final ============ */

const END = [
  tt("Resolva os efeitos que acontecem durante a fase final."),
  tt("Tire da mesa as criaturas derrotadas."),
  tt("Devolva as fichas de ação que sobraram e as de Pivô. As de altitude ficam."),
  tt("Tire 1 ficha de duração de cada melhoria e de cada carta de dano."),
  tt("Passe a iniciativa para o próximo jogador."),
];

export function SceneEnd() {
  const [s, replay] = useTimeline(END.length + 2, 1100, 3500);
  return (
    <div className="tu-end">
      <ol className="tu-check">
        {END.map((t, k) => (
          <li key={k} className={k < s ? 'is-done' : k === s ? 'is-on' : ''}>
            <span className="tu-check-box">{k < s ? '✓' : k + 1}</span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
      {s > END.length && (
        <div className="tu-win tu-pop">
          <strong>{tt("Só um jogador com criaturas na mesa?")}</strong>
          <span>{tt("Ele vence. Se não, começa outra rodada pelo Planejamento.")}</span>
        </div>
      )}
      <button type="button" className="tu-link" onClick={replay}>{tt("Ver de novo")}</button>
    </div>
  );
}

/* ============ 18. resumo ============ */

export function SceneSummary() {
  const rows = [
    [tt("1. Planejamento"), tt("Disco de cada criatura, em segredo. Sem medir.")],
    [tt("2. Ativação"), tt("Do menor nível ao maior: revela, move, exaustão, altitude, uma ação.")],
    [tt("3. Combate"), tt("Do maior nível ao menor: alvo, dados, esquivas, armadura, dano.")],
    [tt("4. Final"), tt("Derrotados saem, fichas de ação somem, duração cai 1, iniciativa passa.")],
  ];
  return (
    <div className="tu-summary">
      {rows.map(([t, d], k) => (
        <div key={t} className="tu-pop" style={{ animationDelay: `${k * 120}ms` }}>
          <h3>{t}</h3>
          <p>{d}</p>
        </div>
      ))}
    </div>
  );
}
