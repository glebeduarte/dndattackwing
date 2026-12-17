// Geometria da mesa: medidas em milímetros, ângulo em graus (0 = virada para o norte, sentido horário).
// As medidas das bases, dos gabaritos e da régua são aproximações das peças do jogo e ficam todas aqui.

import type { Dir, Dist, Edge, Maneuver, Unit } from './opponent';

export const BOARD = 900; // 90 x 90 cm
export const RANGE_BAND = 75; // cada trecho da régua, cerca de 7,5 cm
export const SPEED_LEN = 40; // gabarito de reta por velocidade
export const TEMPLATE_W = 20;
export const ARC_HALF = 45; // arco frontal de 90°
export const BASE_MM: Record<string, number> = { Small: 41, Large: 76, Huge: 115 };
export const baseSize = (base?: string) => BASE_MM[base ?? 'Small'] ?? 41;

export interface Pose { x: number; y: number; a: number }
export interface Pt { x: number; y: number }

const rad = (d: number) => (d * Math.PI) / 180;
export const fwd = (a: number): Pt => ({ x: Math.sin(rad(a)), y: -Math.cos(rad(a)) });
export const right = (a: number): Pt => ({ x: Math.cos(rad(a)), y: Math.sin(rad(a)) });
const add = (p: Pt, v: Pt, k = 1): Pt => ({ x: p.x + v.x * k, y: p.y + v.y * k });
const norm = (a: number) => ((a % 360) + 540) % 360 - 180;

export function corners(p: Pose, s: number): Pt[] {
  const f = fwd(p.a), r = right(p.a), h = s / 2;
  return [add(add(p, f, h), r, -h), add(add(p, f, h), r, h), add(add(p, f, -h), r, h), add(add(p, f, -h), r, -h)];
}

function rotateAround(p: Pt, o: Pt, deg: number): Pt {
  const t = rad(deg), dx = p.x - o.x, dy = p.y - o.y;
  return { x: o.x + dx * Math.cos(t) - dy * Math.sin(t), y: o.y + dx * Math.sin(t) + dy * Math.cos(t) };
}

/** Executa a manobra como na mesa: gabarito na frente da base, a traseira encaixa na outra ponta. */
export function applyManeuver(p: Pose, m: Pick<Maneuver, 'speed' | 'col'>, s: number): { pose: Pose; path: Pt[] } {
  const f = fwd(p.a);
  const front = add(p, f, s / 2);
  if (m.speed === 0) return { pose: { ...p }, path: [] };
  if (m.speed < 0) {
    // Ré: Chuth pode recuar 2
    const rear = add(p, f, -s / 2);
    const end = add(rear, f, -SPEED_LEN * -m.speed);
    return { pose: { ...add(end, f, -s / 2), a: p.a }, path: [rear, end] };
  }
  const col = m.col;
  if (col === 2 || col === 5) {
    const len = m.speed * SPEED_LEN;
    const end = add(front, f, len);
    const c = add(end, f, s / 2);
    const a = col === 5 ? p.a + 180 : p.a;
    // na volta a criatura gira 180° no fim e fica com a frente encostada no gabarito
    const pose = col === 5 ? { ...add(end, f, s / 2), a: norm(a) } : { ...c, a: p.a };
    return { pose, path: [front, end] };
  }
  const side = col < 2 ? -1 : 1;
  const turn = col === 0 || col === 4;
  const R = turn ? 35 + 27.5 * (m.speed - 1) : 80 + 50 * (m.speed - 1);
  const ang = (turn ? 90 : 45) * side;
  const o = add(front, right(p.a), side * R);
  const path: Pt[] = [];
  for (let i = 0; i <= 16; i++) path.push(rotateAround(front, o, (ang * i) / 16));
  const end = path[path.length - 1];
  const a = norm(p.a + ang);
  return { pose: { ...add(end, fwd(a), s / 2), a }, path };
}

function segDist(a: Pt, b: Pt, c: Pt, d: Pt) {
  const pd = (p: Pt, q: Pt, r: Pt) => {
    const vx = r.x - q.x, vy = r.y - q.y, L = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - q.x) * vx + (p.y - q.y) * vy) / L));
    return Math.hypot(p.x - (q.x + vx * t), p.y - (q.y + vy * t));
  };
  return Math.min(pd(a, c, d), pd(b, c, d), pd(c, a, b), pd(d, a, b));
}
function inside(p: Pt, poly: Pt[]) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const c = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (c !== 0) { if (s === 0) s = Math.sign(c); else if (Math.sign(c) !== s) return false; }
  }
  return true;
}

/** O gabarito (caminho com a largura do gabarito) passa sobre a base q? Devolve a distância ao longo do caminho
    até o primeiro ponto em que toca a base, ou -1 se não toca. */
export function templateHit(path: Pt[], q: Pose, qs: number): number {
  const B = corners(q, qs);
  let along = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i], b = path[i + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
    for (let k = 0; k <= steps; k++) {
      const p = { x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps };
      const d = inside(p, B) ? 0 : Math.min(...B.map((c, j) => segDist(p, p, c, B[(j + 1) % 4])));
      if (d <= TEMPLATE_W / 2) return along + Math.hypot(p.x - a.x, p.y - a.y);
    }
    along += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return -1;
}

/** Menor distância entre as bordas das duas bases, como a régua mede. */
export function baseDistance(p: Pose, ps: number, q: Pose, qs: number) {
  const A = corners(p, ps), B = corners(q, qs);
  if (A.some((x) => inside(x, B)) || B.some((x) => inside(x, A))) return 0;
  let d = Infinity;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) d = Math.min(d, segDist(A[i], A[(i + 1) % 4], B[j], B[(j + 1) % 4]));
  return d;
}

export const band = (mm: number): Dist | 0 => (mm <= RANGE_BAND ? 1 : mm <= RANGE_BAND * 2 ? 2 : mm <= RANGE_BAND * 3 ? 3 : mm <= RANGE_BAND * 4 ? 4 : 0);

const bearing = (p: Pose, t: Pt) => norm((Math.atan2(t.x - p.x, -(t.y - p.y)) * 180) / Math.PI - p.a);

/** O alvo está no arco se algum canto ou o centro da base dele estiver dentro dos 90° do arco. */
export function inArc(p: Pose, q: Pose, qs: number, arc: 'F' | 'B') {
  const pts = [...corners(q, qs), q];
  return pts.some((t) => {
    const b = bearing(p, t);
    return arc === 'F' ? Math.abs(b) <= ARC_HALF : Math.abs(b) >= 180 - ARC_HALF;
  });
}

export function relDir(p: Pose, t: Pt): Dir {
  const b = bearing(p, t), ab = Math.abs(b);
  if (ab <= 22.5) return 'F';
  if (ab <= 67.5) return b < 0 ? 'FL' : 'FR';
  if (ab <= 135) return b < 0 ? 'L' : 'R';
  return 'B';
}

export function nearEdge(p: Pose, s: number): Edge {
  const out = (q: Pt) => q.x < 0 || q.y < 0 || q.x > BOARD || q.y > BOARD;
  const reach = s / 2 + RANGE_BAND * 2;
  if (out(add(p, fwd(p.a), reach))) return 'F';
  if (out(add(p, right(p.a), -reach))) return 'L';
  if (out(add(p, right(p.a), reach))) return 'R';
  return 'none';
}

/* ---------- estado da mesa, guardado no navegador ---------- */

export interface TableState { poses: Record<string, Pose> }
const KEY = 'aw:table';
export function loadTable(): TableState {
  try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : { poses: {} }; } catch { return { poses: {} }; }
}
export function saveTable(t: TableState) {
  try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* sem armazenamento */ }
}

export type UnitWithBase = Unit & { base?: string };
export const sizeOf = (u: UnitWithBase) => u.sizeMm ?? baseSize(u.base);

/** Posições iniciais: cada legião enfileirada na própria borda (a IA ao norte). */
export function deploy(units: UnitWithBase[]): Record<string, Pose> {
  const out: Record<string, Pose> = {};
  for (const side of ['ai', 'me'] as const) {
    const list = units.filter((u) => u.side === side && u.alive);
    const gap = BOARD / (list.length + 1);
    list.forEach((u, i) => {
      const s = sizeOf(u);
      out[u.id] = side === 'ai' ? { x: gap * (i + 1), y: s / 2 + 20, a: 180 } : { x: gap * (i + 1), y: BOARD - s / 2 - 20, a: 0 };
    });
  }
  return out;
}

/** Leitura automática para a IA: inimigo mais próximo, distância e borda. */
export function situationFromTable(u: UnitWithBase, enemies: UnitWithBase[], poses: Record<string, Pose>) {
  const p = poses[u.id];
  if (!p) return null;
  let best: { e: UnitWithBase; d: number } | null = null;
  for (const e of enemies) {
    const q = poses[e.id];
    if (!q) continue;
    const d = baseDistance(p, sizeOf(u), q, sizeOf(e));
    if (!best || d < best.d) best = { e, d };
  }
  if (!best) return null;
  const b = band(best.d);
  return { dir: relDir(p, poses[best.e.id]), dist: (b || 4) as Dist, edge: nearEdge(p, sizeOf(u)) };
}

/** Respostas de arco e alcance para o combate da IA. */
export function arcsFromTable(u: UnitWithBase, enemies: UnitWithBase[], poses: Record<string, Pose>) {
  const p = poses[u.id];
  const out: Record<string, { range: Dist | 0; arc: 'F' | 'B' | 'S' }> = {};
  if (!p) return out;
  for (const e of enemies) {
    const q = poses[e.id];
    if (!q) continue;
    const r = band(baseDistance(p, sizeOf(u), q, sizeOf(e)));
    out[e.id] = { range: r, arc: inArc(p, q, sizeOf(e), 'F') ? 'F' : inArc(p, q, sizeOf(e), 'B') ? 'B' : 'S' };
  }
  return out;
}

/* ---------- IA autônoma: planeja a manobra simulando cada gabarito na mesa ---------- */

import { availableManeuvers as _avail } from './opponent';

export function overlaps(p: Pose, s: number, others: { p: Pose; s: number }[]) {
  return others.some((o) => baseDistance(p, s, o.p, o.s) === 0);
}
export const offBoard = (p: Pose, s: number) => corners(p, s).some((c) => c.x < 0 || c.y < 0 || c.x > BOARD || c.y > BOARD);

const flying = (u: UnitWithBase) => !!(u.flyer && u.air);

/** Resultado da manobra respeitando as outras bases.
    Criatura no solo, ou voadora que termina sobre outra voadora: recua pelo gabarito até não sobrepor.
    Voadora que termina sobre criatura no solo (vantagem de voo sobre o solo): segue com o gabarito de reta
    até passar da base. Se não der para passar (sairia da mesa ou cairia sobre uma voadora), para na frente.
    A batida não tira a ação da criatura. */
export interface Solid { p: Pose; s: number; air: boolean }
/** Escolha de quem voa e termina sobre criatura no solo (p. 27): parar na frente ou passar e ficar do outro lado.
    Na Volta (K-turn), ela escolhe também se gira 180°. past = null quando não dá para passar. */
export interface BumpChoice { front: Pose; past: Pose | null; pastPath: Pt[] | null; kturn: boolean }
export interface MoveResult { pose: Pose; bumped: boolean; over: boolean; path: Pt[]; choice?: BumpChoice }

export function moveOnTable(u: UnitWithBase, m: Maneuver, poses: Record<string, Pose>, units: UnitWithBase[], solids: Solid[] = []): MoveResult {
  const p = poses[u.id];
  const s = sizeOf(u);
  const res0 = applyManeuver(p, m, s);
  const list = [...units.filter((x) => x.alive && x.id !== u.id && poses[x.id] && !(x.obj === 'tent' && x.side === u.side)).map((x) => ({ p: poses[x.id], s: sizeOf(x), air: flying(x) })), ...solids];
  if (!overlaps(res0.pose, s, list)) return { pose: res0.pose, bumped: false, over: false, path: res0.path };
  // Volta que bate: vale como Reta de mesma velocidade (p. 27)
  const kturn = m.col === 5;
  const res = kturn ? applyManeuver(p, { speed: m.speed, col: 2 }, s) : res0;
  const air = list.filter((o) => o.air);
  // recua pelo gabarito até não sobrepor nenhuma base e para encostada (passos de 2% e depois busca binária)
  const at = (k: number): Pose => ({ x: p.x + (res.pose.x - p.x) * k, y: p.y + (res.pose.y - p.y) * k, a: p.a + (((res.pose.a - p.a + 540) % 360) - 180) * k });
  let front: Pose = { ...p };
  for (let i = 49; i > 0; i--) {
    const k = i / 50;
    if (overlaps(at(k), s, list)) continue;
    let lo = k, hi = Math.min(1, k + 0.02);
    for (let j = 0; j < 12; j++) { const mid = (lo + hi) / 2; if (overlaps(at(mid), s, list)) hi = mid; else lo = mid; }
    front = at(lo);
    break;
  }
  if (flying(u) && !overlaps(res.pose, s, air)) {
    // voadora sobre criatura no solo: pode passar, seguindo em linha reta até ficar encostada do outro lado
    let past: Pose | null = null, pastPath: Pt[] | null = null;
    const f = fwd(res.pose.a);
    for (let d = 5; d <= 3 * SPEED_LEN + 115; d += 5) {
      const q: Pose = { x: res.pose.x + f.x * d, y: res.pose.y + f.y * d, a: res.pose.a };
      if (offBoard(q, s) || overlaps(q, s, air)) break;
      if (!overlaps(q, s, list)) { past = q; pastPath = [...res.path, { x: q.x - f.x * s / 2, y: q.y - f.y * s / 2 }]; break; }
    }
    const choice: BumpChoice = { front, past, pastPath, kturn };
    // padrão: passa quando dá (como antes); quem decide de verdade é o jogador ou a IA, depois
    if (past) return { pose: past, bumped: true, over: true, path: pastPath!, choice };
    return { pose: front, bumped: true, over: false, path: res.path, choice };
  }
  return { pose: front, bumped: true, over: false, path: res.path };
}

export interface PlanHints {
  solids?: Solid[];
  /** Inimigos que a criatura pode atacar (o cenário pode esconder alguns). */
  foes?: UnitWithBase[];
  /** Pontos extras do cenário para a posição final: objetivo, saída, perigo. */
  score?(q: Pose, m: Maneuver, off: boolean): number;
  /** Sair da mesa não derrota (paredes que devolvem a criatura, saída do cenário). */
  offOk?: boolean;
  /** Manobras proibidas pelo cenário. */
  allow?(m: Maneuver): boolean;
  /** Acaso na escolha (padrão 0,6). Mais alto, a IA erra mais. */
  noise?: number;
  /** Peso do perigo de ficar no arco inimigo (padrão 1,2). */
  caution?: number;
}
export function planOnTable(u: UnitWithBase, units: UnitWithBase[], poses: Record<string, Pose>, rng: () => number, hints: PlanHints = {}) {
  const p = poses[u.id];
  if (!p) return null;
  const s = sizeOf(u);
  const enemies = hints.foes ?? units.filter((x) => x.alive && x.side !== u.side && poses[x.id]);
  const fRange = Math.max(1, ...u.attacks.filter((a) => a.arc !== 'Rear').map((a) => a.range), ...(u.specials ?? []).filter((x) => x.kind === 'attack' && !x.spent && x.arc !== 'B').map((x) => x.range));
  const rRange = Math.max(0, ...u.attacks.filter((a) => a.arc === 'Rear').map((a) => a.range));
  let best: { m: Maneuver; score: number } | null = null;
  for (const m of _avail(u)) {
    if (u.tokens.exhausted && m.color === 'r' && u.uid !== 5701) continue; // Irthosjach faz vermelha exausta
    if (hints.allow && !hints.allow(m)) continue;
    const { pose: q, bumped } = moveOnTable(u, m, poses, units, hints.solids);
    let score = 0;
    const off = offBoard(q, s);
    if (off && !hints.offOk) score -= 1000;
    if (hints.score) score += hints.score(q, m, off);
    if (bumped) score -= 6;
    let attack = 0, nearest = Infinity, threat = 0;
    for (const e of enemies) {
      const ep = poses[e.id], es = sizeOf(e);
      const d = baseDistance(q, s, ep, es);
      nearest = Math.min(nearest, d);
      const r = band(d);
      if (r && r <= fRange && inArc(q, ep, es, 'F')) attack = Math.max(attack, 12 - r * 1.5 + (e.health - e.dmg - e.crit <= 2 ? 2 : 0));
      else if (r && rRange && r <= rRange && inArc(q, ep, es, 'B')) attack = Math.max(attack, 6);
      const er = band(baseDistance(ep, es, q, s));
      const eRange = Math.max(1, ...e.attacks.filter((a) => a.arc !== 'Rear').map((a) => a.range));
      if (er && er <= eRange && (e.attacks.some((a) => a.arc === '360') || inArc(ep, q, s, 'F'))) threat += 1 + e.attack * 0.4;
    }
    score += attack;
    score -= threat * (hints.caution ?? 1.2);
    if (!attack && nearest < Infinity && !hints.score) score -= (nearest / RANGE_BAND) * 1.5;
    else if (!attack && nearest < Infinity) score -= (nearest / RANGE_BAND) * 0.6;
    const margin = Math.min(...corners(q, s).flatMap((c) => [c.x, c.y, BOARD - c.x, BOARD - c.y]));
    if (margin < 40 && !hints.offOk) score -= 4;
    score += m.color === 'g' ? (u.tokens.exhausted ? 3 : 0.5) : m.color === 'r' ? -2 : 0;
    score += rng() * (hints.noise ?? 0.6);
    if (!best || score > best.score) best = { m, score };
  }
  return best?.m ?? null;
}
