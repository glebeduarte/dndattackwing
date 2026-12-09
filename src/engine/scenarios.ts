// Aventuras jogáveis contra a IA: a Caixa básica (capítulos 1 e 2) e a Onda 1 (capítulos 3.1 a 3.7).
// Cada aventura monta as duas legiões com os pontos e as cartas que o livreto pede, posiciona tudo
// como no mapa e liga as regras especiais e os objetivos nos ganchos do motor (scenarioHooks.ts).
// Coordenadas do mapa das aventuras em centímetros; na mesa, em milímetros (1 cm = 10 unidades).

import { decodeLegionCode, encodeLegion, Legion, loadLegionFromCode, type Catalog } from './engine';
import type { CreatureData } from './types';
import { aiAttackRoll, aiDefenseRoll, resolveDamage, swooping, type Rng, type Unit } from './opponent';
import { effAgility, effArmor, effAttack } from './damage';
import { applyDamage, left, newGame, scCheck, type AttackOption, type AttackReport, type Game } from './match';
import { applyManeuver, band, baseDistance, BOARD, fwd, inArc, offBoard, RANGE_BAND, sizeOf, TEMPLATE_W, type PlanHints, type Pose, type Pt } from './table';
import { PLAYABLE_ADVENTURES } from '../data/playable';
import { registerScenario, type ScenarioHooks, type ScResult, type ScState, type ScToken } from './scenarioHooks';
import { tt } from '../i18n/t';

/* ---------- tipos e catálogo das aventuras ---------- */

interface SideSpec {
  id: string;
  name: string;
  points: number;
  /** Criaturas obrigatórias (uid). */
  fixed?: number[];
  /** Criaturas que podem completar a legião. */
  pool?(c: CreatureData): boolean;
  /** Melhorias que não entram (recompensas da aventura, cartas proibidas). */
  exclude?: number[];
  excludeNames?: RegExp;
  /** Melhoria que precisa estar na legião (ex.: Chisel). */
  must?: number;
  /** Área inicial em cm (x, y, largura, altura). */
  zone: [number, number, number, number];
  /** Área inicial de criaturas específicas. */
  zoneFor?(c: CreatureData): [number, number, number, number] | null;
}

interface Team { id: string; name: string; sides: string[]; pitch: string }

interface ScenarioDef {
  slug: string;
  teams: [Team, Team];
  sides: SideSpec[];
  /** O que o simulador faz diferente da mesa, dito com franqueza. */
  notes: string[];
  setup(g: Game, rng: Rng): void;
  hooks: Omit<ScenarioHooks, 'slug'>;
}

const DEFS = new Map<string, ScenarioDef>();
const def = (d: ScenarioDef) => { DEFS.set(d.slug, d); registerScenario({ slug: d.slug, ...d.hooks }); };

export const PLAYABLE = PLAYABLE_ADVENTURES;
export const scenarioDef = (slug: string) => DEFS.get(slug);
export const isPlayable = (slug: string) => DEFS.has(slug);

/* ---------- utilidades da mesa ---------- */

const cm = (v: number) => v * 10;
const CENTER: Pt = { x: BOARD / 2, y: BOARD / 2 };
const dead = (u?: Unit) => !!u && !u.alive && !u.escaped;
const sideOf = (u: Unit) => String(u.sc?.side ?? '');
const teamOf = (g: Game, u: Unit) => (u.side === 'me' ? g.sc!.me : g.sc!.ai);
const unitsOfSide = (g: Game, side: string) => g.units.filter((u) => sideOf(u) === side);
const firstOf = (g: Game, side: string) => unitsOfSide(g, side)[0];
const creaturesOf = (g: Game, team: 'me' | 'ai') => g.units.filter((u) => u.side === team && !u.obj);
const result = (g: Game, team: string, outcome: string, text: string): ScResult => ({ win: g.sc!.me === team ? 'me' : 'ai', outcome, text });
const flying = (u: Unit) => !!(u.flyer && u.air);
const levelOf = (u: Unit): 'air' | 'ground' => (flying(u) ? 'air' : 'ground');
const tokPose = (t: ScToken): Pose => ({ x: t.x, y: t.y, a: 0 });
/** Distância da borda da base até a borda da ficha. */
const toTok = (g: Game, u: Unit, t: ScToken) => (g.poses[u.id] ? baseDistance(g.poses[u.id], sizeOf(u), tokPose(t), t.r * 2) : Infinity);
const toPt = (p: Pose, s: number, q: Pt) => baseDistance(p, s, { x: q.x, y: q.y, a: 0 }, 2);
const bandOf = (mm: number) => band(mm) || 9;
const live = (g: Game) => g.sc!.tokens.filter((t) => !t.gone);

function segPt(a: Pt, b: Pt, p: Pt) {
  const vx = b.x - a.x, vy = b.y - a.y, L = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L));
  return Math.hypot(p.x - (a.x + vx * t), p.y - (a.y + vy * t));
}

/** Fichas de obstáculo que o gabarito ou a base final tocaram, no nível da criatura. */
function crossedTokens(g: Game, u: Unit, path: Pt[], ignore?: (t: ScToken) => boolean): ScToken[] {
  const p = g.poses[u.id];
  if (!p) return [];
  const lvl = levelOf(u);
  return live(g).filter((t) => {
    if (!t.level || (t.level !== 'both' && t.level !== lvl) || ignore?.(t)) return false;
    if (baseDistance(p, sizeOf(u), tokPose(t), t.r * 2) === 0) return true;
    for (let i = 1; i < path.length; i++) if (segPt(path[i - 1], path[i], t) <= t.r + TEMPLATE_W / 2) return true;
    return false;
  });
}

/** Passar por cima de um obstáculo: perde a ação e rola 1 dado de ataque contra si mesma. */
function hitObstacle(g: Game, u: Unit, t: ScToken, penetrates: boolean, rng: Rng, what = tt("um obstáculo")): string {
  u.noActionRound = true;
  t.up = true;
  const face = aiAttackRoll(1, {}, rng).final[0];
  let dmg = '';
  if (face === 'hit') {
    const blocked = !penetrates && effArmor(u) > 0;
    if (!blocked) { applyDamage(g, u, 1, 0, [], rng); dmg = tt("rolou acerto e sofreu 1 dano"); } else dmg = tt("rolou acerto, mas a Armadura segurou");
  } else if (face === 'crit') { applyDamage(g, u, 0, 1, [], rng); dmg = tt("rolou crítico e comprou uma carta de dano"); }
  else dmg = tt("rolou sem efeito");
  return tt("passou por {0}: perde a ação e {1}", what, dmg);
}

/** Obstáculos atravessados pela régua de ataque, no nível de uma das criaturas (+1 dado de defesa cada). */
function obstaclesBetween(g: Game, att: Unit, d: Unit, ignore?: (t: ScToken) => boolean) {
  const a = g.poses[att.id], b = g.poses[d.id];
  if (!a || !b) return 0;
  const lv = new Set([levelOf(att), levelOf(d)]);
  return live(g).filter((t) => t.level && (t.level === 'both' || lv.has(t.level)) && !ignore?.(t) && segPt(a, b, t) <= t.r
    && baseDistance(a, sizeOf(att), tokPose(t), t.r * 2) > 0 && baseDistance(b, sizeOf(d), tokPose(t), t.r * 2) > 0).length;
}

function throughMods(g: Game, att: Unit, d: Unit, o: AttackOption, what: string, ignore?: (t: ScToken) => boolean) {
  if (o.area) return {};
  const n = obstaclesBetween(g, att, d, ignore);
  return n ? { def: n, notes: [tt("O ataque passa por {0} {1}: {2} rola +{3} dado(s) de defesa.", n, what, d.name, n)] } : {};
}

/** Lado da mesa por onde a base saiu. */
function exitEdge(p: Pose): 'N' | 'S' | 'E' | 'W' {
  const d = { N: -p.y, S: p.y - BOARD, W: -p.x, E: p.x - BOARD };
  return (Object.entries(d).sort((x, y) => y[1] - x[1])[0][0]) as 'N' | 'S' | 'E' | 'W';
}

function shuffle<T>(a: T[], rng: Rng) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

/** Pontos aleatórios a uma distância mínima entre si e das bordas. */
function scatter(rng: Rng, n: number, box: [number, number, number, number], minGap: number, avoid: Pt[] = [], avoidGap = minGap): Pt[] {
  const out: Pt[] = [];
  for (let tries = 0; out.length < n && tries < 4000; tries++) {
    const p = { x: box[0] + rng() * box[2], y: box[1] + rng() * box[3] };
    if (out.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < minGap)) continue;
    if (avoid.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < avoidGap)) continue;
    out.push(p);
  }
  return out;
}

const facingTo = (p: Pt, q: Pt) => Math.round((Math.atan2(q.x - p.x, -(q.y - p.y)) * 180) / Math.PI);

/** Peça do cenário que conta como criatura. */
function objUnit(id: string, side: 'me' | 'ai', name: string, o: Partial<Unit> & { obj: Unit['obj']; health: number }): Unit {
  return {
    id, side, uid: 0, name, level: 0, attack: 0, agility: 0, armor: 0, flyer: false, movement: {} as Unit['movement'], attacks: [], actions: [],
    upgrades: [], dmg: 0, crit: 0, alive: true, air: false, tokens: {}, fixed: true, base: 'Small', ...o,
  } as Unit;
}

/* ---------- legiões das aventuras ---------- */

const REWARDS = [126, 127, 128, 408, 808, 711, 310, 209, 510, 621];

function addCreatures(l: Legion, cat: Catalog, s: SideSpec, rng: Rng) {
  for (const uid of s.fixed ?? []) { const d = cat.creatureByUid.get(uid); if (d) l.addCreature(d); }
  if (!s.pool) return;
  const budget = s.points * 0.8;
  const pool = shuffle(cat.creatures.filter((c) => s.pool!(c) && c.movement && (c.movement.flight || c.movement.ground) && c.primary_attacks?.length), rng);
  for (const c of pool) {
    if (l.creatures.length >= 6) break;
    if (l.totalCost() + c.cost > budget && l.creatures.length > (s.fixed?.length ?? 0)) continue;
    if (l.totalCost() + c.cost > s.points) continue;
    l.addCreature(c);
  }
}

function fillUpgrades(l: Legion, cat: Catalog, s: SideSpec, rng: Rng) {
  const skip = new Set([...REWARDS.filter((x) => x !== s.must), ...(s.exclude ?? [])]);
  // Artefatos ficam de fora: são as recompensas das campanhas e mudam muito o equilíbrio das aventuras
  const list = shuffle(cat.upgrades.filter((u) => !skip.has(u.uid) && !u.artifact && !(s.excludeNames && s.excludeNames.test(u.name)) && Number(u.cost) > 0), rng)
    .sort((a, b) => Number(b.attack === true) - Number(a.attack === true));
  for (const c of shuffle(l.creatures, rng)) {
    for (const u of list) {
      if (l.totalCost() + Number(u.cost) > s.points) continue;
      if (l.equip(c, u)) continue;
      if (l.totalCost() > s.points) { const eq = c.equippedUpgrades().find((x) => x.uid === u.uid); if (eq) c.unequipUpgrade(eq, l); }
    }
  }
}

export function buildSideLegion(cat: Catalog, s: SideSpec, rng: Rng): Legion {
  let best: Legion | null = null;
  for (let attempt = 0; attempt < 25; attempt++) {
    const l = new Legion();
    addCreatures(l, cat, s, rng);
    if (s.must) {
      const data = cat.upgradeByUid.get(s.must)!;
      if (!shuffle(l.creatures, rng).some((c) => !l.equip(c, data))) continue;
    }
    fillUpgrades(l, cat, s, rng);
    if (l.totalCost() <= s.points && (!best || l.totalCost() > best.totalCost())) best = l;
    if (best && best.totalCost() >= s.points - 3) break;
  }
  return best ?? new Legion();
}

/** Junta as legiões de vários lados numa só (as equipes da aventura 2). */
function mergeLegions(cat: Catalog, ls: Legion[]): Legion {
  if (ls.length === 1) return ls[0];
  const text = ls.map((l) => decodeLegionCode(encodeLegion(l))).filter(Boolean).join(',');
  return loadLegionFromCode(btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), cat).legion;
}

export interface ScenarioPick { slug: string; team: string }
export interface ScenarioLegions { me: Legion; ai: Legion; meSides: string[]; aiSides: string[] }

export function buildScenarioLegions(cat: Catalog, pick: ScenarioPick, rng: Rng): ScenarioLegions {
  const d = DEFS.get(pick.slug)!;
  const mine = d.teams.find((t) => t.id === pick.team) ?? d.teams[0];
  const theirs = d.teams.find((t) => t !== mine)!;
  const side = (t: Team) => {
    const ls = t.sides.map((id) => buildSideLegion(cat, d.sides.find((s) => s.id === id)!, rng));
    const ids = ls.flatMap((l, i) => l.creatures.map(() => t.sides[i]));
    return { l: mergeLegions(cat, ls), ids };
  };
  const a = side(mine), b = side(theirs);
  return { me: a.l, ai: b.l, meSides: a.ids, aiSides: b.ids };
}

/** Começa a partida da aventura: legiões, peças, fichas e posições iniciais. */
export function newScenarioGame(cat: Catalog, pick: ScenarioPick, legions: ScenarioLegions, rng: Rng = Math.random): Game {
  const d = DEFS.get(pick.slug)!;
  const mine = d.teams.find((t) => t.id === pick.team) ?? d.teams[0];
  const theirs = d.teams.find((t) => t !== mine)!;
  const g = newGame(legions.me, legions.ai, rng);
  for (const u of g.units) {
    const i = Number(u.id.slice(2));
    u.sc = { side: (u.side === 'me' ? legions.meSides : legions.aiSides)[i] };
  }
  g.sc = {
    slug: d.slug, me: mine.id, ai: theirs.id, names: { me: mine.name, ai: theirs.name },
    tokens: [], zones: [], rects: [], edges: [], count: {}, flags: {},
  } satisfies ScState;
  // áreas iniciais e posições
  for (const s of d.sides) {
    const team = mine.sides.includes(s.id) ? 'me' : 'ai';
    g.sc.zones.push({ x: cm(s.zone[0]), y: cm(s.zone[1]), w: cm(s.zone[2]), h: cm(s.zone[3]), side: team, label: s.name });
  }
  g.poses = {};
  for (const s of d.sides) {
    const team = mine.sides.includes(s.id) ? 'me' : 'ai';
    const list = g.units.filter((u) => u.side === team && sideOf(u) === s.id);
    const groups = new Map<string, Unit[]>();
    for (const u of list) {
      const data = cat.creatureByUid.get(u.uid);
      const z = (data && s.zoneFor?.(data)) ?? s.zone;
      const k = z.join(',');
      groups.set(k, [...(groups.get(k) ?? []), u]);
    }
    for (const [k, us] of groups) {
      const [zx, zy, zw, zh] = k.split(',').map(Number).map(cm);
      if (k !== s.zone.join(',')) g.sc.zones.push({ x: zx, y: zy, w: zw, h: zh, side: team, label: `${s.name}: ${us.map((u) => u.name).join(', ')}` });
      const wide = zw >= zh;
      us.forEach((u, i) => {
        const f = (i + 1) / (us.length + 1);
        const half = sizeOf(u) / 2 + 6;
        const x = wide ? zx + zw * f : zx + Math.min(Math.max(zw / 2, half), zw - half);
        const y = wide ? zy + Math.min(Math.max(zh / 2, half), zh - half) : zy + zh * f;
        const c = { x: Math.max(half, Math.min(BOARD - half, x)), y: Math.max(half, Math.min(BOARD - half, y)) };
        // faixas largas: de frente para o outro lado da mesa; cantos: de frente para o centro
        const a = Math.abs(zw - zh) < 1 ? facingTo(c, CENTER) : wide ? (zy + zh / 2 < BOARD / 2 ? 180 : 0) : (zx + zw / 2 < BOARD / 2 ? 90 : -90);
        const pose = { ...c, a };
        for (let k = 0; k < 40 && offBoard(pose, sizeOf(u)); k++) { pose.x += Math.sign(BOARD / 2 - pose.x) * 4; pose.y += Math.sign(BOARD / 2 - pose.y) * 4; }
        g.poses[u.id] = pose;
      });
    }
  }
  d.setup(g, rng);
  g.log.push(tt("Aventura: você joga com {0}; a IA joga com {1}.", mine.name, theirs.name));
  return g;
}

/** Afasta as bases de forma que nenhuma comece sobre outra ou sobre um obstáculo. */
function settle(g: Game) {
  const list = g.units.filter((u) => g.poses[u.id] && !u.fixed);
  for (let pass = 0; pass < 30; pass++) {
    let moved = false;
    for (const u of list) {
      const p = g.poses[u.id];
      for (const o of g.units) {
        if (o.id === u.id || !g.poses[o.id]) continue;
        if (baseDistance(p, sizeOf(u), g.poses[o.id], sizeOf(o)) === 0) {
          const q = g.poses[o.id];
          const dx = p.x - q.x || 1, dy = p.y - q.y || 1, L = Math.hypot(dx, dy);
          p.x = Math.max(sizeOf(u) / 2 + 4, Math.min(BOARD - sizeOf(u) / 2 - 4, p.x + (dx / L) * 12));
          p.y = Math.max(sizeOf(u) / 2 + 4, Math.min(BOARD - sizeOf(u) / 2 - 4, p.y + (dy / L) * 12));
          moved = true;
        }
      }
      for (const t of live(g)) {
        if (!t.level) continue;
        if (baseDistance(p, sizeOf(u), tokPose(t), t.r * 2) === 0) {
          const dx = p.x - t.x || 1, dy = p.y - t.y || 1, L = Math.hypot(dx, dy);
          p.x += (dx / L) * 12; p.y += (dy / L) * 12; moved = true;
        }
      }
    }
    if (!moved) break;
  }
}

/** Pontos para a IA: chegar perto de um ponto. */
const near = (q: Pose, s: number, p: Pt, k = 1) => -(toPt(q, s, p) / RANGE_BAND) * k;
/** A posição final fica sobre um obstáculo ativo? */
const onTok = (q: Pose, s: number, ts: ScToken[]) => ts.some((t) => baseDistance(q, s, tokPose(t), t.r * 2) < 12);

/* =====================================================================
   1. Roubo no covil
   ===================================================================== */

const EXIT_1 = { x: cm(75), y: cm(75) };
const inExit1 = (p: Pose, s: number) => p.x > EXIT_1.x - s / 2 && p.y > EXIT_1.y - s / 2;

def({
  slug: 'roubo-no-covil',
  teams: [
    { id: 'galadaeros', name: tt("Galadaeros"), sides: ['galadaeros'], pitch: tt("Pegue o que puder do tesouro e fuja pela saída quando Eshaedra estiver ferida.") },
    { id: 'eshaedra', name: tt("Eshaedra"), sides: ['eshaedra'], pitch: tt("Derrote Galadaeros ou deixe que ele fuja enquanto você ainda tem 3 de Vida.") },
  ],
  sides: [
    { id: 'galadaeros', name: tt("Galadaeros"), points: 50, fixed: [105], zone: [0, 0, 15, 15] },
    { id: 'eshaedra', name: tt("Eshaedra"), points: 50, fixed: [103], zone: [75, 75, 15, 15] },
  ],
  notes: [
    tt("As 5 fichas são embaralhadas pelo app e ficam no X do mapa."),
    tt("Largar uma ficha por vontade própria não está disponível; a ficha cai sozinha quando o dragão sofre 2 ou mais de dano num ataque (cai primeiro um baú)."),
    tt("O Iron Tail Spike dá +1 dado de ataque no ataque de cauda; a conversão de Concentração em crítico fica de fora."),
  ],
  setup(g, rng) {
    const nums = shuffle([1, 2, 3, 4, 5], rng);
    const spots = [[45, 45], [34.4, 34.4], [55.6, 34.4], [34.4, 55.6], [55.6, 55.6]];
    g.sc!.tokens = spots.map(([x, y], i) => ({ id: i + 1, x: cm(x), y: cm(y), r: 15, kind: 'tesouro', num: nums[i], label: tt("Tesouro") }));
    g.sc!.edges = [{ edge: 'N', label: tt("Parede"), tone: 'wall' }, { edge: 'W', label: tt("Parede"), tone: 'wall' }, { edge: 'E', label: tt("Parede (saída no canto)"), tone: 'wall' }, { edge: 'S', label: tt("Parede (saída no canto)"), tone: 'wall' }];
    g.sc!.rects = [{ x: EXIT_1.x, y: EXIT_1.y, w: cm(15), h: cm(15), label: tt("Saída"), tone: 'exit' }];
  },
  hooks: {
    offBoard(g, u, p) {
      if (inExit1(p, sizeOf(u))) { g.sc!.flags.exit = sideOf(u); return 'escape'; }
      return 'bounce';
    },
    actions(g, u) {
      if ((u.carry?.length ?? 0) >= 2) return [];
      return live(g).filter((t) => toTok(g, u, t) <= RANGE_BAND).map((t) => ({
        id: `t${t.id}`, label: t.up ? tt("Pegar a ficha {0}", t.num) : tt("Revirar o tesouro"),
        desc: t.up ? tt("Pega de volta a ficha {0}, que foi largada aqui.", t.num) : tt("Vira a ficha mais próxima. A ficha 5 é uma armadilha de fogo: 3 dados de ataque, sem Armadura. As fichas 1 e 2 são os artefatos Aerobat Amulet e Iron Tail Spike."),
      }));
    },
    doAction(g, u, id, rng) {
      const t = g.sc!.tokens.find((x) => `t${x.id}` === id);
      if (!t || t.gone) return tt("a ficha não está mais lá");
      const was = t.up;
      t.up = true;
      if (t.num === 5) {
        t.gone = true;
        const atk = aiAttackRoll(3, {}, rng).final;
        const def0 = aiDefenseRoll(effAgility(u), 1, u.tokens, rng);
        if (u.tokens.dodge) u.tokens.dodge = false;
        const r = resolveDamage(atk.filter((f) => f === 'hit').length, atk.filter((f) => f === 'crit').length, def0.dodges, 0);
        applyDamage(g, u, r.normal, r.crit, [], rng);
        return tt("virou a ficha 5: armadilha de fogo! {0}", r.normal + r.crit ? tt("sofreu {0} de dano{1}", r.normal, r.crit ? tt(" e {0} crítico(s)", r.crit) : '') : tt("desviou de tudo"));
      }
      t.gone = true;
      u.carry = [...(u.carry ?? []), t.num!];
      u.sc = { ...u.sc, ...(t.num === 1 ? { amulet: true } : t.num === 2 ? { spike: true } : {}) };
      const what = t.num === 1 ? tt("o Aerobat Amulet (manobras vermelhas de voo viram brancas)") : t.num === 2 ? tt("o Iron Tail Spike (+1 dado no ataque de cauda)") : tt("um baú de moedas");
      return tt("{0} a ficha {1}: {2}", was ? tt("pegou de volta") : tt("virou e pegou"), t.num, what);
    },
    aiAction(g, u) {
      const acts = this.actions!(g, u);
      return acts.length ? this.doAction!(g, u, acts[0].id, Math.random) : null;
    },
    mods(_g, att, _d, o) {
      return att.sc?.spike && /tail|cauda/i.test(o.label) ? { atk: 1, notes: [tt("Iron Tail Spike: +1 dado de ataque.")] } : {};
    },
    afterHit(g, _att, d, normal, crit) {
      if (normal + crit < 2 || !d.carry?.length) return [];
      const order = [...d.carry].sort((a, b) => (a >= 3 ? 0 : 1) - (b >= 3 ? 0 : 1));
      const n = order[0];
      d.carry = d.carry.filter((x, i) => x !== n || d.carry!.indexOf(n) !== i);
      if (n === 1) d.sc = { ...d.sc, amulet: false };
      if (n === 2) d.sc = { ...d.sc, spike: false };
      const p = g.poses[d.id], f = fwd(p.a), back = sizeOf(d) / 2 + 22;
      const t = g.sc!.tokens.find((x) => x.num === n)!;
      Object.assign(t, { gone: false, up: true, x: Math.max(20, Math.min(BOARD - 20, p.x - f.x * back)), y: Math.max(20, Math.min(BOARD - 20, p.y - f.y * back)) });
      return [tt("{0} sofreu 2 ou mais de dano e largou a ficha {1} atrás da base.", d.name, n)];
    },
    check(g) {
      const G = firstOf(g, 'galadaeros'), E = firstOf(g, 'eshaedra');
      if (dead(G) && dead(E)) return { win: 'draw', text: tt("Os dois dragões caíram. Ninguém leva artefato; joguem de novo antes de seguir a campanha.") };
      if (E?.escaped) return result(g, 'galadaeros', '3', tt("Eshaedra saiu pela saída e caiu na armadilha de pedra. Galadaeros vence."));
      if (G?.escaped) return left(E) >= 3 ? result(g, 'eshaedra', '2', tt("Galadaeros fugiu enquanto Eshaedra ainda tinha 3 ou mais de Vida. Eshaedra vence."))
        : result(g, 'galadaeros', '4', tt("Galadaeros escapou com Eshaedra ferida. Galadaeros vence."));
      if (dead(G)) return result(g, 'eshaedra', '1', tt("Eshaedra derrotou Galadaeros."));
      if (dead(E)) return result(g, 'galadaeros', '5', tt("Galadaeros derrotou Eshaedra."));
      return null;
    },
    plan(g, u): PlanHints {
      const s = sizeOf(u);
      const E = firstOf(g, 'eshaedra');
      const toks = live(g);
      if (sideOf(u) === 'galadaeros') {
        const runs = left(E) <= 2;
        return {
          offOk: true,
          score: (q, _m, off) => {
            if (off) return inExit1(q, s) ? (runs ? 3000 : -2000) : -60;
            if (runs) return near(q, s, { x: BOARD, y: BOARD }, 3);
            if ((u.carry?.length ?? 0) < 2 && toks.length) return Math.max(...toks.map((t) => near(q, s, t, 2))) + 4;
            return 0;
          },
        };
      }
      const G = firstOf(g, 'galadaeros');
      const gp = G && G.alive ? g.poses[G.id] : undefined;
      return {
        offOk: true,
        score: (q, _m, off) => {
          if (off) return inExit1(q, s) ? -3000 : -60;
          // guarda a saída quando o rival está carregado; senão, mexe no tesouro se ele estiver longe
          if (gp && (G!.carry?.length ?? 0) >= 1) return near(q, s, { x: EXIT_1.x - 60, y: EXIT_1.y - 60 }, 0.8);
          return gp && toks.length && baseDistance(q, s, gp, sizeOf(G!)) > 300 ? Math.max(...toks.map((t) => near(q, s, t))) : 0;
        },
      };
    },
  },
});

/* =====================================================================
   2. Emboscada no vale
   ===================================================================== */

def({
  slug: 'emboscada-no-vale',
  teams: [
    { id: 'galadaeros', name: tt("Galadaeros"), sides: ['galadaeros'], pitch: tt("Sobreviva até a ajuda chegar, quando sobrar só 1 gêiser.") },
    { id: 'viloes', name: tt("Balagos e Eshaedra"), sides: ['balagos', 'eshaedra'], pitch: tt("Derrotem Galadaeros e saiam pelas bordas norte, sul ou leste antes do fim.") },
  ],
  sides: [
    { id: 'balagos', name: tt("Balagos"), points: 55, fixed: [101], zone: [0, 4, 15, 15] },
    { id: 'eshaedra', name: tt("Eshaedra"), points: 55, fixed: [103], zone: [0, 71, 15, 15] },
    { id: 'galadaeros', name: tt("Galadaeros"), points: 55, fixed: [105], zone: [75, 37.5, 15, 15] },
  ],
  notes: [
    tt("A aventura é para 3 jogadores. Aqui ela vira 2 contra 1: Balagos e Eshaedra jogam juntos contra Galadaeros, então a trégua de Eshaedra não entra."),
    tt("Os vilões vencem se Galadaeros cair e pelo menos um deles sair do campo antes de a ajuda chegar; quem ficar no campo nessa hora é derrotado."),
    tt("Os 12 gêiseres são espalhados pelo app. Na Fase Final, o dragão mais perto do centro tira o gêiser mais perto dele mesmo."),
  ],
  setup(g, rng) {
    const pts = scatter(rng, 12, [150, 150, 600, 600], 105, [CENTER], 80);
    g.sc!.tokens = [{ id: 0, x: CENTER.x, y: CENTER.y, r: 12, kind: 'centro', label: tt("Centro") }, ...pts.map((p, i) => {
      const active = aiAttackRoll(1, {}, rng).final[0] === 'eye';
      return { id: i + 1, x: p.x, y: p.y, r: 15, kind: 'geiser', up: active, level: active ? 'both' as const : undefined, label: active ? tt("Gêiser ativo") : tt("Gêiser") };
    })];
    g.sc!.count.geysers = pts.length;
    g.sc!.edges = [{ edge: 'W', label: tt("Penhasco"), tone: 'cliff' }];
    settle(g);
  },
  hooks: {
    offBoard(g, u, p) {
      if (exitEdge(p) === 'W') return 'bounce';
      return sideOf(u) !== 'galadaeros' && dead(firstOf(g, 'galadaeros')) ? 'escape' : 'defeat';
    },
    afterMove(g, u, path, rng) {
      return crossedTokens(g, u, path, (t) => t.kind !== 'geiser').map((t) => hitObstacle(g, u, t, true, rng, tt("um gêiser ativo")));
    },
    mods: (g, att, d, o) => throughMods(g, att, d, o, tt("gêiser(es) ativo(s)"), (t) => t.kind !== 'geiser'),
    endPhase(g, rng) {
      const out: string[] = [];
      const gs = live(g).filter((t) => t.kind === 'geiser');
      if (gs.length <= 1) return out;
      const dragons = g.units.filter((u) => u.alive && g.poses[u.id]);
      const dist = (u: Unit) => toPt(g.poses[u.id], sizeOf(u), CENTER);
      const sorted = [...dragons].sort((a, b) => dist(a) - dist(b));
      const chooser = sorted[0];
      if (chooser) {
        const pick = [...gs].sort((a, b) => toTok(g, chooser, a) - toTok(g, chooser, b))[0];
        pick.gone = true;
        out.push(tt("O tempo passa: {0}, o dragão mais perto do centro, tira um gêiser do jogo.", chooser.name));
      }
      const rest = live(g).filter((t) => t.kind === 'geiser');
      g.sc!.count.geysers = rest.length;
      if (rest.length >= 2) {
        for (const t of rest.filter((x) => !x.up)) {
          if (aiAttackRoll(1, {}, rng).final[0] !== 'eye') continue;
          Object.assign(t, { up: true, level: 'both', label: tt("Gêiser ativo") });
          out.push(tt("Um gêiser adormecido entra em erupção."));
          for (const u of dragons) {
            if (baseDistance(g.poses[u.id], sizeOf(u), tokPose(t), t.r * 2) === 0) {
              applyDamage(g, u, 1, 0, [], rng); u.tokens.exhausted = true;
              out.push(tt("{0} estava em cima dele: sofre 1 dano e recebe Exaustão.", u.name));
            }
          }
        }
      }
      if (rest.length <= 1) { g.sc!.flags.help = true; out.push(tt("Sobrou 1 gêiser: os dragões que Galadaeros esperava chegam.")); }
      return out;
    },
    check(g) {
      const G = firstOf(g, 'galadaeros'), B = firstOf(g, 'balagos'), E = firstOf(g, 'eshaedra');
      const evil = [B, E].filter(Boolean) as Unit[];
      const onField = evil.filter((u) => u.alive);
      const esc = evil.filter((u) => u.escaped);
      const evilWin = () => (esc.length === 2 ? result(g, 'viloes', '2', tt("Galadaeros caiu e os dois vilões saíram do vale antes da ajuda chegar."))
        : esc[0] === B ? result(g, 'viloes', '1', tt("Galadaeros caiu e Balagos saiu do vale. Vitória de Balagos."))
          : result(g, 'viloes', '3', tt("Galadaeros caiu e Eshaedra saiu do vale. Vitória de Eshaedra.")));
      if (g.sc!.flags.help) {
        if (!dead(G)) return result(g, 'galadaeros', '5', tt("Galadaeros sobreviveu até a chegada de Quelindritar."));
        if (esc.length) return evilWin();
        return result(g, 'galadaeros', '6', tt("A ajuda chegou com Galadaeros caído, mas nenhum vilão escapou do vale. Vitória parcial de Galadaeros."));
      }
      if (dead(G) && esc.length && !onField.length) return evilWin();
      if (dead(G) && !onField.length && !esc.length) return result(g, 'galadaeros', '6', tt("Todos os dragões caíram. Vitória parcial de Galadaeros."));
      if (!dead(G) && !onField.length && !esc.length) return result(g, 'galadaeros', '5', tt("Balagos e Eshaedra caíram. Galadaeros espera a ajuda em paz."));
      return null;
    },
    plan(g, u): PlanHints {
      const s = sizeOf(u);
      const active = live(g).filter((t) => t.kind === 'geiser' && t.up);
      const danger = (q: Pose) => (onTok(q, s, active) ? -15 : 0);
      if (sideOf(u) === 'galadaeros') {
        const foes = g.units.filter((x) => x.alive && x.side !== u.side && g.poses[x.id]);
        return {
          offOk: true,
          score: (q, _m, off) => off ? (exitEdge(q) === 'W' ? -80 : -2000)
            : danger(q) + Math.min(4, ...foes.map((f) => bandOf(baseDistance(q, s, g.poses[f.id], sizeOf(f))))) * 2.5 + near(q, s, CENTER, 0.4),
        };
      }
      const Gdown = dead(firstOf(g, 'galadaeros'));
      if (!Gdown) return { score: (q) => danger(q) };
      const p = g.poses[u.id];
      const exits: Pt[] = [{ x: p.x, y: -50 }, { x: p.x, y: BOARD + 50 }, { x: BOARD + 50, y: p.y }];
      return { offOk: true, score: (q, _m, off) => (off ? (exitEdge(q) === 'W' ? -100 : 3000) : danger(q) + Math.max(...exits.map((e) => near(q, s, e, 3)))) };
    },
  },
});

/* =====================================================================
   3.1 O domínio da Rainha Verde
   ===================================================================== */

const isClug = (u: Unit) => u.uid === 401;

def({
  slug: 'dominio-da-rainha-verde',
  teams: [
    { id: 'claug', name: tt("Claugiyliamatar"), sides: ['claug'], pitch: tt("Defenda o bosque com as armadilhas das árvores. Você sabe o que cada árvore esconde.") },
    { id: 'invasores', name: tt("Invasores"), sides: ['invasores'], pitch: tt("Vasculhe as árvores atrás das pistas e fuja com 2 delas, ou derrote a dragoa.") },
  ],
  sides: [
    { id: 'claug', name: tt("Claugiyliamatar"), points: 45, fixed: [401], zone: [38, 53, 14, 10] },
    { id: 'invasores', name: tt("Invasores"), points: 60, pool: (c) => c.uid !== 401, zone: [0, 75, 90, 15] },
  ],
  notes: [
    tt("A ordem dos números das árvores é sorteada pelo app. Quem joga com Claugiyliamatar vê os números; os Invasores não."),
    tt("O ataque grátis da armadilha aparece como opção na vez de Claugiyliamatar no combate, antes ou depois do ataque normal."),
    tt("Uma pista largada por um invasor derrotado cai onde ele estava."),
  ],
  setup(g, rng) {
    const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
    const xs = [22.5, 45, 67.5];
    g.sc!.tokens = xs.flatMap((y) => xs.map((x) => ({ x: cm(x), y: cm(y) }))).map((p, i) => ({ id: i + 1, ...p, r: 20, kind: 'arvore', num: nums[i], level: 'ground' as const, label: tt("Árvore") }));
    g.sc!.count.clues = 0;
    g.sc!.flags.known = g.sc!.me === 'claug' ? 'me' : 'ai';
    settle(g);
  },
  hooks: {
    offBoard(g, u) {
      if (sideOf(u) === 'invasores' && u.carry?.length) { g.sc!.count.clues = (g.sc!.count.clues ?? 0) + u.carry.length; return 'escape'; }
      return 'defeat';
    },
    afterMove(g, u, path, rng) {
      return crossedTokens(g, u, path, (t) => t.kind !== 'arvore').map((t) => hitObstacle(g, u, t, true, rng, tt("uma árvore")));
    },
    mods: (g, att, d, o) => throughMods(g, att, d, o, tt("árvore(s)"), (t) => t.kind !== 'arvore'),
    actions(g, u) {
      if (sideOf(u) !== 'invasores') return [];
      const out = [];
      if (!flying(u)) for (const t of live(g).filter((x) => x.kind === 'arvore' && !x.up && toTok(g, u, x) <= RANGE_BAND))
        out.push({ id: `a${t.id}`, label: tt("Vasculhar a árvore"), desc: tt("Vira a ficha da árvore. As árvores 7 a 9 guardam pistas; as outras escondem armadilhas, que deixam de funcionar depois de reveladas.") });
      for (const t of live(g).filter((x) => x.kind === 'pista' && toTok(g, u, x) <= RANGE_BAND))
        out.push({ id: `p${t.id}`, label: tt("Recolher a pista"), desc: tt("Pega a ficha de pista que um aliado deixou cair.") });
      return out;
    },
    doAction(g, u, id) {
      const t = g.sc!.tokens.find((x) => `${id[0] === 'a' ? 'a' : 'p'}${x.id}` === id);
      if (!t || t.gone) return tt("não há nada ali");
      if (t.kind === 'pista') { t.gone = true; u.carry = [...(u.carry ?? []), 1]; return tt("recolheu a pista caída"); }
      t.up = true; g.sc!.flags[`rev${t.id}`] = g.round;
      if ((t.num ?? 0) >= 7) { u.carry = [...(u.carry ?? []), 1]; return tt("vasculhou a árvore {0} e achou uma pista", t.num); }
      return tt("vasculhou a árvore {0}: era uma armadilha de {1}, agora desarmada", t.num, t.num! <= 3 ? tt("cipó") : 'espinhos');
    },
    aiAction(g, u) {
      const acts = this.actions!(g, u);
      return acts.length ? this.doAction!(g, u, acts[0].id, Math.random) : null;
    },
    extraAttacks(g, u) {
      if (!isClug(u) || g.sc!.flags.trap === g.round) return [];
      const out: AttackOption[] = [];
      const ready = live(g).filter((t) => t.kind === 'arvore' && !t.up && g.sc!.flags[`rev${t.id}`] !== g.round && (t.num ?? 0) <= 6);
      for (const t of ready) {
        const vine = t.num! <= 3;
        for (const e of g.units.filter((x) => x.alive && x.side !== u.side && g.poses[x.id] && (vine ? flying(x) : !flying(x)))) {
          const r = bandOf(toTok(g, e, t));
          if (r > 2) continue;
          out.push({
            key: `trap-${t.id}-${e.id}`, label: vine ? tt("Armadilha de cipó (árvore {0})", t.num) : tt("Armadilha de espinhos (árvore {0})", t.num),
            sub: tt("contra {0} · grátis, 1 por rodada · {1}", e.name, vine ? tt("3 dados, derruba no solo") : tt("4 dados")), dice: vine ? 3 : 4, fixed: 0, penetrates: vine,
            element: null, area: null, effectOnly: false, targets: [e], ranges: { [e.id]: 1 }, kind: 'Ranged', primary: false, sc: `trap:${t.id}`,
          });
        }
      }
      return out;
    },
    aiExtra(g, u) {
      const o = this.extraAttacks!(g, u);
      return o.length ? o.sort((a, b) => b.dice - a.dice)[0] : null;
    },
    resolveExtra(g, u, o, rng) {
      const t = g.sc!.tokens.find((x) => x.id === Number(o.sc!.split(':')[1]))!;
      const e = g.units.find((x) => x.id === o.targets[0].id)!;
      t.up = true; g.sc!.flags.trap = g.round;
      if (u.sc?.atkRound !== g.round) g.extraTurn = u.id;
      const r = aiAttackRoll(o.dice, {}, rng);
      const d = aiDefenseRoll(effAgility(e), 1, e.tokens, rng);
      if (e.tokens.dodge) e.tokens.dodge = false;
      const hits = r.final.filter((f) => f === 'hit').length, crits = r.final.filter((f) => f === 'crit').length;
      const vine = t.num! <= 3;
      const res = resolveDamage(hits, crits, d.dodges, vine ? 0 : effArmor(e));
      const drawn: AttackReport['drawn'] = [];
      const notes = [tt("A árvore {0} é revelada.", t.num), ...d.notes];
      let normal = res.normal, crit = res.crit;
      if (vine) {
        if (res.normal + res.crit > 0) { e.air = false; e.tokens.exhausted = true; notes.push(tt("{0} é puxada para o solo e recebe uma ficha de Exaustão.", e.name)); }
        normal = res.crit; crit = 0;
        if (normal) notes.push(tt("Cada crítico que passou causa 1 dano normal."));
      }
      applyDamage(g, e, normal, crit, drawn, rng);
      scCheck(g);
      return { attacker: u.name, side: u.side, weapon: o.label, drawn, hits: [{ target: e.name, first: [], atk: r.final, def: d.roll, dodges: d.dodges, normal, crit, blocked: res.blocked, cancelled: res.cancelled, notes }] };
    },
    endPhase(g) {
      const out: string[] = [];
      for (const u of g.units.filter((x) => dead(x) && x.carry?.length && sideOf(x) === 'invasores')) {
        const p = g.poses[u.id];
        for (let i = 0; i < u.carry!.length; i++) {
          const x = Math.max(20, Math.min(BOARD - 20, p.x + (i ? 30 : 0))), y = Math.max(20, Math.min(BOARD - 20, p.y));
          g.sc!.tokens.push({ id: 100 + g.sc!.tokens.length, x, y, r: 12, kind: 'pista', up: true, label: tt("Pista") });
        }
        out.push(tt("{0} caiu e deixou {1} pista(s) no chão.", u.name, u.carry!.length));
        u.carry = [];
      }
      return out;
    },
    check(g) {
      const C = firstOf(g, 'claug');
      if (dead(C)) return result(g, 'invasores', '1', tt("Claugiyliamatar caiu. Os Invasores vencem."));
      if ((g.sc!.count.clues ?? 0) >= 2) return result(g, 'invasores', '2', tt("Os Invasores fugiram da floresta com 2 pistas."));
      const inv = unitsOfSide(g, 'invasores');
      const potential = (g.sc!.count.clues ?? 0) + inv.filter((u) => u.alive).reduce((n, u) => n + (u.carry?.length ?? 0), 0)
        + live(g).filter((t) => t.kind === 'pista' || (t.kind === 'arvore' && !t.up && (t.num ?? 0) >= 7)).length;
      if (!inv.some((u) => u.alive) || potential < 2) return result(g, 'claug', '3', tt("Os Invasores não conseguem mais levar 2 pistas. A Rainha Verde defendeu a floresta."));
      return null;
    },
    plan(g, u): PlanHints {
      const s = sizeOf(u);
      if (sideOf(u) !== 'invasores') return {};
      const team = unitsOfSide(g, 'invasores');
      const have = (g.sc!.count.clues ?? 0) + team.filter((x) => x.alive).reduce((n, x) => n + (x.carry?.length ?? 0), 0);
      const trees = live(g).filter((t) => (t.kind === 'arvore' && !t.up) || t.kind === 'pista');
      if (u.carry?.length && have >= 2) {
        const p = g.poses[u.id];
        return { offOk: true, score: (q, _m, off) => (off ? 3000 : near(q, s, { x: p.x, y: BOARD + 60 }, 3)) };
      }
      if (!flying(u) && trees.length) return { score: (q) => Math.max(...trees.map((t) => near(q, s, t, 2.5))) };
      return {};
    },
  },
});

/* =====================================================================
   3.2 O Baronato Inferior
   ===================================================================== */

const isMax = (u: Unit) => u.uid === 801;

def({
  slug: 'baronato-inferior',
  teams: [
    { id: 'invasores', name: tt("Invasores"), sides: ['invasores'], pitch: tt("Deixe Lorde Maximilian com 1 de Vida e mostre a ele o Chisel, de frente e a alcance 2.") },
    { id: 'maximilian', name: tt("Lorde Maximilian"), sides: ['maximilian'], pitch: tt("Derrube a criatura que carrega o Chisel. Você não cai abaixo de 1 de Vida.") },
  ],
  sides: [
    { id: 'invasores', name: tt("Invasores"), points: 120, pool: (c) => c.uid !== 801 && c.uid !== 802, must: 808, zone: [0, 0, 90, 10] },
    { id: 'maximilian', name: tt("Lorde Maximilian"), points: 90, fixed: [801, 802], excludeNames: /Create Spawn/i, zone: [0, 80, 90, 10] },
  ],
  notes: [
    tt("Os escombros são espalhados pelo app no centro da mesa; os que caem uns sobre os outros viram obstáculo de solo e de ar."),
    tt("O Chisel fica marcado na criatura que o equipou e não sai do jogo nem com a carta Desarmado."),
  ],
  setup(g, rng) {
    const base = scatter(rng, 8, [200, 200, 500, 500], 70);
    const tops = base.slice(0, 3).map((p) => ({ x: p.x + 18 * (rng() < 0.5 ? 1 : -1), y: p.y + 14 }));
    const both = new Set([0, 1, 2]);
    g.sc!.tokens = [
      ...base.map((p, i) => ({ id: i + 1, ...p, r: 15, kind: 'escombro', up: true, level: both.has(i) ? 'both' as const : 'ground' as const, label: tt("Escombro") })),
      ...tops.map((p, i) => ({ id: 20 + i, ...p, r: 15, kind: 'escombro', up: true, level: 'both' as const, label: tt("Escombro empilhado") })),
    ];
    const inv = unitsOfSide(g, 'invasores');
    const carrier = inv.find((u) => u.upgradeUids?.includes(808)) ?? inv[0];
    if (carrier) carrier.sc = { ...carrier.sc, chisel: true };
    const M = g.units.find(isMax);
    if (M) M.sc = { ...M.sc, floor: true };
    g.sc!.edges = (['N', 'S', 'E', 'W'] as const).map((e) => ({ edge: e, label: tt("Paredes do palácio"), tone: 'wall' }));
    settle(g);
  },
  hooks: {
    offBoard(g, u, p) {
      if (!isMax(u) || g.sc!.flags.passed) return 'defeat';
      g.sc!.flags.passed = true;
      const s = sizeOf(u), e = exitEdge(p), m = s / 2 + 8;
      const x = Math.max(m, Math.min(BOARD - m, p.x)), y = Math.max(m, Math.min(BOARD - m, p.y));
      const q = e === 'N' ? { x, y: BOARD - m } : e === 'S' ? { x, y: m } : e === 'W' ? { x: BOARD - m, y } : { x: m, y };
      g.poses[u.id] = { ...q, a: facingTo(q, CENTER) };
      u.tokens.exhausted = true;
      return 'reappear';
    },
    afterMove(g, u, path, rng) {
      return crossedTokens(g, u, path).map((t) => hitObstacle(g, u, t, false, rng, 'escombros'));
    },
    mods: (g, att, d, o) => throughMods(g, att, d, o, tt("escombro(s)")),
    actions(g, u) {
      const M = g.units.find(isMax);
      if (!u.sc?.chisel || !M || !M.alive || left(M) > 1) return [];
      const p = g.poses[u.id], q = g.poses[M.id];
      if (!p || !q || bandOf(baseDistance(p, sizeOf(u), q, sizeOf(M))) > 2 || !inArc(p, q, sizeOf(M), 'F')) return [];
      return [{ id: 'espada', label: tt("Mostrar a Espada a Maximilian"), desc: tt("Lorde Maximilian está com 1 de Vida, a alcance 2 e no seu arco frontal. Mostrar o Chisel cumpre o objetivo dos Invasores.") }];
    },
    doAction(g) { g.sc!.flags.shown = true; return tt("mostrou a Espada a Maximilian"); },
    aiAction(g, u) { return this.actions!(g, u).length ? this.doAction!(g, u, 'espada', Math.random) : null; },
    check(g) {
      if (g.sc!.flags.shown) return result(g, 'invasores', '1', tt("A Espada foi mostrada a Maximilian. Os Invasores vencem."));
      if (dead(g.units.find(isMax))) return { win: 'draw', text: tt("Lorde Maximilian saiu do palácio pela segunda vez e foi derrotado antes de ver a Espada. Ninguém cumpriu o objetivo; joguem de novo.") };
      const carrier = g.units.find((u) => u.sc?.chisel);
      if (!carrier || dead(carrier) || left(carrier) <= 0) return result(g, 'maximilian', '2', tt("O portador do Chisel caiu. Lorde Maximilian vence."));
      if (!unitsOfSide(g, 'invasores').some((u) => u.alive)) return result(g, 'maximilian', '2', tt("Os Invasores caíram. Lorde Maximilian vence."));
      return null;
    },
    plan(g, u): PlanHints {
      const s = sizeOf(u);
      if (sideOf(u) === 'maximilian') {
        const c = g.units.find((x) => x.sc?.chisel && x.alive);
        return c && g.poses[c.id] ? { score: (q) => near(q, s, g.poses[c.id], 1.2) } : {};
      }
      const M = g.units.find(isMax);
      if (u.sc?.chisel && M && left(M) <= 1 && g.poses[M.id]) {
        return { score: (q) => (inArc(q, g.poses[M.id], sizeOf(M), 'F') && bandOf(baseDistance(q, s, g.poses[M.id], sizeOf(M))) <= 2 ? 40 : near(q, s, g.poses[M.id], 3)) };
      }
      return {};
    },
  },
});

/* =====================================================================
   3.3 O toque do Alarme Terrível
   ===================================================================== */

const FORT = { x: 300, y: 600, w: 300, h: 300 };
const inFort = (p: Pt) => p.x > FORT.x && p.x < FORT.x + FORT.w && p.y > FORT.y && p.y < FORT.y + FORT.h;

def({
  slug: 'o-toque-do-alarme-terrivel',
  teams: [
    { id: 'bem', name: tt("Forças do Bem"), sides: ['bem'], pitch: tt("Nymmestra e Galadaeros seguram a fortaleza anã por 9 rodadas, até os reforços chegarem.") },
    { id: 'mal', name: tt("Forças do Mal"), sides: ['mal'], pitch: tt("Derrube uma torre ou junte 5 fichas atacando através de uma brecha na muralha.") },
  ],
  sides: [
    { id: 'bem', name: tt("Forças do Bem"), points: 100, fixed: [701, 105], zone: [36, 68, 18, 20] },
    { id: 'mal', name: tt("Forças do Mal"), points: 100, pool: (c) => c.alignment === 'Evil' || c.alignment === 'Neutral', zone: [0, 0, 90, 15] },
  ],
  notes: [
    tt("A fortaleza é desenhada com 7 peças de 6 cm: 2 torres, o portão e 4 muralhas (duas no norte e uma em cada lateral)."),
    tt("Toda criatura das Forças do Bem dentro da fortaleza conta como estando no telhado. Atacantes voadores dão +1 dado de defesa a ela; ataques à distância vindos do solo, +2."),
    tt("Depois da primeira brecha, cada ataque do Mal contra quem está no telhado vale 1 ficha de objetivo (2 se for de Cone ou Estouro)."),
  ],
  setup(g) {
    const parts: [string, Unit['obj'], number, number, number, number][] = [
      [tt("Torre NO"), 'tower', 330, 630, 3, 6], [tt("Muralha N1"), 'wall', 390, 630, 2, 5], [tt("Portão"), 'gate', 450, 630, 1, 4],
      [tt("Muralha N2"), 'wall', 510, 630, 2, 5], [tt("Torre NE"), 'tower', 570, 630, 3, 6],
      [tt("Muralha O"), 'wall', 330, 780, 2, 5], [tt("Muralha L"), 'wall', 570, 780, 2, 5],
    ];
    const side = g.sc!.me === 'bem' ? 'me' : 'ai';
    parts.forEach(([name, obj, x, y, fv, hp], i) => {
      const u = objUnit(`${side}f${i}`, side, name, { obj, fv, armor: fv, health: hp, noCrit: true, sizeMm: 60 });
      u.sc = { side: 'bem' };
      g.units.push(u);
      g.poses[u.id] = { x, y, a: 0 };
    });
    for (const u of unitsOfSide(g, 'bem').filter((x) => !x.obj)) { u.sc = { ...u.sc, roof: true }; if (!u.flyer) u.air = true; }
    g.sc!.count.time = 9; g.sc!.count.pts = 0;
    g.sc!.rects = [{ ...FORT, label: tt("Telhado da fortaleza"), tone: 'fort' }];
  },
  hooks: {
    solids(g, u) {
      if (sideOf(u) === 'bem' || flying(u)) return [];
      return [{ p: { x: FORT.x + FORT.w / 2, y: FORT.y + FORT.h / 2, a: 0 }, s: FORT.w, air: false }];
    },
    afterMove(g, u) {
      if (sideOf(u) !== 'bem') return [];
      const was = !!u.sc?.roof, now = inFort(g.poses[u.id]);
      u.sc = { ...u.sc, roof: now };
      if (!u.flyer) u.air = now;
      if (was && !now && !u.flyer) { u.tokens.exhausted = true; return [tt("desceu do telhado para o solo e recebe Exaustão")]; }
      return [];
    },
    mods(g, att, d) {
      if (!d.sc?.roof || att.sc?.roof || d.obj) return {};
      if (flying(att)) return { def: 1, notes: [tt("{0} está no telhado: +1 dado de defesa contra o atacante voador.", d.name)] };
      return { def: 2, notes: [tt("{0} está no telhado: +2 dados de defesa contra o ataque vindo do solo.", d.name)] };
    },
    afterHit(g, att, d, _n, _c, o) {
      const out: string[] = [];
      if (d.obj && left(d) <= 0 && !d.sc?.broken) {
        d.sc = { ...d.sc, broken: true };
        if (d.obj === 'tower') { g.sc!.flags.tower = true; out.push(tt("{0} desabou!", d.name)); }
        else { g.sc!.flags.breach = true; out.push(tt("{0} foi rompido: há uma brecha na fortaleza.", d.name)); }
      }
      const key = `${g.round}-${g.step}-${att.id}`;
      if (sideOf(att) === 'mal' && g.sc!.flags.breach && d.sc?.roof && g.sc!.flags.ptsKey !== key) {
        g.sc!.flags.ptsKey = key;
        const n = o.area === 'Cone' || o.area === 'Burst' ? 2 : 1;
        g.sc!.count.pts = (g.sc!.count.pts ?? 0) + n;
        out.push(tt("Ataque através da brecha: as Forças do Mal ganham {0} ficha(s) de objetivo ({1} de 5).", n, g.sc!.count.pts));
      }
      return out;
    },
    endPhase(g) {
      g.sc!.count.time = Math.max(0, (g.sc!.count.time ?? 9) - 1);
      return [tt("O tempo passa: {0}", g.sc!.count.time === 0 ? tt("a nona ficha de aventura sai do jogo. Os reforços de Lua Prateada chegaram.") : tt("restam {0} ficha(s) de aventura.", g.sc!.count.time))];
    },
    check(g) {
      if (g.sc!.flags.tower) return result(g, 'mal', '1', tt("Uma torre desabou. As Forças do Mal vencem."));
      if ((g.sc!.count.pts ?? 0) >= 5) return result(g, 'mal', '1', tt("As Forças do Mal juntaram 5 fichas de objetivo pela brecha."));
      if ((g.sc!.count.time ?? 9) <= 0) return result(g, 'bem', '2', tt("Nymmestra e Galadaeros seguraram a fortaleza até os reforços chegarem."));
      if (!unitsOfSide(g, 'mal').some((u) => u.alive)) return result(g, 'bem', '2', tt("As Forças do Mal foram destruídas."));
      return null;
    },
    plan(g, u): PlanHints {
      if (sideOf(u) !== 'bem') return {};
      const s = sizeOf(u);
      return { score: (q) => (inFort(q) && q.x > FORT.x + s / 2 && q.x < FORT.x + FORT.w - s / 2 && q.y > FORT.y + 40 ? 6 : -12) };
    },
  },
});

/* =====================================================================
   3.4 Caçada grossa
   ===================================================================== */

const isHorn = (u: Unit) => u.uid === 301;

def({
  slug: 'cacada-grossa',
  teams: [
    { id: 'horn', name: tt("Jarl Hörn"), sides: ['horn'], pitch: tt("O gigante conhece a montanha: passa pelos picos e faz manobras vermelhas perto deles.") },
    { id: 'cacados', name: tt("Os Caçados"), sides: ['cacados'], pitch: tt("Derrube o gigante numa passagem cheia de picos e ventania.") },
  ],
  sides: [
    { id: 'horn', name: tt("Jarl Hörn"), points: 52, fixed: [301], zone: [0, 75, 90, 15] },
    { id: 'cacados', name: tt("Os Caçados"), points: 65, pool: (c) => !c.unique, zone: [0, 0, 90, 15] },
  ],
  notes: [
    tt("Os 5 picos são espalhados pelo app: 3 na metade sul e 2 na metade norte, a 23 cm uns dos outros."),
    tt("No vento dos picos, o app rola o vento como se a criatura ficasse no ar. Depois disso ela pode pousar ou dar rasante normalmente, menos decolar a Alcance 1 de um pico."),
  ],
  setup(g, rng) {
    const south = scatter(rng, 3, [120, 480, 660, 300], 230);
    const north = scatter(rng, 2, [120, 120, 660, 300], 230, south, 230);
    g.sc!.tokens = [...south, ...north].map((p, i) => ({ id: i + 1, ...p, r: 20, kind: 'pico', up: true, level: 'both' as const, label: tt("Pico") }));
    settle(g);
  },
  hooks: {
    afterMove(g, u, path, rng) {
      const out = isHorn(u) ? [] : crossedTokens(g, u, path).map((t) => hitObstacle(g, u, t, false, rng, tt("um pico")));
      const m = u.plan ?? g.myPlans[u.id];
      if (flying(u) && m && m.color !== 'g' && live(g).some((t) => toTok(g, u, t) <= RANGE_BAND)) {
        const f = aiDefenseRoll(1, 1, {}, rng).roll[0];
        if (f === 'blank') { u.tokens.exhausted = true; out.push(tt("o vento do pico pegou: rolou branco e recebe Exaustão")); }
        else out.push(tt("enfrentou o vento do pico e se manteve no ar"));
      }
      return out;
    },
    allow(g, u, m) {
      if (isHorn(u) || m.color !== 'r') return true;
      return !live(g).some((t) => toTok(g, u, t) <= RANGE_BAND);
    },
    altitude: (g, u, c) => c !== 'takeoff' || isHorn(u) || !live(g).some((t) => toTok(g, u, t) <= RANGE_BAND),
    mods: (g, att, d, o) => throughMods(g, att, d, o, tt("pico(s)")),
    check(g, final) {
      const h = creaturesOf(g, 'me').some((u) => u.alive), a = creaturesOf(g, 'ai').some((u) => u.alive);
      if (!final && h && a) return null;
      if (!h && !a) return { win: 'draw', text: tt("Os dois lados caíram na montanha.") };
      const winTeam = h ? g.sc!.me : g.sc!.ai;
      return winTeam === 'horn' ? result(g, 'horn', '1', tt("Jarl Hörn derrotou os caçados.")) : result(g, 'cacados', '2', tt("Os Caçados derrubaram o gigante."));
    },
  },
});

/* =====================================================================
   3.5 Proteja o protótipo
   ===================================================================== */

def({
  slug: 'proteja-o-prototipo',
  teams: [
    { id: 'calamity', name: tt("Calamity"), sides: ['calamity'], pitch: tt("A balista protótipo e 6 balistas de treino contra o dragão vermelho. Basta derrubar Balagos.") },
    { id: 'balagos', name: tt("Balagos"), sides: ['balagos'], pitch: tt("Destrua Calamity e todas as balistas de treino.") },
  ],
  sides: [
    { id: 'calamity', name: tt("Calamity"), points: 50, fixed: [201], zone: [0, 70, 90, 20] },
    { id: 'balagos', name: tt("Balagos"), points: 80, fixed: [101], pool: (c) => !c.unique && c.alignment === 'Evil' && !/Dragon/.test((c.identifiers ?? []).join(' ')), zone: [0, 0, 90, 12] },
  ],
  notes: [tt("As 6 balistas de treino ficam numa linha a 30 cm da borda sul, com espaçamento igual.")],
  setup(g) {
    const side = g.sc!.me === 'calamity' ? 'me' : 'ai';
    [80, 200, 320, 580, 700, 820].forEach((x, i) => {
      const u = objUnit(`${side}b${i}`, side, tt("Balista de treino {0}", i + 1), {
        obj: 'ballista', health: 3, attack: 3, armor: 0, agility: 0,
        attacks: [{ type: 'Ranged', range: 3, description: tt("Seta de treino"), arc: '360' }] as Unit['attacks'],
      });
      u.sc = { side: 'calamity' };
      g.units.push(u);
      g.poses[u.id] = { x, y: 600, a: side === 'me' ? 0 : 180 };
    });
    settle(g);
  },
  hooks: {
    combatLast: (u) => u.obj === 'ballista',
    mods(_g, att, d) {
      const out: { atk?: number; notes?: string[]; critsFaceDown?: boolean } = {};
      if (d.obj === 'ballista') { out.atk = 1; out.notes = [tt("A balista não se move: +1 dado de ataque.")]; }
      if (att.obj === 'ballista') out.critsFaceDown = true;
      return out;
    },
    check(g) {
      const B = firstOf(g, 'balagos'), cal = unitsOfSide(g, 'calamity');
      const bDown = dead(B), cDown = cal.every((u) => dead(u));
      if (bDown && cDown) return { win: 'draw', text: tt("Os dois objetivos foram cumpridos ao mesmo tempo. Joguem de novo.") };
      if (bDown) return result(g, 'calamity', '1', tt("Balagos chegou a 0 de Vida e fugiu com os lacaios."));
      if (cDown) return result(g, 'balagos', '2', tt("Calamity e todas as balistas foram destruídas."));
      return null;
    },
  },
});

/* =====================================================================
   3.6 Batalha ladeira acima
   ===================================================================== */

const isWarband = (u: Unit) => u.uid >= 501 && u.uid <= 506;
const wagonOf = (g: Game) => g.units.find((u) => u.obj === 'wagon');

function pushWagon(g: Game, w: Unit, dist: number, dir: 1 | -1) {
  const p = g.poses[w.id], f = fwd(p.a), s = sizeOf(w);
  let moved = 0;
  for (let d = 5; d <= dist; d += 5) {
    const q = { x: p.x + f.x * d * dir, y: p.y + f.y * d * dir, a: p.a };
    if (g.units.some((o) => o.id !== w.id && o.alive && g.poses[o.id] && !flying(o) && baseDistance(q, s, g.poses[o.id], sizeOf(o)) === 0)) break;
    moved = d;
    if (offBoard(q, s)) { g.sc!.flags.wagonOut = q.y < BOARD / 2 ? 'N' : 'S'; g.poses[w.id] = q; return d; }
  }
  g.poses[w.id] = { x: p.x + f.x * moved * dir, y: p.y + f.y * moved * dir, a: p.a };
  return moved;
}

def({
  slug: 'batalha-ladeira-acima',
  teams: [
    { id: 'transportadores', name: tt("Transportadores"), sides: ['transportadores'], pitch: tt("Empurre a carroça blindada ladeira acima até passar da borda sul.") },
    { id: 'salteadores', name: tt("Salteadores"), sides: ['salteadores'], pitch: tt("Pare a carroça: destrua, imobilize ou jogue ela de volta pela borda norte.") },
  ],
  sides: [
    { id: 'transportadores', name: tt("Transportadores"), points: 120, fixed: [503], pool: (c) => !isWarbandData(c), zone: [0, 0, 90, 10], zoneFor: (c) => (isWarbandData(c) ? [0, 10, 90, 20] : null) },
    { id: 'salteadores', name: tt("Salteadores"), points: 80, pool: (c) => !isWarbandData(c), zone: [0, 78, 90, 12] },
  ],
  notes: [
    tt("A carroça é desenhada como um quadrado de 7 cm."),
    tt("Empurrar a carroça aparece como ataque para criaturas no solo com ataque corpo a corpo, encostadas nela e com ela no arco frontal."),
    tt("A cobertura da carroça vale quando a linha entre o centro do atacante e o do alvo passa por ela."),
  ],
  setup(g) {
    const side = g.sc!.me === 'transportadores' ? 'me' : 'ai';
    const w = objUnit(`${side}w0`, side, tt("Carroça blindada"), { obj: 'wagon', fv: 2, armor: 2, health: 6, noCrit: true, sizeMm: 70 });
    w.sc = { side: 'transportadores' };
    g.units.push(w);
    g.poses[w.id] = { x: BOARD / 2, y: 230 + 35, a: 180 };
    settle(g);
  },
  hooks: {
    mods(g, att, d) {
      const w = wagonOf(g);
      if (!w || !w.alive || d.id === w.id || att.id === w.id) return {};
      const a = g.poses[att.id], b = g.poses[d.id], c = g.poses[w.id];
      if (!a || !b || !c || segPt(a, b, c) > 35) return {};
      const n = flying(att) ? 1 : 2;
      return { def: n, notes: [tt("A carroça cobre {0}: +{1} dado(s) de defesa.", d.name, n)] };
    },
    actions(g, u) {
      const w = wagonOf(g);
      if (!isWarband(u) || !w || !w.alive || w.dmg + w.crit <= 0 || w.dmg + w.crit >= 6) return [];
      if (baseDistance(g.poses[u.id], sizeOf(u), g.poses[w.id], sizeOf(w)) > RANGE_BAND) return [];
      return [{ id: 'consertar', label: tt("Consertar a carroça"), desc: tt("Tira 1 ficha de dano estrutural da carroça.") }];
    },
    doAction(g) {
      const w = wagonOf(g)!;
      if (w.dmg > 0) w.dmg -= 1; else w.crit = Math.max(0, w.crit - 1);
      return tt("consertou a carroça ({0} de 6)", left(w));
    },
    aiAction(g, u) { return this.actions!(g, u).length ? this.doAction!(g, u, 'consertar', Math.random) : null; },
    extraAttacks(g, u) {
      const w = wagonOf(g);
      if (!w || !w.alive || u.obj || flying(u) || u.sc?.atkRound === g.round || !u.attacks.some((a) => a.type === 'Melee')) return [];
      if (w.dmg + w.crit >= 3) return [];
      const p = g.poses[u.id], q = g.poses[w.id];
      if (!p || !q || baseDistance(p, sizeOf(u), q, sizeOf(w)) > RANGE_BAND || !inArc(p, q, sizeOf(w), 'F')) return [];
      const n = effAttack(u);
      const opt = (dir: 1 | -1): AttackOption => ({
        key: `push${dir}`, label: dir === 1 ? tt("Empurrar a carroça para a frente (sul)") : tt("Empurrar a carroça para trás (norte)"),
        sub: tt("{0} dados · cada acerto ou crítico anda 1 no gabarito de reta", n), dice: n, fixed: 0, penetrates: false, element: null, area: null,
        effectOnly: false, targets: [w], ranges: { [w.id]: 1 }, kind: 'Melee', primary: false, sc: `push:${dir}`,
      });
      return [opt(1), opt(-1)];
    },
    aiExtra(g, u) {
      const o = this.extraAttacks!(g, u);
      if (!o.length) return null;
      return o.find((x) => x.sc === (sideOf(u) === 'transportadores' ? 'push:1' : 'push:-1')) ?? null;
    },
    resolveExtra(g, u, o, rng) {
      const w = wagonOf(g)!;
      const dir = o.sc === 'push:1' ? 1 : -1;
      const r = aiAttackRoll(o.dice, u.tokens, rng);
      if (r.usedTarget) u.tokens.target = false;
      if (r.usedConcentrate) u.tokens.concentrate = false;
      u.sc = { ...u.sc, atkRound: g.round };
      const n = r.final.filter((f) => f === 'hit' || f === 'crit').length;
      const moved = n ? pushWagon(g, w, n * 40, dir) : 0;
      const where = g.sc!.flags.wagonOut ? tt(" e saiu pela borda {0}", g.sc!.flags.wagonOut === 'S' ? 'sul' : 'norte') : '';
      const text = n ? tt("A carroça andou {0} cm {1}{2}{3}.", (moved / 10).toFixed(0), dir === 1 ? tt("para o sul") : tt("para o norte"), moved < n * 40 && !where ? tt(", até encostar numa base") : '', where) : tt("Nenhum acerto: a carroça não se mexeu.");
      g.log.push(tt("{0} empurrou a carroça: {1}", u.name, text));
      scCheck(g);
      return { attacker: u.name, side: u.side, weapon: o.label, drawn: [], text, hits: [{ target: w.name, first: r.notes.length ? r.first : [], atk: r.final, def: [], dodges: 0, normal: 0, crit: 0, blocked: 0, cancelled: 0, notes: [...r.notes, tt("{0} acerto(s): gabarito de reta {1}.", n, n)], effect: text }] };
    },
    check(g) {
      const w = wagonOf(g)!;
      const trans = unitsOfSide(g, 'transportadores').filter((u) => !u.obj), salt = unitsOfSide(g, 'salteadores');
      const wb = trans.find(isWarband);
      const broken = left(w) <= 0, stuck = left(w) <= 3;
      const saltGone = salt.every((u) => dead(u));
      if (broken && saltGone) return { win: 'draw', text: tt("A carroça desmontou no mesmo turno em que os Salteadores caíram. Joguem de novo.") };
      if (g.sc!.flags.wagonOut === 'S') return result(g, 'transportadores', '2', tt("A carroça passou da borda dos Salteadores. Os Transportadores vencem."));
      if (g.sc!.flags.wagonOut === 'N') return result(g, 'salteadores', '1', tt("A carroça rolou de volta pela borda norte. Os Salteadores vencem."));
      if (broken) return result(g, 'salteadores', '1', tt("A carroça desmontou. Os Salteadores vencem."));
      if (trans.every((u) => dead(u))) return result(g, 'salteadores', '1', tt("Os Transportadores foram eliminados."));
      if (dead(wb) && stuck) return result(g, 'salteadores', '1', tt("O Zhentarim Warband caiu e a carroça está imóvel."));
      if (saltGone) return result(g, 'transportadores', '2', tt("Os Salteadores foram eliminados."));
      return null;
    },
    plan(g, u): PlanHints {
      const w = wagonOf(g);
      if (!w || !w.alive || flying(u) || !u.attacks.some((a) => a.type === 'Melee') || left(w) <= 3) return {};
      const q0 = g.poses[w.id], f = fwd(q0.a), s = sizeOf(u);
      const dir = sideOf(u) === 'transportadores' ? -1 : 1; // fica atrás da carroça para empurrar para a frente
      const spot = { x: q0.x + f.x * dir * (35 + s / 2 + 10), y: q0.y + f.y * dir * (35 + s / 2 + 10) };
      if (sideOf(u) === 'salteadores' && unitsOfSide(g, 'salteadores').filter((x) => x.alive).length > 1 && u.level > 3) return {};
      return { score: (q) => near(q, s, spot, 2.5) + (inArc(q, q0, 70, 'F') ? 3 : 0) };
    },
  },
});

function isWarbandData(c: CreatureData) { return c.uid >= 501 && c.uid <= 506; }

/* =====================================================================
   3.7 Atrás das linhas inimigas
   ===================================================================== */

const isHarper = (u: Unit) => u.uid >= 601 && u.uid <= 606;
const isHarperData = (c: CreatureData) => c.uid >= 601 && c.uid <= 606;

def({
  slug: 'atras-das-linhas-inimigas',
  teams: [
    { id: 'elfos', name: tt("Elfos"), sides: ['elfos'], pitch: tt("Leve a tropa da Legião Harpista do sul até sair pela borda norte, atravessando o acampamento inimigo.") },
    { id: 'inimigo', name: tt("Inimigo"), sides: ['inimigo'], pitch: tt("Ache e destrua a tropa escondida antes que ela escape pelo norte.") },
  ],
  sides: [
    { id: 'elfos', name: tt("Elfos"), points: 120, fixed: [602], pool: (c) => !isHarperData(c) && c.alignment !== 'Evil', zone: [0, 0, 90, 15], zoneFor: (c) => (isHarperData(c) ? [0, 75, 90, 15] : null) },
    { id: 'inimigo', name: tt("Inimigo"), points: 120, pool: (c) => !isHarperData(c), zone: [0, 37.5, 90, 15] },
  ],
  notes: [tt("A tropa conta como cruzando a linha do meio quando o centro da base passa da metade da mesa.")],
  setup(g) {
    for (const u of g.units) if (isHarper(u)) u.sc = { ...u.sc, troop: true };
    g.sc!.rects = [{ x: 0, y: BOARD / 2 - 1, w: BOARD, h: 2, label: tt("Linha do meio"), tone: 'line' }];
    g.sc!.edges = [{ edge: 'N', label: tt("Saída da tropa"), tone: 'exit' }];
    settle(g);
  },
  hooks: {
    targetable(g, att, d) {
      if (!d.sc?.troop || g.sc!.flags.revealed || sideOf(att) !== 'inimigo') return true;
      const allies = unitsOfSide(g, 'elfos').filter((u) => !u.sc?.troop);
      if (allies.length && allies.every((u) => dead(u))) { g.sc!.flags.revealed = true; return true; }
      return false;
    },
    offBoard(g, u, p) {
      if (u.sc?.troop && exitEdge(p) === 'N') { g.sc!.flags.out = true; return 'escape'; }
      return 'defeat';
    },
    afterMove(g, u) {
      if (u.sc?.troop && !g.sc!.flags.revealed && g.poses[u.id].y < BOARD / 2) { g.sc!.flags.revealed = true; return [tt("cruzou a linha do meio: o Inimigo vê a tropa")] ; }
      return [];
    },
    mods(g, att) {
      if (att.sc?.troop && !g.sc!.flags.revealed) { g.sc!.flags.revealed = true; return { notes: [tt("A tropa atacou e se revelou: o Inimigo agora pode atacá-la.")] }; }
      return {};
    },
    check(g) {
      if (g.sc!.flags.out) return result(g, 'elfos', '1', tt("A tropa da Legião Harpista saiu pela borda norte com a mensagem."));
      const troop = g.units.filter((u) => u.sc?.troop);
      if (troop.length && troop.every((u) => dead(u))) {
        return unitsOfSide(g, 'inimigo').some((u) => u.alive) ? result(g, 'inimigo', '2', tt("A tropa da Legião Harpista caiu. O Inimigo vence."))
          : { win: 'draw', text: tt("Ninguém cumpriu o objetivo. Joguem de novo.") };
      }
      return null;
    },
    plan(g, u): PlanHints {
      const s = sizeOf(u);
      if (u.sc?.troop) return { offOk: true, score: (q, _m, off) => (off ? (exitEdge(q) === 'N' ? 3000 : -2000) : ((BOARD - q.y) / RANGE_BAND) * 2.5) };
      if (sideOf(u) === 'inimigo' && g.sc!.flags.revealed) {
        const t = g.units.find((x) => x.sc?.troop && x.alive && g.poses[x.id]);
        return t ? { score: (q) => near(q, s, g.poses[t.id], 1.2) } : {};
      }
      return {};
    },
  },
});

/* ---------- utilidades comuns das Ondas 2 a 6 ---------- */

/** Vitória por eliminação: vence quem ainda tem criaturas (peças do cenário não contam). */
function elimination(g: Game, final: boolean, outs: Record<string, [string, string]>): ScResult | null {
  const me = creaturesOf(g, 'me').some((u) => u.alive || u.escaped), ai = creaturesOf(g, 'ai').some((u) => u.alive || u.escaped);
  if (!final && me && ai) return null;
  if (!me && !ai) return { win: 'draw', text: tt("Os dois lados foram eliminados no mesmo turno. Joguem de novo.") };
  const team = me ? g.sc!.me : g.sc!.ai;
  const [id, text] = outs[team];
  return result(g, team, id, text);
}

/** Cantos da base na mesa: frente-esquerda, frente-direita, trás-direita, trás-esquerda. */
function corners(p: Pose, s: number): Pt[] {
  const f = fwd(p.a), r = { x: -f.y, y: f.x }, h = s / 2;
  return [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => ({ x: p.x + f.x * h * a + r.x * h * b, y: p.y + f.y * h * a + r.y * h * b }));
}
const inRect = (q: Pt, r: { x: number; y: number; w: number; h: number }) => q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y && q.y <= r.y + r.h;
/** Flanco esquerdo ou direito inteiro dentro de uma área retangular. */
function flankIn(p: Pose, s: number, r: { x: number; y: number; w: number; h: number }) {
  const c = corners(p, s).map((q) => inRect(q, r));
  return (c[0] && c[3]) || (c[1] && c[2]);
}

const SHADOW = new Set([1101, 1102, 5701, 6001]);
const isShadow = (u: Unit) => SHADOW.has(u.uid);
const highest = (g: Game, side: 'me' | 'ai') => Math.max(0, ...creaturesOf(g, side).filter((u) => u.alive).map((u) => u.level));

/* =====================================================================
   4.1 O abismo uivante
   ===================================================================== */

const CHASM = { x: 360, y: 360, w: 180, h: 180 };
const isAarakocra = (u: Unit) => u.uid >= 1001 && u.uid <= 1012;
const isSquadronData = (c: CreatureData) => c.uid >= 1007 && c.uid <= 1012;
const toChasm = (p: Pose, s: number) => baseDistance(p, s, { x: 450, y: 450, a: 0 }, CHASM.w);

def({
  slug: 'o-abismo-uivante',
  teams: [
    { id: 'parlamentares', name: tt("Força parlamentar"), sides: ['parlamentares'], pitch: tt("A tropa Aarakocra guarda a Chave na beira do abismo. Elimine o Culto sem perder a tropa.") },
    { id: 'culto', name: tt("Força do Culto"), sides: ['culto'], pitch: tt("Derrube a tropa Aarakocra. O vento do abismo atrapalha quem voa, menos os aarakocras.") },
  ],
  sides: [
    { id: 'parlamentares', name: tt("Força parlamentar"), points: 120, fixed: [1009], pool: (c) => !isSquadronData(c) && c.alignment !== 'Evil', zone: [0, 0, 90, 10] },
    { id: 'culto', name: tt("Força do Culto"), points: 120, pool: (c) => !(c.uid >= 1001 && c.uid <= 1012) && c.alignment !== 'Good', zone: [0, 80, 90, 10] },
  ],
  notes: [
    tt("O abismo tem 18 cm no centro. Cair nele vale quando o flanco esquerdo ou direito inteiro da base termina dentro dele."),
    tt("A distância da tropa ao abismo é medida da base inteira, não só do soldado da ponta, e passa a valer a partir da Fase Final da rodada 2, para dar tempo de a tropa sair da área inicial."),
  ],
  setup(g) {
    g.sc!.rects = [{ ...CHASM, label: tt("Abismo"), tone: 'chasm' }];
  },
  hooks: {
    afterMove(g, u) {
      const out: string[] = [];
      const p = g.poses[u.id], s = sizeOf(u), inside = flankIn(p, s, CHASM);
      if (!flying(u) && inside) { u.dmg = u.health + 9; u.alive = false; out.push(tt("caiu no abismo e foi derrotada")); return out; }
      if (flying(u) && !isAarakocra(u)) {
        u.noActionRound = true; out.push(tt("o vento do abismo impede a ação de quem está no ar"));
        if (inside) { u.tokens.exhausted = true; out.push(tt("voou por cima do abismo e recebe Exaustão")); }
      }
      return out;
    },
    endPhase(g) {
      const out: string[] = [];
      if (g.round < 2) return out;
      for (const u of g.units.filter((x) => x.alive && isAarakocra(x) && sideOf(x) === 'parlamentares')) {
        if (bandOf(toChasm(g.poses[u.id], sizeOf(u))) > 3) { u.alive = false; out.push(tt("{0} se afastou demais do abismo e perdeu o controle dele: está derrotada.", u.name)); }
      }
      return out;
    },
    check(g) {
      const tropa = unitsOfSide(g, 'parlamentares').filter(isAarakocra);
      const tDown = tropa.every((u) => dead(u)), cDown = unitsOfSide(g, 'culto').every((u) => dead(u));
      if (tDown && cDown) return { win: 'draw', text: tt("Os dois objetivos foram cumpridos ao mesmo tempo. Joguem de novo.") };
      if (tDown) return result(g, 'culto', '2', tt("A tropa Aarakocra caiu. O Culto toma a Chave."));
      if (cDown) return result(g, 'parlamentares', '1', tt("A Força do Culto foi eliminada."));
      return null;
    },
    plan(g, u): PlanHints {
      const s = sizeOf(u);
      if (isAarakocra(u) && sideOf(u) === 'parlamentares') return { score: (q) => (bandOf(toChasm(q, s)) > 2 ? -25 : 0) };
      if (!flying(u)) return { score: (q) => (flankIn(q, s, CHASM) ? -2000 : 0) };
      return { score: (q) => (flankIn(q, s, CHASM) && !isAarakocra(u) ? -6 : 0) };
    },
  },
});

/* =====================================================================
   4.2 Uma noite de sombras
   ===================================================================== */

const FIRE = { x: 450, y: 600 };
/** Com qualquer parte a alcance 2 do clarão (que já é o alcance 2 em volta da fogueira). */
const lit = (g: Game, u: Unit) => !!g.poses[u.id] && toPt(g.poses[u.id], sizeOf(u), FIRE) <= RANGE_BAND * 4;

def({
  slug: 'uma-noite-de-sombras',
  teams: [
    { id: 'umberlis', name: tt("Umberlis"), sides: ['umberlis'], pitch: tt("Ataque o acampamento no escuro e deixe só um sobrevivente, ferido, para interrogar.") },
    { id: 'campistas', name: tt("Campistas"), sides: ['campistas'], pitch: tt("Sobreviva ao ataque surpresa e derrube o dragão de sombras perto da fogueira.") },
  ],
  sides: [
    { id: 'umberlis', name: tt("Umberlis"), points: 60, fixed: [1101], zone: [0, 0, 90, 15] },
    { id: 'campistas', name: tt("Campistas"), points: 80, pool: (c) => !c.flyer, zone: [32, 47, 26, 26] },
  ],
  notes: [
    tt("Fica no escuro a criatura que está a mais de alcance 4 da fogueira (alcance 2 do clarão, que já ocupa o alcance 2 em volta dela)."),
    tt("Feitiços de Escuridão ainda não mudam a luz da fogueira."),
    tt("Na rodada 1 os Campistas não planejam, não se movem, não fazem ação e não atacam."),
  ],
  setup(g) {
    g.sc!.tokens = [{ id: 1, x: FIRE.x, y: FIRE.y, r: 12, kind: 'fogueira', up: true, label: tt("Fogueira") }];
    g.sc!.rects = [{ x: FIRE.x - 300, y: FIRE.y - 300, w: 600, h: 600, label: tt("Luz da fogueira"), tone: 'light' }];
    for (const u of unitsOfSide(g, 'campistas')) u.frozenRound = 1;
    settle(g);
  },
  hooks: {
    mods(g, _att, d) {
      return isShadow(d) && !lit(g, d) ? { eyeToDodge: 1 } : {};
    },
    check(g) {
      const U = firstOf(g, 'umberlis'), camp = unitsOfSide(g, 'campistas');
      if (dead(U)) return result(g, 'campistas', '1', tt("Os Campistas eliminaram Umberlis."));
      const live = camp.filter((u) => u.alive);
      if (!live.length) return result(g, 'umberlis', '3', tt("Umberlis eliminou todos os Campistas e ficou sem ninguém para interrogar. Vitória parcial."));
      if (live.length === 1 && camp.length > 1 && left(live[0]) <= 2) return result(g, 'umberlis', '2', tt("Sobrou só {0}, com {1} de Vida. Umberlis tem um prisioneiro para interrogar.", live[0].name, left(live[0])));
      return null;
    },
    plan(g, u): PlanHints {
      if (!isShadow(u)) return {};
      const s = sizeOf(u);
      return { score: (q) => (toPt(q, s, FIRE) > RANGE_BAND * 4 ? 3 : 0) };
    },
  },
});

/* =====================================================================
   4.3 Os olhos sempre atentos
   ===================================================================== */

const tentOf = (g: Game, side: string) => g.units.find((u) => u.obj === 'tent' && sideOf(u) === side);

def({
  slug: 'os-olhos-sempre-atentos',
  teams: [
    { id: 'sarpiel', name: tt("Força de Sarpiel"), sides: ['sarpiel'], pitch: tt("O anjo guardião e os aliados Bons e Neutros contra o Culto, aos pés da estátua.") },
    { id: 'culto', name: tt("Força do Culto"), sides: ['culto'], pitch: tt("Criaturas Malignas e Neutras contra o anjo que atrapalhou a obra.") },
  ],
  sides: [
    { id: 'sarpiel', name: tt("Força de Sarpiel"), points: 150, fixed: [1201], pool: (c) => c.uid !== 1201 && c.alignment !== 'Evil', zone: [0, 0, 90, 15] },
    { id: 'culto', name: tt("Força do Culto"), points: 150, pool: (c) => c.alignment !== 'Good', zone: [0, 75, 90, 15] },
  ],
  notes: [
    tt("As barracas são peças de 5 cm. Para o lado adversário elas param o movimento no solo como uma base; o próprio lado passa por elas."),
    tt("Atacar através da barraca adversária dá +1 dado de defesa ao alvo."),
  ],
  setup(g) {
    for (const [side, y] of [['sarpiel', 275], ['culto', 625]] as const) {
      const team = g.sc!.me === side ? 'me' : 'ai';
      const t = objUnit(`${team}t0`, team, side === 'sarpiel' ? tt("Barraca de Sarpiel") : tt("Barraca do Culto"), { obj: 'tent', health: 3, noCrit: true, sizeMm: 50 });
      t.sc = { side };
      g.units.push(t);
      g.poses[t.id] = { x: 450, y, a: side === 'sarpiel' ? 180 : 0 };
    }
    settle(g);
  },
  hooks: {
    mods(g, att, d, o) {
      const out: { atk?: number; def?: number; notes: string[] } = { notes: [] };
      if (!d.obj && d.level === highest(g, d.side)) { out.atk = 1; out.notes.push(tt("Bravura: {0} é a criatura de Nível mais alto do lado dela, +1 dado de ataque.", d.name)); }
      const tent = g.units.find((u) => u.obj === 'tent' && u.alive && u.side !== att.side);
      if (tent && !o.area && d.id !== tent.id && segPt(g.poses[att.id], g.poses[d.id], g.poses[tent.id]) <= 25) { out.def = 1; out.notes.push(tt("O ataque passa pela barraca adversária: +1 dado de defesa.")); }
      return out;
    },
    actions(g, u) {
      const t = tentOf(g, sideOf(u));
      if (!t || !t.alive || u.obj || u.dmg <= 0 || baseDistance(g.poses[u.id], sizeOf(u), g.poses[t.id], sizeOf(t)) > RANGE_BAND) return [];
      return [{ id: 'descansar', label: tt("Descansar na barraca"), desc: tt("Remove 1 Carta de Dano virada para baixo. A criatura não ataca nesta rodada.") }];
    },
    doAction(g, u) { u.dmg -= 1; u.sc = { ...u.sc, atkRound: g.round }; return tt("descansou na barraca e tirou 1 carta de dano virada para baixo"); },
    aiAction(g, u) { return this.actions!(g, u).length && left(u) <= 2 ? this.doAction!(g, u, 'descansar', Math.random) : null; },
    check: (g, final) => elimination(g, final, { sarpiel: ['1', tt("A Força de Sarpiel eliminou o Culto.")], culto: ['2', tt("A Força do Culto eliminou os defensores do anjo.")] }),
  },
});

/* =====================================================================
   5.1 Um erro fatal
   ===================================================================== */

const isBlackthorn = (u: Unit) => u.uid === 1901;

def({
  slug: 'um-erro-fatal',
  teams: [
    { id: 'busca', name: tt("Grupo de busca"), sides: ['busca'], pitch: tt("Ache o corpo na caverna escura e saia com ele pela borda sul, ou derrube a serpe.") },
    { id: 'blackthorn', name: tt("Blackthorn"), sides: ['blackthorn'], pitch: tt("A serpe conhece a caverna e atravessa as colunas. Elimine o Grupo de busca.") },
  ],
  sides: [
    { id: 'blackthorn', name: tt("Blackthorn"), points: 50, fixed: [1901], zone: [0, 0, 90, 10] },
    { id: 'busca', name: tt("Grupo de busca"), points: 60, pool: (c) => c.uid !== 1901, zone: [0, 78, 90, 12] },
  ],
  notes: [
    tt("As 10 colunas e o corpo ficam onde o mapa do livreto sugere; Blackthorn não escolhe outra distribuição."),
    tt("Na caverna escura, criaturas com Sombra convertem 1 olho em esquiva ao se defender."),
    tt("Blackthorn ignora as colunas no movimento, mas não gira a base ao terminar sobre uma delas."),
  ],
  setup(g) {
    const cols: [number, number][] = [[30, 6], [68, 12], [8, 25], [36, 29], [77, 31], [20, 42], [60, 41], [11, 70], [45, 71], [81, 71]];
    g.sc!.tokens = [
      ...cols.map(([x, y], i) => ({ id: i + 1, x: cm(x), y: cm(y), r: 20, kind: 'coluna', up: true, level: 'both' as const, label: tt("Coluna") })),
      { id: 50, x: 200, y: 180, r: 14, kind: 'corpo', up: true, label: tt("Corpo") },
    ];
    g.sc!.edges = [{ edge: 'N', label: tt("Parede da caverna"), tone: 'wall' }, { edge: 'E', label: tt("Parede da caverna"), tone: 'wall' }, { edge: 'W', label: tt("Parede da caverna"), tone: 'wall' }, { edge: 'S', label: tt("Saída"), tone: 'exit' }];
    for (const u of g.units) if (u.uid === 801 || u.uid === 802) u.sc = { ...u.sc, incorporeal: true };
    settle(g);
  },
  hooks: {
    offBoard(g, u, p) {
      if (exitEdge(p) !== 'S') return u.sc?.incorporeal ? 'defeat' : 'recoil';
      if (u.carry?.length) { g.sc!.flags.out = true; return 'escape'; }
      return 'defeat';
    },
    afterMove(g, u, path, rng) {
      return isBlackthorn(u) ? [] : crossedTokens(g, u, path, (t) => t.kind !== 'coluna').map((t) => hitObstacle(g, u, t, false, rng, tt("uma coluna")));
    },
    mods(g, att, d, o) {
      return { ...throughMods(g, att, d, o, tt("coluna(s)"), (t) => t.kind !== 'coluna'), ...(isShadow(d) ? { eyeToDodge: 1 } : {}) };
    },
    actions(g, u) {
      const b = live(g).find((t) => t.kind === 'corpo');
      if (sideOf(u) !== 'busca' || !b || toTok(g, u, b) > RANGE_BAND) return [];
      return [{ id: 'corpo', label: tt("Pegar o corpo"), desc: tt("Põe a ficha de corpo na carta da criatura. Saindo pela borda sul com ela, o Grupo de busca vence.") }];
    },
    doAction(g, u) { live(g).find((t) => t.kind === 'corpo')!.gone = true; u.carry = [1]; return tt("pegou o corpo"); },
    aiAction(g, u) { return this.actions!(g, u).length ? this.doAction!(g, u, 'corpo', Math.random) : null; },
    endPhase(g) {
      const c = g.units.find((u) => dead(u) && u.carry?.length);
      if (!c) return [];
      c.carry = [];
      const t = g.sc!.tokens.find((x) => x.kind === 'corpo')!;
      Object.assign(t, { gone: false, x: g.poses[c.id].x, y: g.poses[c.id].y });
      return [tt("{0} caiu e o corpo ficou no chão onde ela estava.", c.name)];
    },
    check(g) {
      if (g.sc!.flags.out) return result(g, 'busca', '1', tt("O Grupo de busca saiu da caverna com o corpo."));
      if (dead(firstOf(g, 'blackthorn'))) return result(g, 'busca', '1', tt("O Grupo de busca derrotou Blackthorn."));
      if (unitsOfSide(g, 'busca').every((u) => dead(u))) return result(g, 'blackthorn', '2', tt("Blackthorn eliminou o Grupo de busca."));
      return null;
    },
    plan(g, u): PlanHints {
      if (sideOf(u) !== 'busca') return {};
      const s = sizeOf(u), p = g.poses[u.id];
      if (u.carry?.length) return { offOk: true, score: (q, _m, off) => (off ? (exitEdge(q) === 'S' ? 3000 : -50) : near(q, s, { x: p.x, y: BOARD + 60 }, 3)) };
      const b = live(g).find((t) => t.kind === 'corpo');
      const carrierAlive = g.units.some((x) => x.alive && x.carry?.length && sideOf(x) === 'busca');
      if (b && !carrierAlive) return { offOk: true, score: (q, _m, off) => (off ? (exitEdge(q) === 'S' ? -2000 : -40) : near(q, s, b, 2.5)) };
      return { offOk: true, score: (_q, _m, off) => (off ? -1000 : 0) };
    },
  },
});

/* =====================================================================
   5.2 Reconquista
   ===================================================================== */

const cageOf = (g: Game) => g.units.find((u) => u.obj === 'cage');

def({
  slug: 'reconquista',
  teams: [
    { id: 'resgate', name: tt("Resgate"), sides: ['resgate'], pitch: tt("Abra a jaula no corpo a corpo, solte os três elfos e elimine a comitiva da rainha harpia.") },
    { id: 'sycorax', name: tt("Sycorax e a comitiva"), sides: ['sycorax'], pitch: tt("Elimine o Resgate com os três prisioneiros ainda vivos na jaula.") },
  ],
  sides: [
    { id: 'sycorax', name: tt("Sycorax e a comitiva"), points: 120, fixed: [2001], pool: (c) => c.uid !== 2001 && c.alignment !== 'Good' && c.cost <= 36, zone: [0, 78, 90, 12] },
    { id: 'resgate', name: tt("Resgate"), points: 120, pool: (c) => c.alignment !== 'Evil', zone: [0, 0, 90, 10] },
  ],
  notes: [
    tt("A jaula é uma peça de 6 cm com os 3 elfos; o contador mostra quantos estão vivos lá dentro."),
    tt("Se a jaula cair por um ataque à distância ou de área, os elfos que estavam nela morrem. Um ataque de área que acerte a jaula mata 1 elfo."),
    tt("Os reforços élficos para uma tropa de elfos ainda não entram, e o Resgate usa sempre 120 pontos."),
  ],
  setup(g) {
    const team = g.sc!.me === 'sycorax' ? 'me' : 'ai';
    const c = objUnit(`${team}c0`, team, tt("Jaula"), { obj: 'cage', fv: 1, armor: 1, health: 3, noCrit: true, sizeMm: 60 });
    c.sc = { side: 'sycorax' };
    g.units.push(c);
    g.poses[c.id] = { x: 450, y: 580, a: 0 };
    g.sc!.count.elves = 3;
    settle(g);
  },
  hooks: {
    targetable: (_g, att, d) => d.obj !== 'cage' || sideOf(att) === 'resgate',
    mods(g, att, d, o) {
      const c = cageOf(g);
      if (!c || !c.alive || d.id === c.id || o.kind !== 'Ranged' || o.area || !g.sc!.count.elves) return {};
      if (segPt(g.poses[att.id], g.poses[d.id], g.poses[c.id]) > 30) return {};
      if (aiAttackRoll(1, {}, Math.random).final.some((f) => f === 'hit' || f === 'crit')) {
        g.sc!.count.elves -= 1; g.sc!.flags.elfLost = true;
        return { def: 1, notes: [tt("O tiro passa pela jaula e atinge um dos elfos presos, que morre."), tt("O alvo ainda rola +1 dado de defesa pelo obstáculo.")] };
      }
      return { def: 1, notes: [tt("O tiro passa pela jaula sem acertar os elfos: +1 dado de defesa.")] };
    },
    afterHit(g, att, d, _n, _c, o) {
      if (d.obj !== 'cage') return [];
      const out: string[] = [];
      if (o.area && g.sc!.count.elves) { g.sc!.count.elves -= 1; g.sc!.flags.elfLost = true; out.push(tt("O ataque de área atinge os elfos sem proteção: um deles morre.")); }
      if (left(d) <= 0 && d.alive) {
        d.alive = false;
        if (o.kind === 'Melee' && g.sc!.count.elves) { att.carry = Array(g.sc!.count.elves).fill(1); g.sc!.flags.freed = g.sc!.count.elves === 3; out.push(tt("{0} abriu a jaula e soltou {1} elfo(s).", att.name, g.sc!.count.elves)); }
        else if (g.sc!.count.elves) { out.push(tt("A jaula foi destruída à distância e os elfos dentro dela morreram.")); g.sc!.count.elves = 0; g.sc!.flags.elfLost = true; }
      }
      return out;
    },
    check(g, final) {
      const syc = unitsOfSide(g, 'sycorax').filter((u) => !u.obj), res = unitsOfSide(g, 'resgate');
      const sDown = syc.every((u) => dead(u)), rDown = res.every((u) => dead(u));
      if (!sDown && !rDown && !final) return null;
      if (sDown && rDown) return { win: 'draw', text: tt("Os dois lados foram eliminados ao mesmo tempo. Joguem de novo.") };
      if (sDown) return result(g, 'resgate', '3', g.sc!.flags.freed ? tt("O Resgate eliminou a comitiva depois de tirar os três elfos da jaula. Vitória total.") : tt("O Resgate eliminou a comitiva, mas sem tirar os três elfos da jaula. Vitória parcial."));
      if (rDown) return (g.sc!.count.elves === 3 && cageOf(g)?.alive)
        ? result(g, 'sycorax', '2', tt("O Resgate caiu e os três prisioneiros seguem vivos na jaula. Vitória total de Sycorax."))
        : result(g, 'sycorax', '1', tt("O Resgate caiu, mas algum elfo foi solto ou morreu. Vitória parcial de Sycorax."));
      return null;
    },
    plan(g, u): PlanHints {
      const c = cageOf(g);
      if (sideOf(u) !== 'resgate' || !c?.alive || !u.attacks.some((a) => a.type === 'Melee') || flying(u)) return {};
      const s = sizeOf(u);
      return { score: (q) => near(q, s, g.poses[c.id], 1.2) };
    },
  },
});

/* =====================================================================
   5.3 Uma agulha no olho
   ===================================================================== */

const NEEDLE = { x: 450, y: 450, r: 75 };
const EYE_R = NEEDLE.r + RANGE_BAND * 4;
const inEye = (p: Pose, s: number) => corners(p, s).every((q) => Math.hypot(q.x - NEEDLE.x, q.y - NEEDLE.y) <= EYE_R);

function sweep(g: Game, u: Unit, rng: Rng): string[] {
  const out: string[] = [];
  const roll = aiAttackRoll(5, {}, rng).final;
  const hits = roll.filter((f) => f === 'hit').length, crits = roll.filter((f) => f === 'crit').length;
  const res = resolveDamage(hits, crits, 0, effArmor(u));
  applyDamage(g, u, res.normal, res.crit, [], rng);
  u.noActionRound = true; u.sc = { ...u.sc, atkRound: g.round };
  out.push(tt("a tempestade a pegou fora do olho: 5 dados de destroços, {0} de dano{1}; sem ação e sem ataque nesta rodada", res.normal, res.crit ? tt(" e {0} crítico(s)", res.crit) : ''));
  const pts = hits + crits * 2;
  if (pts && left(u) > 0) {
    const p = g.poses[u.id];
    const R = Math.max(EYE_R - 20, Math.hypot(p.x - NEEDLE.x, p.y - NEEDLE.y));
    let th = Math.atan2(p.y - NEEDLE.y, p.x - NEEDLE.x);
    let d = pts * 40;
    const at = (t: number) => {
      const x = NEEDLE.x + R * Math.cos(t), y = NEEDLE.y + R * Math.sin(t);
      return { x, y, a: Math.round((Math.atan2(-Math.sin(t), -Math.cos(t)) * 180) / Math.PI) };
    };
    let q = at(th + d / R);
    for (let k = 0; k < 20 && g.units.some((o) => o.id !== u.id && o.alive && g.poses[o.id] && baseDistance(q, sizeOf(u), g.poses[o.id], sizeOf(o)) === 0); k++) { d += 40; q = at(th + d / R); }
    th += d / R;
    g.poses[u.id] = q;
    out.push(tt("o vento a arrastou {0} no gabarito de curva, no sentido horário", pts));
    if (offBoard(q, sizeOf(u))) { u.alive = false; out.push(tt("e ela foi jogada para fora da mesa")); }
  }
  return out;
}

def({
  slug: 'uma-agulha-no-olho',
  teams: [
    { id: 'bem', name: tt("Força dos dragões bons"), sides: ['bem'], pitch: tt("Vakka e aliados no olho do furacão. Elimine o Culto sem ser levado pela tempestade.") },
    { id: 'culto', name: tt("Força do Culto"), sides: ['culto'], pitch: tt("Elimine os dragões bons em volta da Agulha da Corrente.") },
  ],
  sides: [
    { id: 'bem', name: tt("Força dos dragões bons"), points: 150, fixed: [2101], pool: (c) => c.uid !== 2101 && c.alignment !== 'Evil', zone: [15, 15, 60, 15] },
    { id: 'culto', name: tt("Força do Culto"), points: 150, pool: (c) => c.alignment !== 'Good', zone: [15, 60, 60, 15] },
  ],
  notes: [
    tt("O arrasto do vento move a base em arco em volta da Agulha, 4 cm por ponto de vento, com o flanco direito voltado para ela."),
    tt("Tropas contam como uma base só: se a base sai do olho, a tropa inteira é pega."),
  ],
  setup(g) {
    g.sc!.tokens = [{ id: 1, x: NEEDLE.x, y: NEEDLE.y, r: NEEDLE.r, kind: 'agulha', up: true, level: 'both', label: tt("Agulha da Corrente") }];
    g.sc!.rects = [{ x: NEEDLE.x - EYE_R, y: NEEDLE.y - EYE_R, w: EYE_R * 2, h: EYE_R * 2, label: '', tone: 'eye' }];
    settle(g);
  },
  hooks: {
    afterMove(g, u, path, rng) {
      const out = crossedTokens(g, u, path).map((t) => hitObstacle(g, u, t, true, rng, tt("a Agulha da Corrente")));
      if (u.alive && !inEye(g.poses[u.id], sizeOf(u))) out.push(...sweep(g, u, rng));
      return out;
    },
    mods: (g, att, d, o) => throughMods(g, att, d, o, tt("a Agulha")),
    check: (g, final) => elimination(g, final, { culto: ['1', tt("O Culto eliminou os dragões bons e domina o olho.")], bem: ['2', tt("Os dragões bons eliminaram o Culto.")] }),
    plan(g, u): PlanHints {
      const s = sizeOf(u);
      return { score: (q) => (inEye(q, s) ? 0 : -30) + (baseDistance(q, s, { x: NEEDLE.x, y: NEEDLE.y, a: 0 }, NEEDLE.r * 2) === 0 ? -20 : 0) };
    },
  },
});

/* =====================================================================
   6.1 O Portão Pulsante
   ===================================================================== */

const FORK = 1209, CLOAK = 1108;
const hasUp = (u: Unit, uid: number) => !!u.upgradeUids?.includes(uid);
const PULSE_MOVES: { speed: number; col: number; back: boolean }[] = [1, 2].flatMap((speed) => [0, 1, 2, 3, 4].flatMap((col) => [false, true].map((back) => ({ speed, col, back }))));

function pulseMove(t: ScToken, m: { speed: number; col: number; back: boolean }): Pose | null {
  const p: Pose = { x: t.x, y: t.y, a: (t.a ?? 0) + (m.back ? 180 : 0) };
  const q = applyManeuver(p, m, t.r * 2).pose;
  return offBoard(q, t.r * 2) ? null : q;
}
const nearTok = (g: Game, x: Pt, r: number) => g.units.filter((u) => u.alive && !u.obj && g.poses[u.id] && baseDistance(g.poses[u.id], sizeOf(u), { x: x.x, y: x.y, a: 0 }, r * 2) <= RANGE_BAND);

/** Valor de um movimento de pulso para um lado: dano no adversário menos dano nos amigos. */
function pulseValue(g: Game, side: 'me' | 'ai', t: ScToken, other: ScToken, q: Pose) {
  const clash = Math.hypot(q.x - other.x, q.y - other.y) <= t.r + other.r;
  const hit = clash ? [...nearTok(g, q, t.r), ...nearTok(g, other, other.r)] : nearTok(g, q, t.r).filter((u) => u.element !== t.label?.split(' ')[1] && !hasUp(u, FORK));
  return hit.reduce((n, u) => n + (u.side === side ? -1 : 1) * (clash ? 2 : 1), 0);
}

function pulseDamage(g: Game, t: ScToken, other: ScToken, rng: Rng): string[] {
  const out: string[] = [];
  const clash = Math.hypot(t.x - other.x, t.y - other.y) <= t.r + other.r;
  if (clash) {
    const seen = new Set<string>();
    for (const u of [...nearTok(g, t, t.r), ...nearTok(g, other, other.r)]) {
      if (seen.has(u.id)) continue; seen.add(u.id);
      const f = aiAttackRoll(5, {}, rng).final;
      let hits = f.filter((x) => x === 'hit').length, crits = f.filter((x) => x === 'crit').length;
      let ignore = hasUp(u, FORK) ? 2 : u.element === 'Positive' || u.element === 'Negative' ? 1 : 0;
      while (ignore-- > 0 && hits + crits) { if (crits) crits--; else hits--; }
      applyDamage(g, u, hits, crits, [], rng);
      out.push(tt("{0} é pega no choque entre as sentinelas: {1} de dano{2}.", u.name, hits, crits ? tt(" e {0} crítico(s)", crits) : ''));
    }
    return out;
  }
  const kind = t.kind === 'pulso' && t.num === 1 ? 'Positive' : 'Negative';
  for (const u of nearTok(g, t, t.r)) {
    if (u.element === kind || hasUp(u, FORK)) { out.push(tt("{0} ignora o pulso {1}.", u.name, kind === 'Positive' ? 'positivo' : 'negativo')); continue; }
    applyDamage(g, u, 1, 0, [], rng);
    out.push(tt("O pulso {0} causa 1 de dano em {1}.", kind === 'Positive' ? 'positivo' : 'negativo', u.name));
  }
  return out;
}

def({
  slug: 'o-portao-pulsante',
  teams: [
    { id: 'guardioes', name: tt("Guardiões do Portão"), sides: ['guardioes'], pitch: tt("Elimine os Mestres da Chave com as duas sentinelas de energia pulsando pela câmara.") },
    { id: 'chaveiros', name: tt("Mestres da Chave"), sides: ['chaveiros'], pitch: tt("Elimine os Guardiões do Portão. Use as sentinelas a seu favor.") },
  ],
  sides: [
    { id: 'guardioes', name: tt("Guardiões do Portão"), points: 150, pool: () => true, zone: [0, 0, 90, 15] },
    { id: 'chaveiros', name: tt("Mestres da Chave"), points: 150, pool: () => true, zone: [0, 75, 90, 15] },
  ],
  notes: [
    tt("As fichas de pulso se movem sozinhas na Fase Final: o app escolhe, para cada lado, o movimento que mais causa dano ao adversário."),
    tt("Os Mestres da Chave não começam com o Tuning Fork of Neutrality, porque as legiões das aventuras não usam artefatos."),
  ],
  setup(g) {
    g.sc!.tokens = [
      { id: 1, x: 30, y: 450, r: 25, a: 90, kind: 'pulso', num: 1, up: true, label: tt("pulso Positive") },
      { id: 2, x: 870, y: 450, r: 25, a: 270, kind: 'pulso', num: 2, up: true, label: tt("pulso Negative") },
    ];
  },
  hooks: {
    endPhase(g, rng) {
      const out: string[] = [];
      const [a, b] = g.sc!.tokens;
      const first = g.initiative, second = first === 'me' ? 'ai' : 'me';
      const best = (side: 'me' | 'ai', t: ScToken, o: ScToken) => {
        let top: { q: Pose; v: number } | null = null;
        for (const m of PULSE_MOVES) { const q = pulseMove(t, m); if (!q) continue; const v = pulseValue(g, side, t, o, q); if (!top || v > top.v) top = { q, v }; }
        return top;
      };
      const ba = best(first, a, b), bb = best(first, b, a);
      const [t1, t2] = (ba?.v ?? -99) >= (bb?.v ?? -99) ? [a, b] : [b, a];
      for (const [side, t, o] of [[first, t1, t2], [second, t2, t1]] as const) {
        const mv = best(side, t, o);
        const who = side === 'me' ? tt("Seu lado") : tt("A IA");
        if (!mv) { out.push(tt("{0} não conseguiu mover o pulso {1} sem tirá-lo da área.", who, t.num === 1 ? 'positivo' : 'negativo')); continue; }
        Object.assign(t, { x: mv.q.x, y: mv.q.y, a: mv.q.a });
        out.push(tt("{0} move o pulso {1}.", who, t.num === 1 ? 'positivo' : 'negativo'), ...pulseDamage(g, t, o, rng));
      }
      for (const u of g.units) if (u.alive && left(u) <= 0) { u.alive = false; out.push(tt("{0} foi derrotada pelo pulso.", u.name)); }
      return out;
    },
    check: (g, final) => elimination(g, final, { guardioes: ['1', tt("Os Guardiões do Portão eliminaram os Mestres da Chave.")], chaveiros: ['2', tt("Os Mestres da Chave eliminaram os Guardiões do Portão.")] }),
    plan(g, u): PlanHints {
      const s = sizeOf(u);
      const ts = g.sc!.tokens;
      return { score: (q) => -ts.filter((t) => baseDistance(q, s, { x: t.x, y: t.y, a: 0 }, t.r * 2) <= RANGE_BAND * 2).length * 3 };
    },
  },
});

/* =====================================================================
   6.2 O Portão da Ventania
   ===================================================================== */

const petri = (u: Unit) => Number(u.sc?.petri ?? 0);
function stoneCheck(g: Game, u: Unit): string | null {
  if (!u.alive || !petri(u) || petri(u) + u.dmg + u.crit < u.health) return null;
  u.alive = false; u.sc = { ...u.sc, stone: true };
  return tt("{0} virou pedra para sempre.", u.name);
}

def({
  slug: 'o-portao-da-ventania',
  teams: [
    { id: 'invasores', name: tt("Invasores do Portão"), sides: ['invasores'], pitch: tt("Derrube Malebolge e os dois basiliscos antes de virar pedra.") },
    { id: 'malebolge', name: tt("Malebolge"), sides: ['malebolge'], pitch: tt("A gárgula e dois basiliscos que petrificam com o olhar. Elimine os Invasores.") },
  ],
  sides: [
    { id: 'malebolge', name: tt("Malebolge"), points: 50, fixed: [2401], zone: [30, 0, 30, 8] },
    { id: 'invasores', name: tt("Invasores do Portão"), points: 90, pool: (c) => c.uid !== 2401, zone: [0, 78, 90, 12] },
  ],
  notes: [
    tt("Os basiliscos se movem e olham sozinhos no fim da Ativação: giram para a criatura inimiga mais perto, andam até 3 na direção dela e petrificam quem estiver a alcance 1 a 3 no arco frontal."),
    tt("No fim de cada Fase Final sem basiliscos, os Invasores tiram 1 ficha de petrificação da criatura mais petrificada."),
  ],
  setup(g) {
    const team = g.sc!.me === 'malebolge' ? 'me' : 'ai';
    [[250, 70], [650, 70]].forEach(([x, y], i) => {
      const b = objUnit(`${team}s${i}`, team, tt("Basilisco {0}", i + 1), { obj: 'basilisk', health: 5, noCrit: true, sizeMm: 40 });
      b.sc = { side: 'malebolge' };
      g.units.push(b);
      g.poses[b.id] = { x, y, a: 180 };
    });
    const M = firstOf(g, 'malebolge');
    if (M) g.poses[M.id] = { x: 450, y: 50, a: 180 };
    settle(g);
  },
  hooks: {
    mods(_g, att, d) {
      const out: { atk?: number; def?: number; notes: string[] } = { notes: [] };
      if (petri(att)) { out.atk = -petri(att); out.notes.push(tt("{0} está petrificando: -{1} dado(s) de ataque (sempre rola pelo menos 1).", att.name, petri(att))); }
      if (petri(d)) { out.def = -petri(d); out.notes.push(tt("{0} está petrificando: -{1} dado(s) de defesa.", d.name, petri(d))); }
      return out;
    },
    afterHit(g, _att, d) {
      const out: string[] = [];
      if (d.obj === 'basilisk' && left(d) <= 0 && d.alive) { d.alive = false; out.push(tt("{0} foi derrotado e sai da área na hora.", d.name)); }
      const st = stoneCheck(g, d); if (st) out.push(st);
      return out;
    },
    beforeCombat(g) {
      const out: string[] = [];
      for (const b of g.units.filter((u) => u.obj === 'basilisk' && u.alive)) {
        const foes = g.units.filter((u) => u.alive && !u.obj && u.side !== b.side && g.poses[u.id]);
        if (!foes.length) break;
        const p = g.poses[b.id];
        const dist = (f: Unit, q: Pose) => baseDistance(q, 40, g.poses[f.id], sizeOf(f));
        const tgt = [...foes].sort((x, y) => dist(x, p) - dist(y, p))[0];
        const tp = g.poses[tgt.id];
        let q: Pose = { ...p, a: facingTo(p, tp) };
        for (const sp of [3, 2, 1]) {
          if (bandOf(dist(tgt, q)) <= 3) break;
          const n = applyManeuver(q, { speed: sp, col: 2 }, 40).pose;
          if (!offBoard(n, 40) && !g.units.some((o) => o.id !== b.id && o.alive && g.poses[o.id] && baseDistance(n, 40, g.poses[o.id], sizeOf(o)) === 0)) { q = n; break; }
        }
        g.poses[b.id] = q;
        const seen = foes.filter((f) => { const r = bandOf(dist(f, q)); return r >= 1 && r <= 3 && inArc(q, g.poses[f.id], sizeOf(f), 'F'); })
          .sort((x, y) => dist(x, q) - dist(y, q));
        if (!seen.length) { out.push(tt("{0} se move, mas não encara ninguém.", b.name)); continue; }
        const v = seen[0];
        v.sc = { ...v.sc, petri: petri(v) + 1 };
        out.push(tt("{0} encara {1}: 1 ficha de petrificação ({2} no total).", b.name, v.name, petri(v)));
        const st = stoneCheck(g, v); if (st) out.push(st);
      }
      return out;
    },
    endPhase(g) {
      if (g.units.some((u) => u.obj === 'basilisk' && u.alive)) return [];
      const v = unitsOfSide(g, 'invasores').filter((u) => u.alive && petri(u)).sort((a, b) => petri(b) - petri(a))[0];
      if (!v) return [];
      v.sc = { ...v.sc, petri: petri(v) - 1 };
      return [tt("Sem os basiliscos, {0} perde 1 ficha de petrificação.", v.name)];
    },
    check(g) {
      const inv = unitsOfSide(g, 'invasores'), mal = unitsOfSide(g, 'malebolge');
      const iDown = inv.every((u) => dead(u)), mDown = mal.every((u) => dead(u));
      if (iDown && mDown) return { win: 'draw', text: tt("Os dois lados foram eliminados na mesma rodada. Joguem de novo.") };
      if (iDown) return result(g, 'malebolge', '1', tt("Os Invasores do Portão foram eliminados ou viraram pedra."));
      if (mDown) return result(g, 'invasores', '2', tt("Os Invasores derrubaram Malebolge e os dois basiliscos."));
      return null;
    },
  },
});

/* =====================================================================
   6.3 O Portão Sussurrante
   ===================================================================== */

const ARCH: Pt = { x: 450, y: 12 };
const UMBRA_R = RANGE_BAND * 4 + 60;
function inCone(g: Game, u: Unit, dir: number) {
  const p = g.poses[u.id];
  if (!p) return false;
  const s = sizeOf(u);
  return [p, ...corners(p, s)].some((q) => {
    const d = Math.hypot(q.x - ARCH.x, q.y - ARCH.y);
    if (d > UMBRA_R) return false;
    return Math.abs(((facingTo(ARCH, q) - dir) % 360 + 540) % 360 - 180) <= 30;
  });
}

def({
  slug: 'o-portao-sussurrante',
  teams: [
    { id: 'despertadores', name: tt("Os que o acordaram"), sides: ['despertadores'], pitch: tt("Derrube o gigante Ancoram enquanto as ondas da Umbra varrem a câmara.") },
    { id: 'ancoram', name: tt("Ancoram"), sides: ['ancoram'], pitch: tt("O gigante aponta as ondas de sombra. Elimine quem o acordou.") },
  ],
  sides: [
    { id: 'ancoram', name: tt("Ancoram"), points: 50, fixed: [2501], zone: [0, 0, 90, 12] },
    { id: 'despertadores', name: tt("Os que o acordaram"), points: 90, pool: (c) => c.uid !== 2501, zone: [0, 78, 90, 12] },
  ],
  notes: [
    tt("O cone da Umbra é apontado automaticamente na Fase Final para atingir o maior número de inimigos de Ancoram, evitando o próprio gigante."),
    tt("O cone sai do centro do arco, na borda norte, com 60 graus e alcance de cerca de 36 cm."),
  ],
  setup(g) {
    g.sc!.tokens = [{ id: 1, x: ARCH.x, y: ARCH.y, r: 14, kind: 'arco', up: true, label: tt("Arco selado") }];
    g.sc!.rects = [{ x: 375, y: 0, w: 150, h: 25, label: tt("Arco"), tone: 'fort' }];
  },
  hooks: {
    endPhase(g) {
      const targets = g.units.filter((u) => u.alive && !u.obj);
      let best = 180, bestV = -99;
      for (let dir = 90; dir <= 270; dir += 5) {
        const v = targets.reduce((n, u) => n + (inCone(g, u, dir) ? (sideOf(u) === 'ancoram' ? -2 : 1) : 0), 0);
        if (v > bestV) { bestV = v; best = dir; }
      }
      g.sc!.flags.umbra = best;
      const out = [tt("Ancoram aponta a Umbra ({0}).", best === 180 ? tt("para o sul") : best < 180 ? tt("para sudeste") : tt("para sudoeste"))];
      for (const u of targets.filter((x) => inCone(g, x, best))) {
        if (isShadow(u) || hasUp(u, CLOAK)) { applyDamage(g, u, 1, 0, [], Math.random); out.push(tt("{0}, criatura de sombra, sofre 1 de dano normal.", u.name)); }
        else { applyDamage(g, u, 0, 1, [], Math.random); out.push(tt("{0} sofre 1 de dano crítico.", u.name)); }
      }
      for (const u of targets) if (u.alive && left(u) <= 0) { u.alive = false; out.push(tt("{0} foi derrotada pela Umbra.", u.name)); }
      return out;
    },
    check: (g, final) => elimination(g, final, { ancoram: ['1', tt("Ancoram eliminou todos os que o acordaram.")], despertadores: ['2', tt("Ancoram foi eliminado.")] }),
  },
});

/* =====================================================================
   7.1 Combate de perto
   ===================================================================== */

const allWalls = (label: string) => (['N', 'S', 'E', 'W'] as const).map((e) => ({ edge: e, label, tone: 'wall' }));

def({
  slug: 'combate-de-perto',
  teams: [
    { id: 'drizzt', name: tt("Forças de Drizzt"), sides: ['drizzt'], pitch: tt("Drizzt e aliados Bons e Neutros num pátio murado onde ninguém voa alto.") },
    { id: 'culto', name: tt("Forças do Culto do Dragão"), sides: ['culto'], pitch: tt("Criaturas Neutras e Malignas. Elimine as Forças de Drizzt no pátio.") },
  ],
  sides: [
    { id: 'drizzt', name: tt("Forças de Drizzt"), points: 120, fixed: [2701], pool: (c) => c.uid !== 2701 && c.alignment !== 'Evil', zone: [0, 0, 90, 15] },
    { id: 'culto', name: tt("Forças do Culto do Dragão"), points: 120, pool: (c) => c.alignment !== 'Good', zone: [0, 75, 90, 15] },
  ],
  notes: [tt("Toda criatura voadora começa em rasante e não consegue subir: ataca e é atacada corpo a corpo por quem está no solo. Depois de mover, ela pode pousar; quem decola volta em rasante.")],
  setup(g) {
    for (const u of g.units) if (u.flyer) u.swoop = true;
    g.sc!.edges = allWalls(tt("Muros do pátio"));
  },
  hooks: {
    altitude: (_g, _u, c) => c !== 'unswoop' && c !== 'swoop',
    swoopOnTakeoff: true,
    offBoard: () => 'recoil',
    check: (g, final) => elimination(g, final, { drizzt: ['1', tt("As Forças de Drizzt eliminaram o Culto.")], culto: ['2', tt("As Forças do Culto eliminaram as de Drizzt.")] }),
    plan: () => ({ offOk: true, score: (_q, _m, off) => (off ? -30 : 0) }),
  },
});

/* =====================================================================
   7.2 O salão de Luminos, o Poderoso
   ===================================================================== */

def({
  slug: 'o-salao-de-luminos',
  teams: [
    { id: 'eyruaad', name: tt("Forças de Eyruaad"), sides: ['eyruaad'], pitch: tt("Eyruaad e aliados pequenos, Bons e Neutros, no salão escuro do trono.") },
    { id: 'culto', name: tt("Forças do Culto do Dragão"), sides: ['culto'], pitch: tt("Criaturas pequenas, Neutras e Malignas. Elimine as Forças de Eyruaad.") },
  ],
  sides: [
    { id: 'eyruaad', name: tt("Forças de Eyruaad"), points: 120, fixed: [2801], pool: (c) => c.uid !== 2801 && c.alignment !== 'Evil' && c.base === 'Small', zone: [0, 0, 90, 15] },
    { id: 'culto', name: tt("Forças do Culto do Dragão"), points: 120, pool: (c) => c.alignment !== 'Good' && c.base === 'Small', zone: [0, 75, 90, 15] },
  ],
  notes: [tt("No salão escuro, as criaturas de Sombra convertem 1 olho em esquiva ao se defender.")],
  setup(g) { g.sc!.edges = allWalls(tt("Paredes do salão")); },
  hooks: {
    offBoard: () => 'recoil',
    mods: (_g, _a, d) => (isShadow(d) ? { eyeToDodge: 1 } : {}),
    check: (g, final) => elimination(g, final, { eyruaad: ['1', tt("As Forças de Eyruaad eliminaram o Culto.")], culto: ['1', tt("As Forças do Culto eliminaram as de Eyruaad.")] }),
    plan: () => ({ offOk: true, score: (_q, _m, off) => (off ? -30 : 0) }),
  },
});

/* =====================================================================
   7.3 Aniquilação e vitória
   ===================================================================== */

const isMaurg = (u: Unit) => u.uid === 2901;

function ward(g: Game, n: number, rng: Rng): string[] {
  const all = g.units.filter((u) => u.alive && !u.obj);
  const out: string[] = [];
  switch (n) {
    case 1:
      for (const u of all) { if (u.element === 'Negative') applyDamage(g, u, 1, 0, [], rng); else if (u.dmg > 0) u.dmg -= 1; }
      out.push(tt("Energia positiva: cada criatura tira 1 carta de dano virada para baixo; as de energia negativa recebem 1.")); break;
    case 2:
      for (const u of all.filter((x) => x.element !== 'Acid')) { if (u.armor > 0) u.armor -= 1; else applyDamage(g, u, 1, 0, [], rng); }
      out.push(tt("Chuva ácida: cada criatura que não é de ácido perde 1 de Armadura, ou recebe 1 dano se não tiver Armadura.")); break;
    case 3:
      for (const u of all.filter((x) => x.element !== 'Negative' && x.dmg > 0)) { u.dmg -= 1; applyDamage(g, u, 0, 1, [], rng); }
      out.push(tt("Energia vampírica: uma carta virada para baixo de cada criatura ferida vira para cima.")); break;
    case 4:
      for (const u of all.filter((x) => x.element !== 'Cold')) u.noActionRound = true;
      out.push(tt("Ventos gelados: ninguém, menos as criaturas de frio, faz Ações pelo resto da rodada.")); break;
    case 5:
      g.sc!.flags.wild = g.round; out.push(tt("Magia selvagem: ataques de feitiço rolam +1 dado nesta rodada.")); break;
    case 6:
      g.sc!.flags.hero = g.round; out.push(tt("Música de heroísmo: todas as criaturas rolam +1 dado de ataque nesta rodada.")); break;
    case 7:
      for (const u of all) if (u.upgrades?.length) u.upgrades = u.upgrades.slice(0, -1);
      out.push(tt("Esfera de aniquilação: cada criatura descarta 1 melhoria.")); break;
  }
  return out;
}

def({
  slug: 'aniquilacao-e-vitoria',
  teams: [
    { id: 'bem', name: tt("Dragões bons"), sides: ['bem'], pitch: tt("Ative as sete proteções antigas antes que Maurghoros destrua vocês.") },
    { id: 'mal', name: tt("Dragões malignos"), sides: ['mal'], pitch: tt("Maurghoros não pode cair enquanto houver proteções na área. Elimine os dragões bons.") },
  ],
  sides: [
    { id: 'mal', name: tt("Dragões malignos"), points: 200, fixed: [2901], pool: (c) => c.uid !== 2901 && c.uid !== 101 && c.alignment !== 'Good', zone: [0, 0, 90, 12] },
    { id: 'bem', name: tt("Dragões bons"), points: 200, pool: (c) => c.alignment !== 'Evil', zone: [0, 78, 90, 12] },
  ],
  notes: [
    tt("A ordem dos números das proteções é sorteada pelo app."),
    tt("Magia selvagem dá +1 dado aos ataques de feitiço em vez de rolar duas vezes; na esfera de aniquilação, cada criatura perde a última melhoria da lista."),
  ],
  setup(g, rng) {
    const nums = shuffle([1, 2, 3, 4, 5, 6, 7], rng);
    const spots: [number, number][] = [[45, 45], [14, 45], [76, 45], [30, 23], [62, 18], [33, 68], [62, 67]];
    g.sc!.tokens = spots.map(([x, y], i) => ({ id: i + 1, x: cm(x), y: cm(y), r: 15, kind: 'protecao', num: nums[i], label: tt("Proteção") }));
    const M = g.units.find(isMaurg);
    if (M) M.sc = { ...M.sc, floor: true };
    g.sc!.count.wards = 7;
    settle(g);
  },
  hooks: {
    actions(g, u) {
      if (sideOf(u) !== 'bem' || live(g).some((t) => t.up)) return [];
      const t = live(g).find((x) => !x.up && toTok(g, u, x) <= RANGE_BAND);
      return t ? [{ id: `w${t.id}`, label: tt("Ativar a proteção"), desc: tt("Revela a ficha e aplica o efeito dela. Na próxima Fase Final ela sai da área; quando a última sair, Maurghoros é aniquilado.") }] : [];
    },
    doAction(g, _u, id, rng) {
      const t = g.sc!.tokens.find((x) => `w${x.id}` === id)!;
      t.up = true;
      const out = ward(g, t.num!, rng);
      return tt("ativou a proteção {0}. {1}", t.num, out.join(' '));
    },
    aiAction(g, u) { const a = this.actions!(g, u); return a.length ? this.doAction!(g, u, a[0].id, Math.random) : null; },
    mods(g, _att, _d, o) {
      const out: { atk?: number; notes: string[] } = { notes: [] };
      if (g.sc!.flags.hero === g.round) { out.atk = 1; out.notes.push(tt("Música de heroísmo: +1 dado de ataque.")); }
      if (g.sc!.flags.wild === g.round && /spell|feiti/i.test(o.sub + o.label)) { out.atk = (out.atk ?? 0) + 1; out.notes.push(tt("Magia selvagem: +1 dado no feitiço.")); }
      return out;
    },
    endPhase(g) {
      const t = live(g).find((x) => x.up);
      if (!t) return [];
      t.gone = true;
      g.sc!.count.wards = live(g).length;
      if (!g.sc!.count.wards) { g.sc!.flags.annihilated = true; return [tt("A última proteção sai da área: Maurghoros é aniquilado.")]; }
      return [tt("A proteção {0} se apaga. Restam {1}.", t.num, g.sc!.count.wards)];
    },
    check(g) {
      if (g.sc!.flags.annihilated) return result(g, 'bem', '2', tt("As sete proteções foram ativadas e Maurghoros foi aniquilado."));
      if (unitsOfSide(g, 'bem').every((u) => dead(u) || left(u) <= 0)) return result(g, 'mal', '1', tt("Os Dragões malignos eliminaram os Dragões bons."));
      return null;
    },
    plan(g, u): PlanHints {
      if (sideOf(u) !== 'bem') return {};
      const s = sizeOf(u);
      const ts = live(g).filter((t) => !t.up);
      return ts.length ? { score: (q) => Math.max(...ts.map((t) => near(q, s, t, 2))) } : {};
    },
  },
});

/* =====================================================================
   8 A fortaleza Rivergard
   ===================================================================== */

def({
  slug: 'fortaleza-rivergard',
  teams: [
    { id: 'ulfgar', name: tt("Companhia de Ulfgar"), sides: ['ulfgar'], pitch: tt("Atravesse a areia sob as flechas de gelo e elimine os defensores da fortaleza.") },
    { id: 'defensores', name: tt("Defensores da fortaleza"), sides: ['defensores'], pitch: tt("Os arqueiros da fortaleza ajudam. Elimine a Companhia de Ulfgar.") },
  ],
  sides: [
    { id: 'defensores', name: tt("Defensores da fortaleza"), points: 120, pool: (c) => c.alignment !== 'Good', zone: [0, 0, 90, 15] },
    { id: 'ulfgar', name: tt("Companhia de Ulfgar"), points: 150, fixed: [3101], pool: (c) => c.uid !== 3101 && c.uid !== 2201 && c.alignment !== 'Evil', zone: [0, 75, 90, 15] },
  ],
  notes: [tt("As flechas de gelo chegam no começo da Fase Final: cada criatura da Companhia longe dos inimigos rola defesa contra 1 acerto, sem Armadura.")],
  setup(g) {
    for (const u of g.units) u.sc = { ...u.sc, sand: true };
    g.sc!.edges = [{ edge: 'N', label: tt("Fortaleza Rivergard"), tone: 'wall' }];
  },
  hooks: {
    endPhase(g, rng) {
      const out: string[] = [];
      for (const u of unitsOfSide(g, 'ulfgar').filter((x) => x.alive && g.poses[x.id])) {
        const close = g.units.some((e) => e.alive && !e.obj && e.side !== u.side && g.poses[e.id] && baseDistance(g.poses[u.id], sizeOf(u), g.poses[e.id], sizeOf(e)) <= RANGE_BAND);
        if (close) continue;
        const d = aiDefenseRoll(effAgility(u), 3, {}, rng);
        const dodge = d.dodges + (u.element === 'Cold' ? 1 : 0);
        if (dodge >= 1) { out.push(tt("{0} se defende da flecha de gelo.", u.name)); continue; }
        applyDamage(g, u, 1, 0, [], rng);
        out.push(tt("Uma flecha de gelo acerta {0}: 1 de dano.", u.name));
      }
      for (const u of g.units) if (u.alive && left(u) <= 0) { u.alive = false; out.push(tt("{0} foi derrotada.", u.name)); }
      return out;
    },
    check: (g, final) => elimination(g, final, { defensores: ['1', tt("Os Defensores eliminaram a Companhia de Ulfgar.")], ulfgar: ['2', tt("A Companhia de Ulfgar eliminou os Defensores da fortaleza.")] }),
  },
});

/* =====================================================================
   9 O mosteiro da Pedra Sagrada
   ===================================================================== */

const MON = { x: 270, y: 0, w: 360, h: 175 };
const inMon = (p: Pt) => inRect(p, MON);
const PARAPETS: Pt[] = [{ x: 300, y: 90 }, { x: 380, y: 170 }, { x: 520, y: 170 }, { x: 600, y: 90 }];

def({
  slug: 'mosteiro-da-pedra-sagrada',
  teams: [
    { id: 'enclave', name: tt("Enclave Esmeralda"), sides: ['enclave'], pitch: tt("Bellatoris e aliados atacam o mosteiro. Cuidado com os espelhos dos monges.") },
    { id: 'terra', name: tt("Cultistas da Terra"), sides: ['terra'], pitch: tt("Defenda a muralha do mosteiro e elimine o Enclave Esmeralda.") },
  ],
  sides: [
    { id: 'terra', name: tt("Cultistas da Terra"), points: 100, pool: (c) => c.alignment === 'Evil', zone: [28, 0, 34, 15] },
    { id: 'enclave', name: tt("Enclave Esmeralda"), points: 120, fixed: [3501], must: 3506, pool: (c) => c.uid !== 3501 && c.alignment !== 'Evil', zone: [0, 78, 90, 12] },
  ],
  notes: [
    tt("A muralha do mosteiro é desenhada como um retângulo de 36 x 17,5 cm encostado na borda norte; os parapeitos marcam a frente dela."),
    tt("Quem está sobre a muralha conta como num nível diferente de quem está no solo do lado de fora: corpo a corpo entre os dois não vale."),
    tt("Diante dos espelhos, a criatura voadora do Enclave sempre fica no ar e perde o ataque da rodada."),
  ],
  setup(g) {
    const rocks: [number, number][] = [[18, 32], [52, 37], [74, 30], [33, 52], [68, 55], [15, 68]];
    g.sc!.tokens = [
      ...PARAPETS.map((p, i) => ({ id: 20 + i, ...p, r: 12, kind: 'parapeito', up: true, label: tt("Parapeito") })),
      ...rocks.map(([x, y], i) => ({ id: i + 1, x: cm(x), y: cm(y), r: 20, kind: 'rocha', up: true, level: 'ground' as const, label: tt("Formação de rocha") })),
    ];
    g.sc!.rects = [{ ...MON, label: tt("Mosteiro"), tone: 'fort' }];
    for (const u of unitsOfSide(g, 'terra')) if (!u.flyer) { u.air = true; u.sc = { ...u.sc, wall: true }; }
    settle(g);
  },
  hooks: {
    solids(_g, u) {
      if (sideOf(u) === 'terra' || flying(u)) return [];
      return [{ p: { x: 360, y: 87, a: 0 }, s: 175, air: false }, { p: { x: 540, y: 87, a: 0 }, s: 175, air: false }];
    },
    offBoard: (_g, _u, p) => (exitEdge(p) === 'N' && inMon({ x: p.x, y: 0 }) ? 'recoil' : 'defeat'),
    afterMove(g, u, path, rng) {
      const out = crossedTokens(g, u, path, (t) => t.kind !== 'rocha').map((t) => hitObstacle(g, u, t, false, rng, tt("uma formação de rocha")));
      const p = g.poses[u.id], s = sizeOf(u);
      if (u.sc?.wall && !u.flyer && !corners(p, s).some(inMon)) {
        const f = aiAttackRoll(3, {}, rng).final;
        const n = f.filter((x) => x === 'hit').length, c = f.filter((x) => x === 'crit').length;
        applyDamage(g, u, n, c, [], rng);
        u.air = false; u.sc = { ...u.sc, wall: false };
        out.push(tt("caiu da muralha: {0} de dano{1}", n, c ? tt(" e {0} crítico(s)", c) : ''));
      }
      if (sideOf(u) === 'enclave' && flying(u)) {
        const r = Math.min(...PARAPETS.map((q) => toPt(p, s, q)));
        const b = bandOf(r);
        if (b >= 2 && b <= 4 && PARAPETS.some((q) => inArc(p, { x: q.x, y: q.y, a: 0 }, 24, 'F'))) {
          u.sc = { ...u.sc, atkRound: g.round };
          out.push(tt("os espelhos dos monges a ofuscam: sem ataque nesta rodada"));
        }
      }
      return out;
    },
    mods: (g, att, d, o) => throughMods(g, att, d, o, tt("formação(ões) de rocha"), (t) => t.kind !== 'rocha'),
    check: (g, final) => elimination(g, final, { terra: ['1', tt("Os Cultistas da Terra eliminaram o Enclave Esmeralda.")], enclave: ['2', tt("O Enclave Esmeralda eliminou os Cultistas da Terra.")] }),
    plan(g, u): PlanHints {
      const s = sizeOf(u);
      if (u.sc?.wall) return { offOk: true, score: (q, _m, off) => (off ? -50 : corners(q, s).some(inMon) ? 4 : -25) };
      return {};
    },
  },
});

/* =====================================================================
   10 A Sociedade Feathergale
   ===================================================================== */

const riders = (g: Game) => g.units.filter((u) => u.obj === 'rider');

function addRider(g: Game) {
  const team = g.sc!.me === 'feathergale' ? 'me' : 'ai';
  const n = riders(g).length;
  const r = objUnit(`${team}h${n}`, team, tt("Cavaleiro de hipogrifo {0}", n + 1), { obj: 'rider', health: 2, agility: 2, armor: 1, noCrit: true, flyer: true, air: true, sizeMm: 50 });
  r.sc = { side: 'feathergale' };
  g.units.push(r);
  const x = [450, 250, 650][n];
  g.poses[r.id] = { x, y: BOARD - 26, a: 0 };
  return r;
}

def({
  slug: 'sociedade-feathergale',
  teams: [
    { id: 'harpistas', name: tt("Harpistas"), sides: ['harpistas'], pitch: tt("Lá no alto, derrube a Sociedade e os três cavaleiros de hipogrifo antes que um deles fuja pelo norte.") },
    { id: 'feathergale', name: tt("Sociedade Feathergale"), sides: ['feathergale'], pitch: tt("Proteja os cavaleiros de hipogrifo até um deles sair pela borda dos Harpistas.") },
  ],
  sides: [
    { id: 'feathergale', name: tt("Sociedade Feathergale"), points: 90, pool: (c) => c.flyer && c.alignment !== 'Good', zone: [0, 75, 90, 15] },
    { id: 'harpistas', name: tt("Harpistas"), points: 120, fixed: [3951], pool: (c) => c.flyer && c.uid !== 3951 && c.uid !== 2201 && c.alignment !== 'Evil', zone: [0, 0, 90, 15] },
  ],
  notes: [
    tt("As legiões usam só criaturas voadoras, porque no solo ninguém age nem ataca."),
    tt("Os cavaleiros sempre avançam com o gabarito reto 3, e cada um entra numa posição diferente da borda sul."),
  ],
  setup(g) { addRider(g); g.sc!.edges = [{ edge: 'N', label: tt("Fuga dos cavaleiros"), tone: 'exit' }]; },
  hooks: {
    activationStart(g) {
      const out: string[] = [];
      for (const r of riders(g).filter((x) => x.alive)) {
        const q = applyManeuver(g.poses[r.id], { speed: 3, col: 2 }, 50).pose;
        g.poses[r.id] = q;
        if (q.y + 25 < 0) { r.alive = false; r.escaped = true; g.sc!.flags.fled = true; out.push(tt("{0} saiu pela borda dos Harpistas!", r.name)); }
        else out.push(tt("{0} avança.", r.name));
      }
      return out;
    },
    afterMove(g, u) {
      if (u.obj || (flying(u) && !swooping(u))) return [];
      u.noActionRound = true; u.sc = { ...u.sc, atkRound: g.round };
      return [flying(u) ? tt("está em rasante: os ventos das proteções a impedem de agir e de atacar") : tt("está no solo: os ventos das proteções a impedem de agir e de atacar")];
    },
    afterAltitude(g, u, c) {
      if (c !== 'land' && c !== 'swoop') return [];
      u.noActionRound = true; u.sc = { ...u.sc, atkRound: g.round };
      return [tt("os ventos das proteções a impedem de agir e de atacar nesta rodada")];
    },
    afterHit(_g, _a, d) { if (d.obj === 'rider' && left(d) <= 0 && d.alive) { d.alive = false; return [tt("{0} foi derrubado.", d.name)]; } return []; },
    endPhase(g, rng) {
      const out: string[] = [];
      for (const u of g.units.filter((x) => x.alive && !x.obj && (!flying(x) || swooping(x)))) { applyDamage(g, u, 1, 0, [], rng); out.push(flying(u) ? tt("{0} está em rasante e sofre 1 de dano das tempestades.", u.name) : tt("{0} está no solo e sofre 1 de dano das tempestades.", u.name)); }
      for (const u of g.units) if (u.alive && left(u) <= 0) { u.alive = false; out.push(tt("{0} foi derrotada.", u.name)); }
      if (riders(g).length < 3) { const r = addRider(g); out.push(tt("{0} entra pela borda sul.", r.name)); }
      return out;
    },
    check(g) {
      if (g.sc!.flags.fled) return result(g, 'feathergale', '1', tt("Um cavaleiro de hipogrifo fugiu pela borda dos Harpistas."));
      if (unitsOfSide(g, 'harpistas').every((u) => dead(u))) return result(g, 'feathergale', '1', tt("A Sociedade eliminou os Harpistas."));
      const fg = unitsOfSide(g, 'feathergale');
      if (riders(g).length === 3 && fg.every((u) => dead(u))) return result(g, 'harpistas', '2', tt("Os Harpistas derrubaram a Sociedade e os três cavaleiros."));
      return null;
    },
    plan(g, u): PlanHints {
      if (sideOf(u) !== 'harpistas') return {};
      const r = riders(g).filter((x) => x.alive).sort((a, b) => g.poses[a.id].y - g.poses[b.id].y)[0];
      const s = sizeOf(u);
      return r ? { score: (q) => near(q, s, g.poses[r.id], 1.5) } : {};
    },
  },
});

/* =====================================================================
   11 A fortaleza da Lua Escarlate
   ===================================================================== */

function fireAttack(g: Game, u: Unit, dice: number, rng: Rng): string {
  const f = aiAttackRoll(dice, {}, rng).final;
  const d = aiDefenseRoll(effAgility(u), 1, {}, rng);
  const resist = u.element === 'Fire' || sideOf(u) === 'chama' || (sideOf(u) === 'alianca' && g.round <= 3);
  const res = resolveDamage(f.filter((x) => x === 'hit').length, f.filter((x) => x === 'crit').length, d.dodges + (resist ? 1 : 0), 0);
  applyDamage(g, u, res.normal, res.crit, [], rng);
  return tt("{0}: {1} de dano{2}{3}", u.name, res.normal, res.crit ? tt(" e {0} crítico(s)", res.crit) : '', resist ? tt(" (resistência a fogo: +1 esquiva)") : '');
}

def({
  slug: 'fortaleza-da-lua-escarlate',
  teams: [
    { id: 'alianca', name: tt("Aliança dos Lordes"), sides: ['alianca'], pitch: tt("Borion e aliados invadem a fortaleza cheia de armadilhas de fogo.") },
    { id: 'chama', name: tt("Chama Eterna"), sides: ['chama'], pitch: tt("Dispare as armadilhas de fogo na hora certa e elimine a Aliança.") },
  ],
  sides: [
    { id: 'chama', name: tt("Chama Eterna"), points: 170, pool: (c) => c.alignment === 'Evil', zone: [0, 0, 90, 15] },
    { id: 'alianca', name: tt("Aliança dos Lordes"), points: 200, fixed: [4301], must: 4306, pool: (c) => c.uid !== 4301 && c.alignment !== 'Evil', zone: [0, 75, 90, 15] },
  ],
  notes: [
    tt("As armadilhas ficam onde o mapa do livreto sugere, e a armadilha especial é sorteada."),
    tt("O app dispara as armadilhas pela Chama Eterna quando atingem mais inimigos que aliados."),
  ],
  setup(g, rng) {
    const pts: [number, number][] = [[26, 28], [64, 28], [44, 38], [18, 52], [70, 52], [34, 60]];
    g.sc!.tokens = pts.map(([x, y], i) => ({ id: i + 1, x: cm(x), y: cm(y), r: 15, kind: 'armadilha', num: i + 1, label: tt("Armadilha de fogo") }));
    g.sc!.flags.special = 1 + Math.floor(rng() * 6);
    g.sc!.count.ward = 3;
    settle(g);
  },
  hooks: {
    afterMove(g, u, _path, rng) {
      if (u.obj || !g.poses[u.id]) return [];
      const out: string[] = [];
      for (const t of live(g)) {
        const special = t.num === g.sc!.flags.special && t.up && Number(g.sc!.flags.firstRound ?? 99) < g.round && !g.sc!.flags.second;
        const lvl = levelOf(u);
        if (!t.up && toTok(g, u, t) <= RANGE_BAND) {
          const hit = g.units.filter((x) => x.alive && !x.obj && g.poses[x.id] && levelOf(x) === lvl && toTok(g, x, t) <= RANGE_BAND);
          if (hit.filter((x) => sideOf(x) === 'alianca').length <= hit.filter((x) => sideOf(x) === 'chama').length) continue;
          t.up = true;
          if (t.num === g.sc!.flags.special) g.sc!.flags.firstRound = g.round;
          out.push(tt("a Chama Eterna dispara a armadilha {0}: {1}", t.num, hit.map((x) => fireAttack(g, x, 3, rng)).join('; ')));
        } else if (special && toTok(g, u, t) <= RANGE_BAND * 2 && sideOf(u) === 'alianca') {
          const hit = g.units.filter((x) => x.alive && !x.obj && g.poses[x.id] && toTok(g, x, t) <= RANGE_BAND * 2);
          if (hit.filter((x) => sideOf(x) === 'alianca').length <= hit.filter((x) => sideOf(x) === 'chama').length) continue;
          g.sc!.flags.second = true;
          out.push(tt("a armadilha {0} era a especial e explode de novo: {1}", t.num, hit.map((x) => fireAttack(g, x, 5, rng)).join('; ')));
        }
      }
      return out;
    },
    endPhase(g) {
      if (g.round <= 3) { g.sc!.count.ward = Math.max(0, 3 - g.round); return [g.round < 3 ? tt("A proteção de Quelindritar dura mais {0} rodada(s).", 3 - g.round) : tt("A proteção de Quelindritar contra fogo acabou.")]; }
      return [];
    },
    check: (g, final) => elimination(g, final, { chama: ['1', tt("A Chama Eterna eliminou a Aliança dos Lordes.")], alianca: ['2', tt("A Aliança dos Lordes eliminou a Chama Eterna.")] }),
  },
});

/** Texto de regras, objetivos e diferenças do simulador para a tela. */
export function scenarioNotes(slug: string) { return DEFS.get(slug)?.notes ?? []; }
export function scenarioTeams(slug: string) { return DEFS.get(slug)?.teams ?? []; }
