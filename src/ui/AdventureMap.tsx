import type { MapSpec } from '../data/adventures';
import { tt } from '../i18n/t';

type Terrain = NonNullable<MapSpec['terrain']>[number];

/* Peças desenhadas com a cor e o formato vindos dos dados (usadas nos mapas de Organized Play). */
const GENERIC: Terrain['kind'][] = ['disc', 'block', 'diamond', 'hex', 'track'];
const TOKEN = '#b9a57b';

function Facing({ t }: { t: Terrain }) {
  if (!t.facing) return null;
  const cx = t.x + t.w / 2, cy = t.y + t.h / 2, a = 1.4;
  const p = {
    N: [cx, t.y + 0.8, cx - a, t.y + 0.8 + a, cx + a, t.y + 0.8 + a],
    S: [cx, t.y + t.h - 0.8, cx - a, t.y + t.h - 0.8 - a, cx + a, t.y + t.h - 0.8 - a],
    W: [t.x + 0.8, cy, t.x + 0.8 + a, cy - a, t.x + 0.8 + a, cy + a],
    E: [t.x + t.w - 0.8, cy, t.x + t.w - 0.8 - a, cy - a, t.x + t.w - 0.8 - a, cy + a],
  }[t.facing];
  return <polygon points={p.join(' ')} fill={t.stroke ?? '#1d1815'} />;
}

function Piece({ t }: { t: Terrain }) {
  const fill = t.fill ?? TOKEN, stroke = t.stroke ?? '#5d554c';
  const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
  const dash = t.dashed ? '1 0.7' : undefined;
  const txt = t.text ? (
    <text x={cx} y={cy + Math.min(t.w, t.h) * 0.2} textAnchor="middle" fontSize={Math.min(3, Math.min(t.w, t.h) * 0.55)} fontWeight="700" fill={t.textColor ?? '#1d1815'}>{t.text}</text>
  ) : null;
  if (t.kind === 'disc') return <g><circle cx={cx} cy={cy} r={t.w / 2} fill={fill} stroke={stroke} strokeWidth="0.4" strokeDasharray={dash} />{txt}</g>;
  if (t.kind === 'diamond') return <g><path d={`M${cx} ${t.y} L${t.x + t.w} ${cy} L${cx} ${t.y + t.h} L${t.x} ${cy} Z`} fill={fill} stroke={stroke} strokeWidth="0.4" />{txt}</g>;
  if (t.kind === 'hex') {
    const r = t.w / 2;
    const pts = [0, 1, 2, 3, 4, 5].map((k) => `${cx + r * Math.cos((Math.PI / 3) * k + Math.PI / 6)},${cy + r * Math.sin((Math.PI / 3) * k + Math.PI / 6)}`).join(' ');
    return <g><polygon points={pts} fill={fill} stroke={stroke} strokeWidth="0.4" />{txt}</g>;
  }
  if (t.kind === 'track') {
    const n = t.cells ?? 10;
    return (
      <g>
        <rect x={t.x} y={t.y} width={t.w} height={t.h} rx="0.5" fill={fill} stroke={stroke} strokeWidth="0.4" />
        {Array.from({ length: n - 1 }, (_, k) => <line key={k} x1={t.x} x2={t.x + t.w} y1={t.y + (t.h / n) * (k + 1)} y2={t.y + (t.h / n) * (k + 1)} stroke={stroke} strokeWidth="0.15" />)}
      </g>
    );
  }
  return <g><rect x={t.x} y={t.y} width={t.w} height={t.h} rx="0.5" fill={fill} stroke={stroke} strokeWidth="0.4" strokeDasharray={dash} />{txt}<Facing t={t} /></g>;
}

/* Mapa da área de jogo, desenhado a partir dos dados da aventura (90 x 90 cm). */
export function AdventureMap({ map, sides, className }: { map: MapSpec; sides: { id: string; color: string }[]; className?: string }) {
  const color = (id: string) => sides.find((s) => s.id === id)?.color ?? '#555';
  const wall = map.walls?.[0];
  const except = wall?.except ? map.areas.find((a) => a.side === wall.except) : undefined;
  // Peças fora da mesa (pilhas de fichas, trilha de dano) aumentam a moldura do desenho.
  const xs = (map.terrain ?? []).flatMap((t) => [t.x - 2, t.x + t.w + 2]);
  const ys = (map.terrain ?? []).flatMap((t) => [t.y - 2, t.y + t.h + 2]);
  const x0 = Math.min(-8, ...xs), x1 = Math.max(98, ...xs), y0 = Math.min(-8, ...ys), y1 = Math.max(98, ...ys);
  const generic = (map.terrain ?? []).filter((t) => GENERIC.includes(t.kind));
  const legends = [...new Map(generic.filter((t) => t.legend).map((t) => [t.legend!, t])).values()];
  return (
    <figure className={className ? `adv-map ${className}` : 'adv-map'}>
      <svg viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`} role="img" aria-label={tt("Mapa da área de jogo")}>
        <defs>
          <radialGradient id="portal"><stop offset="0" stopColor="#ffb347" /><stop offset="0.55" stopColor="#c0282d" /><stop offset="1" stopColor="#3a0d0d" /></radialGradient>
          <linearGradient id="river" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#7fb6d8" /><stop offset="0.5" stopColor="#3a7cb0" /><stop offset="1" stopColor="#7fb6d8" /></linearGradient>
          <linearGradient id="lava" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff9a2e" /><stop offset="0.5" stopColor="#e2461d" /><stop offset="1" stopColor="#ff9a2e" /></linearGradient>
        </defs>
        <rect x="0" y="0" width="90" height="90" fill="#efe7da" />
        {wall?.edge === 'all' && (
          <path
            d={except ? `M ${except.x} 90 L 0 90 L 0 0 L 90 0 L 90 ${except.y}` : 'M0 0 H90 V90 H0 Z'}
            fill="none" stroke={wall.color} strokeWidth="1.6"
          />
        )}
        {wall?.edge === 'W' && <line x1="0" y1="0" x2="0" y2="90" stroke={wall.color} strokeWidth="2.2" />}
        {wall?.edge === 'N' && <line x1="0" y1="0" x2="90" y2="0" stroke={wall.color} strokeWidth="2.2" />}
        {wall?.edge === 'S' && <line x1="0" y1="90" x2="90" y2="90" stroke={wall.color} strokeWidth="2.2" />}
        {map.areas.map((a) => (
          <g key={a.side}>
            <rect x={a.x} y={a.y} width={a.w} height={a.h} fill={color(a.side)} opacity="0.9" />
          </g>
        ))}
        {map.terrain?.map((t, i) => GENERIC.includes(t.kind) ? <Piece key={`t${i}`} t={t} /> : t.kind === 'portal' ? (
          <g key={`t${i}`}><circle cx={t.x + t.w / 2} cy={t.y + t.h / 2} r={t.w / 2} fill="url(#portal)" stroke="#5a0f0f" strokeWidth="0.6" /><text x={t.x + t.w / 2} y={t.y + t.h / 2 + 1} textAnchor="middle" fontSize="2.6" fontWeight="700" fill="#fff">{tt("Tiamat")}</text></g>
        ) : t.kind === 'mask' ? (
          <g key={`t${i}`}>
            <path d={`M${t.x} ${t.y - 2.6} l2.25 1.3 v2.6 l-2.25 1.3 l-2.25 -1.3 v-2.6 Z`} fill={({ N: '#1d1815', A: '#2f5fb0', V: '#c0282d', B: '#e8e8ea', Ve: '#3f8a4a' } as Record<string, string>)[t.label] ?? '#888'} stroke="#000" strokeWidth="0.4" />
          </g>
        ) : t.kind === 'road' ? (
          <rect key={`t${i}`} x={t.x} y={t.y} width={t.w} height={t.h} fill="#d9c9a8" />
        ) : t.kind === 'river' ? (
          <rect key={`t${i}`} x={t.x} y={t.y} width={t.w} height={t.h} fill="url(#river)" />
        ) : t.kind === 'wagon' ? (
          <g key={`t${i}`}><rect x={t.x} y={t.y} width={t.w} height={t.h} rx="0.6" fill="#7a5532" stroke="#3b2814" strokeWidth="0.4" /><text x={t.x + t.w / 2} y={t.y + t.h / 2 + 1.1} textAnchor="middle" fontSize="2.8" fontWeight="700" fill="#fff">{t.label}</text></g>
        ) : t.kind === 'grove' ? (
          <circle key={`t${i}`} cx={t.x + t.w / 2} cy={t.y + t.h / 2} r={t.w / 2} fill="#3f7a44" opacity="0.75" stroke="#24502a" strokeWidth="0.4" />
        ) : t.kind === 'ruin' ? (
          <rect key={`t${i}`} x={t.x} y={t.y} width={t.w} height={t.h} fill="#8a8178" stroke="#4a4540" strokeWidth="0.4" strokeDasharray="1 0.6" />
        ) : t.kind === 'lava' ? (
          <rect key={`t${i}`} x={t.x} y={t.y} width={t.w} height={t.h} fill="url(#lava)" />
        ) : t.kind === 'bridge' ? (
          <rect key={`t${i}`} x={t.x} y={t.y - 0.6} width={t.w} height={t.h + 1.2} fill="#2b2622" stroke="#5d554c" strokeWidth="0.4" />
        ) : t.kind === 'pillar' ? (
          <circle key={`t${i}`} cx={t.x + t.w / 2} cy={t.y + t.h / 2} r={t.w / 2} fill="#4a4540" stroke="#2b2622" strokeWidth="0.5" />
        ) : (
          <circle key={`t${i}`} cx={t.x + t.w / 2} cy={t.y + t.h / 2} r={t.w / 2} fill="#8c8580" opacity="0.45" stroke="#6c645b" strokeDasharray="1.2 1" strokeWidth="0.4" />
        ))}
        {map.tokens.map((t, i) => map.terrain ? (
          <g key={i}>
            <path d={`M${t.x} ${t.y - 2.6} l2.25 1.3 v2.6 l-2.25 1.3 l-2.25 -1.3 v-2.6 Z`} fill="#b9a57b" stroke="#5d554c" strokeWidth="0.4" />
            {t.label && <text x={t.x} y={t.y + 1.1} textAnchor="middle" fontSize="2.8" fontWeight="700" fill="#1d1815">{t.label}</text>}
          </g>
        ) : (
          <circle key={i} cx={t.x} cy={t.y} r="2.2" fill="#9a8f80" />
        ))}
        {map.center && <path d="M45 42.5 L47.5 45 L45 47.5 L42.5 45 Z" fill="#c0282d" />}
        <text x="45" y="-3" textAnchor="middle" fontSize="3.6" fill="#5d554c">N</text>
        <text x="45" y="97" textAnchor="middle" fontSize="3.6" fill="#5d554c">S</text>
        <text x="-4.5" y="46.2" textAnchor="middle" fontSize="3.6" fill="#5d554c">W</text>
        <text x="94.5" y="46.2" textAnchor="middle" fontSize="3.6" fill="#5d554c">E</text>
      </svg>
      <figcaption>
        <ul className="adv-legend">
          {map.areas.map((a) => (
            <li key={a.side}><span className="sw" style={{ background: color(a.side) }} />  {tt("Área inicial:")} {a.label}</li>
          ))}
          {map.terrain ? (
            <>
              {map.tokens.length > 0 && <li><span className="sw" style={{ background: '#b9a57b' }} />  {tt("Altares rúnicos (1 a 3)")}</li>}
              {map.terrain.some((t) => t.kind === 'portal') && <li><span className="sw sw-dot" style={{ background: '#c0282d' }} />  {tt("Portal de Avernus (Tiamat começa aqui)")}</li>}
              {map.terrain.some((t) => t.kind === 'mask') && <li><span className="sw" style={{ background: tt("linear-gradient(90deg,#1d1815 20%,#2f5fb0 20% 40%,#3f8a4a 40% 60%,#c0282d 60% 80%,#e8e8ea 80%)") }} />  {tt("Máscaras Dracônicas (negra, azul, verde, vermelha e branca)")}</li>}
              {map.terrain.some((t) => t.kind === 'river') && <li><span className="sw" style={{ background: '#3a7cb0' }} />  {tt("Rio")}</li>}
              {map.terrain.some((t) => t.kind === 'road') && <li><span className="sw" style={{ background: '#d9c9a8' }} />  {tt("Estrada")}</li>}
              {map.terrain.some((t) => t.kind === 'wagon') && <li><span className="sw" style={{ background: '#7a5532' }} />  {tt("Carroças do tesouro (1 a 3)")}</li>}
              {map.terrain.some((t) => t.kind === 'grove') && <li><span className="sw sw-dot" style={{ background: '#3f7a44' }} />  {tt("Bosques")}</li>}
              {map.terrain.some((t) => t.kind === 'ruin') && <li><span className="sw" style={{ background: '#8a8178' }} />  {tt("Ruína da estalagem")}</li>}
              {map.terrain.some((t) => t.kind === 'lava') && <li><span className="sw" style={{ background: '#e2461d' }} />  {tt("Rio de lava")}</li>}
              {map.terrain.some((t) => t.kind === 'bridge') && <li><span className="sw" style={{ background: '#2b2622' }} /> {map.terrain.find((t) => t.kind === 'bridge')!.label === tt('Ponte de Boareskyr') ? tt("Ponte de Boareskyr") : tt("Pontes de obsidiana")}</li>}
              {map.terrain.some((t) => t.kind === 'pillar') && <li><span className="sw sw-dot" style={{ background: '#4a4540' }} /> {map.terrain.find((t) => t.kind === 'pillar')!.label === 'Rocha' ? tt("Rochas de basalto") : tt("Pilares de basalto")}</li>}
              {map.terrain.some((t) => t.kind === 'ash') && <li><span className="sw sw-dot" style={{ background: '#b3aca6' }} />  {tt("Nuvens de cinzas")}</li>}
              {legends.map((t) => (
                <li key={t.legend}><span className={`sw sw-${t.kind}`} style={{ background: t.legendSwatch ?? t.fill ?? TOKEN, borderColor: t.stroke ?? '#5d554c' }} /> {t.legend}</li>
              ))}
            </>
          ) : map.tokens.length > 0 && <li><span className="sw sw-dot" />  {tt("Fichas de objetivo")}</li>}
          {map.center && <li><span className="sw sw-center" />  {tt("Centro da área")}</li>}
          {map.walls?.map((w) => (
            <li key={w.label}><span className="sw sw-line" style={{ background: w.color }} /> {w.label}</li>
          ))}
        </ul>
        {map.note && <p>{map.note}</p>}
      </figcaption>
    </figure>
  );
}


