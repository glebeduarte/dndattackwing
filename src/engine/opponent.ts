// IA adversária: decide manobras, ações e ataques a partir das respostas do jogador sobre a mesa.
// Não vê o tabuleiro: cada decisão usa a direção e a distância do inimigo mais próximo.

import type { CreatureData, MoveGrid } from './types';
import { adjustManeuvers, canAct, canBarAct, canCastSpell } from './damage';
import { tt } from '../i18n/t';

export type Dir = 'F' | 'FL' | 'FR' | 'L' | 'R' | 'B';
export type Dist = 1 | 2 | 3 | 4;
export type Edge = 'none' | 'F' | 'L' | 'R';
export interface Situation { dir: Dir; dist: Dist; edge: Edge }

export type MoveColor = 'g' | 'w' | 'r';
export interface Maneuver { speed: number; col: number; color: MoveColor; grid: 'flight' | 'ground' }

export type AtkFace = 'hit' | 'crit' | 'eye' | 'blank';
export type DefFace = 'dodge' | 'eye' | 'blank';
export type Rng = () => number;

/** Efeito contínuo de uma melhoria: dura enquanto houver fichas de duração (left), ou para sempre (perm). */
export interface Effect {
  uid: number;
  name: string;
  /** Criatura dona da melhoria que criou o efeito. */
  src: string;
  left: number;
  perm?: boolean;
  /** O efeito vem de uma magia (Arcana ou Divina): Dispel Magic pode tirá-lo. */
  spell?: boolean;
  /** Efeito ruim para quem o recebe (ficha vermelha). */
  bad?: boolean;
  data?: Record<string, number | string | boolean>;
}

/** Em rasante (pelo jogo comum ou pela regra da aventura). */
export const swooping = (u: Pick<Unit, 'swoop' | 'sc'>) => !!(u.swoop || u.sc?.swoop);
/** Pode trocar golpes corpo a corpo com o outro, pelo nível de voo. */
export const meleeLevelOk = (a: Pick<Unit, 'air' | 'swoop' | 'sc'>, b: Pick<Unit, 'air' | 'swoop' | 'sc'>) => a.air === b.air || swooping(a) || swooping(b);

export interface Tokens { dodge?: boolean; target?: boolean; concentrate?: boolean; charge?: boolean; exhausted?: boolean }

export interface Unit {
  id: string;
  side: 'ai' | 'me';
  uid: number;
  name: string;
  level: number;
  attack: number;
  agility: number;
  health: number;
  armor: number;
  flyer: boolean;
  movement: CreatureData['movement'];
  attacks: CreatureData['primary_attacks'];
  actions: string[];
  upgrades: string[];
  upgradeUids?: number[];
  dmg: number;
  crit: number;
  alive: boolean;
  air: boolean;
  /** Em rasante: continua no ar, mas ataca e é atacada corpo a corpo pelos dois níveis. */
  swoop?: boolean;
  /** Rodada da última mudança de altitude (só uma por rodada). */
  altRound?: number;
  tokens: Tokens;
  plan?: Maneuver;
  sit?: Situation;
  element?: string | null;
  specials?: Special[];
  base?: string;
  cards?: import('./damage').DmgCard[];
  armorLost?: number;
  noAttack?: boolean;
  alignment?: string;
  identifiers?: string[];
  lastSpeed?: number;
  /** Rodada em que gastou a ficha de Investida e avançou; chargeAir: estava no ar ao gastar (Soaring Assault). */
  chargeRound?: number;
  chargeAir?: boolean;
  /** Melhorias de Equipamento equipadas (Aggressive Surge desativa uma). */
  gear?: number[];
  usedOnce?: boolean;
  /** Habilidades impressas: Finta feita na rodada (Grixom), uso único por combate (Bastian, Barsh), bloqueio do Zeno. */
  feinted?: boolean;
  onceCombat?: boolean;
  zenoBlock?: number;
  /** Filactéria Congelada (custom) já usada. */
  phylactery?: boolean;
  unique?: boolean;
  /** Efeitos contínuos de melhorias (fichas de efeito ao lado da criatura). */
  effects?: Effect[];
  /** Melhorias passivas desativadas por um inimigo (Trickster, Telekinesis...). */
  disabledUids?: number[];
  /** Voa só por causa da montaria Giant Vulture (criatura de solo com a carta). */
  mountFlyer?: boolean;
  /** Rodada em que Sivart usou a ação grátis da habilidade dele. */
  freeActRound?: number;
  /** Rodada em que fez o Pivô: sem ação, e quem a ataca rola +1 dado. */
  pivotRound?: number;
  /** Rodada em que pôs a ficha de duração em Twinkle and Icingdeath: +1 dado de defesa. */
  twinkleRound?: number;
  /** Tipos de montaria e cavaleiro equipados (Dragonrider, Rider, Mount), para a Saddle of the Cavalier. */
  riders?: string[];
  /** Velocidade máxima de manobra nesta rodada (Slow, Entangle, Web). */
  maxSpeed?: number;
  /* ---- aventuras ---- */
  /** Peça do cenário que conta como criatura: balista de treino, parte da fortaleza, carroça. */
  obj?: 'ballista' | 'gate' | 'wall' | 'tower' | 'wagon' | 'tent' | 'cage' | 'basilisk' | 'rider';
  /** Rodada em que a criatura não planeja, não se move, não age e não ataca (ataque surpresa). */
  frozenRound?: number;
  /** Não se move e não faz ações. */
  fixed?: boolean;
  /** Valor de Fortificação: funciona como Armadura e também segura ataques que penetram Armadura. */
  fv?: number;
  /** Imune a efeitos críticos e a Veneno (críticos viram dano normal). */
  noCrit?: boolean;
  /** Lado da base em mm quando a peça não usa as bases padrão. */
  sizeMm?: number;
  /** Fichas de cenário que a criatura carrega. */
  carry?: number[];
  /** Saiu da área cumprindo o objetivo: fora da mesa, mas não derrotada. */
  escaped?: boolean;
  /** Efeitos desta rodada vindos do cenário. */
  noActionRound?: boolean;
  defMinus?: number;
  /** Bandeiras do cenário (artefatos pegos, Chisel, tropa escondida...). */
  sc?: Record<string, number | boolean | string>;
}

const COL_NAME = [tt("Curva à esquerda"), tt("Inclinação à esquerda"), tt("Reta"), tt("Inclinação à direita"), tt("Curva à direita"), tt("Manobra especial")];
export const COLOR_NAME: Record<MoveColor, string> = { g: tt("fácil (verde)"), w: tt("normal (branca)"), r: tt("difícil (vermelha)") };

export function maneuverLabel(m: Maneuver) {
  if (m.speed === 0) return tt("Pivô");
  if (m.speed < 0) return tt("Ré {0}", -m.speed);
  return `${COL_NAME[m.col]} ${m.speed}`;
}

export const MOVE_GLYPH = ['↰', '↖', '↑', '↗', '↱', '⤺'];
export const maneuverGlyph = (m: Maneuver) => (m.speed === 0 ? '●' : m.speed < 0 ? '↓' : MOVE_GLYPH[m.col]);

export function gridFor(u: Pick<Unit, 'movement' | 'flyer' | 'air'>): { grid: MoveGrid | undefined; kind: 'flight' | 'ground' } {
  const m = u.movement as { flight?: MoveGrid; ground?: MoveGrid } | undefined;
  if (u.flyer && u.air && m?.flight) return { grid: m.flight, kind: 'flight' };
  if (m?.ground) return { grid: m.ground, kind: 'ground' };
  return { grid: m?.flight, kind: 'flight' };
}

/** Melhoria equipada e não desativada. */
const hasLive = (u: Pick<Unit, 'upgradeUids' | 'disabledUids'>, uid: number) => (u.upgradeUids ?? []).includes(uid) && !(u.disabledUids ?? []).includes(uid);

export function availableManeuvers(u: Pick<Unit, 'movement' | 'flyer' | 'air'> & { cards?: Unit['cards']; sc?: Unit['sc']; effects?: Unit['effects']; maxSpeed?: number }): Maneuver[] {
  let list = baseManeuvers(u);
  // Slow, Entangle, Web: manobra com número até o limite
  if (u.maxSpeed !== undefined) { const cap = u.maxSpeed; const l = list.filter((m) => Math.abs(m.speed) <= cap); if (l.length) list = l; }
  // Monocle of the Twitching Tail: no ar, só retas e inclinações
  if (u.air && u.effects?.some((e) => e.uid === 2109)) list = list.filter((m) => m.speed > 0 && m.col >= 1 && m.col <= 3);
  // Aerobat Amulet pego no covil de Balagos: as manobras vermelhas de voo contam como brancas
  // Aerobat Amulet equipado (artefato de campanha, uid 126): o mesmo efeito
  const amulet = u.sc?.amulet || hasLive(u as Unit, 126);
  if (amulet) list = list.map((m) => (m.grid === 'flight' && m.color === 'r' ? { ...m, color: 'w' as const } : m));
  // Areia da praia (aventura 8): no solo, velocidade maior que 1 conta como vermelha
  if (u.sc?.sand) list = list.map((m) => (m.grid === 'ground' && m.speed > 1 ? { ...m, color: 'r' as const } : m));
  return adjustManeuvers(u as Unit, list);
}

function baseManeuvers(u: Pick<Unit, 'movement' | 'flyer' | 'air'>): Maneuver[] {
  const { grid, kind } = gridFor(u);
  if (!grid) return [];
  const out: Maneuver[] = [];
  for (const key of Object.keys(grid)) {
    const row = grid[key];
    if (!Array.isArray(row)) continue;
    const speed = Number(key);
    row.forEach((c, col) => { if (c) out.push({ speed, col, color: c as MoveColor, grid: kind }); });
  }
  return out;
}

const TARGET_COL: Record<Dir, number> = { F: 2, FL: 1, FR: 3, L: 0, R: 4, B: 5 };

/** Escolhe a manobra que mais aproxima o arco frontal do inimigo, sem sair da mesa. */
export function chooseManeuver(u: Unit, s: Situation, rng: Rng): Maneuver | null {
  const all = availableManeuvers(u);
  if (!all.length) return null;
  const hasSpecial = all.some((m) => m.col === 5);
  let want = TARGET_COL[s.dir];
  if (want === 5 && !hasSpecial) want = rng() < 0.5 ? 0 : 4;
  const maxSpeed = Math.max(...all.map((m) => m.speed));
  let pref: number;
  if (s.dir === 'F') pref = s.dist === 1 ? 1 : s.dist === 2 ? 2 : s.dist === 3 ? 3 : maxSpeed;
  else pref = s.dist <= 2 ? 1 : 2;

  let best: Maneuver | null = null;
  let bestScore = -Infinity;
  for (const m of all) {
    if (u.tokens.exhausted && m.color === 'r' && u.uid !== 5701) continue; // Irthosjach faz vermelha exausta
    let score = 0;
    const col = m.speed <= 0 ? 2 : m.col;
    score -= Math.abs(col - want) * 3;
    if (want === 5 && m.col === 5) score += 2;
    score -= Math.abs(Math.max(m.speed, 0) - pref) * 1.5;
    if (s.dir === 'F' && s.dist === 1 && m.speed === 0) score += 1.5;
    if (m.speed === -1) score -= 3;
    score += m.color === 'g' ? (u.tokens.exhausted ? 3 : 1) : m.color === 'r' ? -2 : 0;
    if (s.edge === 'F' && (col === 2 || col === 1 || col === 3) && m.speed >= 2) score -= 6;
    if (s.edge === 'L' && (m.col === 0 || m.col === 1) && m.speed > 0) score -= 5;
    if (s.edge === 'R' && (m.col === 3 || m.col === 4) && m.speed > 0) score -= 5;
    score += rng() * 1.2;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

export const ACTION_NAME: Record<string, string> = { Dodge: tt("Esquiva"), Target: tt("Adquirir alvo"), Concentrate: tt("Concentração"), Charge: tt("Investida"), Feint: tt("Finta") };

/** Ação depois de mover. Com inimigo à frente, prepara o ataque; sem inimigo, se protege. */
export function chooseAction(u: Unit, enemyAhead: boolean, chargeGood = false): string | null {
  if (u.tokens.exhausted || !canBarAct(u)) return null;
  const has = (a: string) => u.actions.includes(a) || (a === 'Charge' && !!u.effects?.some((e) => e.uid === 1703));
  // Investida: só quando o avanço põe um inimigo ao alcance do corpo a corpo, ou quando ela não tem Alvo
  if (chargeGood && has('Charge')) return 'Charge';
  if (enemyAhead) {
    const wants = (u.specials ?? []).filter((x) => x.kind === 'attack' && !x.spent && !x.disabled && x.ready <= 0).map((x) => x.needs);
    if (wants.includes('concentrate') && has('Concentrate') && !wants.includes('target')) return 'Concentrate';
    if (has('Target')) return 'Target';
    if (has('Concentrate')) return 'Concentrate';
    if (has('Dodge')) return 'Dodge';
  } else {
    if (has('Dodge')) return 'Dodge';
    if (has('Concentrate')) return 'Concentrate';
  }
  return null;
}

export function applyAction(u: Unit, action: string | null) {
  if (action === 'Dodge') u.tokens.dodge = true;
  if (action === 'Target') u.tokens.target = true;
  if (action === 'Concentrate') u.tokens.concentrate = true;
  if (action === 'Feint') u.feinted = true;
  if (action === 'Charge') u.tokens.charge = true;
}

const ATK: AtkFace[] = ['hit', 'hit', 'hit', 'crit', 'eye', 'eye', 'blank', 'blank'];
const DEF: DefFace[] = ['dodge', 'dodge', 'dodge', 'eye', 'eye', 'blank', 'blank', 'blank'];
export const rollAttack = (n: number, rng: Rng) => Array.from({ length: Math.max(0, n) }, () => ATK[Math.floor(rng() * 8)]);
export const rollDefense = (n: number, rng: Rng) => Array.from({ length: Math.max(0, n) }, () => DEF[Math.floor(rng() * 8)]);

/** Ataque da IA: rola, usa Alvo para rolar de novo e Concentração para converter olhos. */
export function aiAttackRoll(dice: number, tokens: Tokens, rng: Rng) {
  const first = rollAttack(dice, rng);
  let final = [...first];
  const notes: string[] = [];
  if (tokens.target) {
    final = final.map((f) => (f === 'blank' || (f === 'eye' && !tokens.concentrate) ? rollAttack(1, rng)[0] : f));
    notes.push(tt("Gastou Alvo para rolar de novo os brancos") + (tokens.concentrate ? '' : tt(" e os olhos")) + '.');
  }
  // faces antes da Concentração: mostra quais acertos vieram de olhos (Dwarven Precision)
  const preConc = [...final];
  if (tokens.concentrate && final.includes('eye')) {
    final = final.map((f) => (f === 'eye' ? 'hit' : f));
    notes.push(tt("Gastou Concentração para transformar os olhos em acertos."));
  }
  return { first, final, notes, preConc, usedTarget: !!tokens.target, usedConcentrate: !!tokens.concentrate && first.concat(preConc).includes('eye') };
}

/** Defesa da IA: rola Agilidade (+1 a Alcance 4), soma Esquiva e converte olhos com Concentração. */
export function aiDefenseRoll(agility: number, range: Dist, tokens: Tokens, rng: Rng) {
  const roll = rollDefense(agility + (range === 4 ? 1 : 0), rng);
  let dodges = roll.filter((f) => f === 'dodge').length;
  const notes: string[] = [];
  if (tokens.concentrate) {
    const eyes = roll.filter((f) => f === 'eye').length;
    if (eyes) { dodges += eyes; notes.push(tt("Gastou Concentração: {0} olho(s) viraram esquiva.", eyes)); }
  }
  if (tokens.dodge) { dodges += 1; notes.push(tt("Gastou a ficha de Esquiva: +1 esquiva.")); }
  return { roll, dodges, notes };
}

/** Esquivas cancelam acertos e depois críticos; a Armadura ignora acertos normais. */
export function resolveDamage(hits: number, crits: number, dodges: number, armor: number) {
  let h = hits, c = crits, d = dodges;
  const ch = Math.min(h, d); h -= ch; d -= ch;
  const cc = Math.min(c, d); c -= cc;
  const blocked = Math.min(h, armor); h -= blocked;
  return { normal: h, crit: c, cancelled: ch + cc, blocked };
}

export interface ArcAnswer { range: Dist | 0; arc: 'F' | 'B' | 'S' } // range 0 = fora do arco

/** Escolhe alvo e arma: inimigo mais ferido ao alcance, depois o mais perto. */
export function chooseTarget(u: Unit, enemies: Unit[], answers: Record<string, ArcAnswer>) {
  let best: { target: Unit; weapon: Unit['attacks'][number]; range: Dist } | null = null;
  let bestScore = -Infinity;
  for (const e of enemies) {
    const a = answers[e.id];
    if (!a || !a.range) continue;
    for (const w of u.attacks) {
      const arcOk = (w.arc === 'Rear' ? 'B' : 'F') === a.arc;
      if (!arcOk || w.range < a.range) continue;
      if (w.type === 'Melee' && !meleeLevelOk(u, e)) continue;
      const left = e.health - e.dmg - e.crit;
      const score = -left * 2 - a.range + (w.arc === 'Forward' ? 0.5 : 0);
      if (score > bestScore) { bestScore = score; best = { target: e, weapon: w, range: a.range as Dist }; }
    }
  }
  return best;
}

/** Ordem de ativação (menor nível primeiro) ou de combate (maior primeiro); empate: quem tem a iniciativa. */
export function turnOrder(units: Unit[], phase: 'ativacao' | 'combate', initiative: 'me' | 'ai') {
  return units
    .filter((u) => u.alive)
    .sort((a, b) => {
      if (a.level !== b.level) return phase === 'ativacao' ? a.level - b.level : b.level - a.level;
      if (a.side !== b.side) return a.side === initiative ? -1 : 1;
      return 0;
    });
}

/* ---------- ataques e ações de melhoria ---------- */

export interface Special {
  uid: number;
  name: string;
  kind: 'attack' | 'heal' | 'action';
  dice: number | 'pwv' | null; // null = efeito sem rolagem de dano
  fixed: number; // dano fixo sem rolagem
  minRange: number;
  range: number;
  arc: 'F' | 'B' | '360';
  area: 'Line' | 'Cone' | 'Burst' | null;
  penetrates: boolean;
  needs: 'target' | 'concentrate' | null;
  dts: number;
  disables: boolean;
  discards: boolean;
  element: string | null;
  heal: number;
  text: string;
  slot?: string; // tipo da melhoria: Arcane, Divine, Equipment...
  ready: number; // rodadas até poder usar de novo
  spent: boolean;
  /** Ficha de desativada: só sai gastando uma Ação. */
  disabled?: boolean;
}

interface UpgradeLike { uid: number; name: string; text?: string | null; attack?: unknown; action?: unknown; range?: unknown; area?: unknown; arc?: unknown; penetrates?: unknown; dts?: unknown; element?: unknown; upgrade?: string }

/** Cartas com "Attack:" que a base marca sem ataque (Eldritch Blast, Power Word Kill, Magic Stone, Finger of Death, Whirlwind). */
const ATTACK_FIX = new Set([1605, 3810, 4207, 5408, 5105]);

export function parseSpecial(u: UpgradeLike): Special | null {
  // algumas cartas escrevem "*Action*:" e "*Attack*:" em vez de "*Action:*" e "*Attack:*"
  const t = (u.text ?? '').replace(/\s+/g, ' ').replace(/\*Action\*:/g, '*Action:*').replace(/\*Attack\*:/g, '*Attack:*');
  if (/Formation/.test(u.name) || /Soldiers? in your/.test(t)) return null;
  const isAttack = (u.attack === true || ATTACK_FIX.has(u.uid)) && /\*Attack:\*/.test(t);
  const heal = /remove up to (\d+) face down Damage Cards?/i.exec(t);
  const action = /\*Action:\*/.test(t);
  if (!isAttack && !action) return null;
  const rr = /Range (\d)\s*-\s*(\d)/.exec(t);
  const r1 = /Range (\d)/.exec(t);
  const arcRaw = String(u.arc ?? '').toLowerCase();
  const areaRaw = String(u.area ?? '').toLowerCase();
  const area = areaRaw === 'line' ? 'Line' : areaRaw === 'cone' ? 'Cone' : areaRaw === 'burst' ? 'Burst' : null;
  const nd = /\*?(\d+) Dice[\w\s]*Attack/i.exec(t);
  const fx = /inflict (\d+) normal damage/i.exec(t);
  const dts = Number(u.dts) || Number(/place (\d) \[DT\]/i.exec(t)?.[1] ?? 0);
  const el = String(u.element ?? '');
  return {
    uid: u.uid, name: u.name, kind: isAttack ? 'attack' : heal ? 'heal' : 'action',
    dice: nd ? Number(nd[1]) : /Primary Weapon/.test(t) ? 'pwv' : null,
    fixed: fx ? Number(fx[1]) : 0,
    minRange: rr ? Number(rr[1]) : 1,
    range: rr ? Number(rr[2]) : r1 ? Number(r1[1]) : Number(u.range) || 1,
    arc: arcRaw.includes('rear') ? 'B' : arcRaw === '360' || /every direction|any direction/.test(t) ? '360' : 'F',
    area,
    penetrates: u.penetrates === true || /penetrates Armor/i.test(t),
    needs: /spend your Target Token/i.test(t) ? 'target' : /spend your Concentrate Token/i.test(t) ? 'concentrate' : null,
    dts,
    disables: /Disable this Upgrade/i.test(t),
    discards: /Discard this Upgrade/i.test(t),
    element: el && el !== 'None' && el !== 'null' ? el : null,
    heal: heal ? Number(heal[1]) : 0,
    text: t,
    slot: u.upgrade,
    ready: 0,
    spent: false,
  };
}

export const isSpell = (s: Special) => s.slot === 'Arcane' || s.slot === 'Divine';
/** War Caster pronto: magia de ataque sem gastar ficha, ou +1 dado. */
export const warCasterSlot = (u: Unit) => (u.specials ?? []).find((x) => (x.uid === 5108 || x.uid === 5109) && !x.spent && !x.disabled && !(u.disabledUids ?? []).includes(x.uid)) ?? null;
const hasToken = (u: Unit, s: Special) => (s.needs !== 'target' || !!u.tokens.target) && (s.needs !== 'concentrate' || !!u.tokens.concentrate);
export const specialReady = (u: Unit, s: Special) =>
  !(isSpell(s) && !canCastSpell(u)) && !s.spent && !s.disabled && s.ready <= 0 && (hasToken(u, s) || (isSpell(s) && s.kind === 'attack' && !!warCasterSlot(u)));

/** Paga o custo do ataque: fichas de duração, desativar ou descartar, e a ficha exigida. */
export function paySpecial(u: Unit, s: Special) {
  // Twinkle and Icingdeath: a ficha de duração é opcional e só liga o +1 dado de defesa; a carta não fica indisponível
  if (s.uid === 2705) return;
  if (s.discards) s.spent = true;
  else {
    if (s.disables) s.disabled = true;
    if (s.dts) s.ready = s.dts;
  }
  // War Caster: magia de ataque sem a ficha exigida, desativando o War Caster
  if (s.needs && !hasToken(u, s) && isSpell(s)) { const wc = warCasterSlot(u); if (wc) wc.disabled = true; return; }
  if (s.needs === 'target') u.tokens.target = false;
  if (s.needs === 'concentrate') u.tokens.concentrate = false;
}

/** No fim da rodada sai uma ficha de duração de cada melhoria. */
export function tickSpecials(u: Unit) {
  for (const s of u.specials ?? []) if (s.ready > 0) s.ready -= 1;
}

const P_HIT = 3 / 8, P_CRIT = 1 / 8, P_DODGE = 3 / 8;
/** Dano esperado de um ataque com n dados contra um alvo. */
export function expectedDamage(n: number, target: Unit, penetrates: boolean, resist: boolean) {
  const hits = n * P_HIT, crits = n * P_CRIT;
  const dodges = target.agility * P_DODGE + (target.tokens.dodge ? 1 : 0) + (resist ? 1 : 0);
  const afterH = Math.max(0, hits - dodges);
  const afterC = Math.max(0, crits - Math.max(0, dodges - hits));
  const armor = penetrates ? 0 : target.armor;
  return Math.max(0, afterH - armor) + afterC;
}

export interface AttackPlan {
  label: string;
  special?: Special;
  dice: number;
  fixed: number;
  penetrates: boolean;
  element: string | null;
  area: Special['area'];
  targets: Unit[];
  range: Dist;
  level?: 'air' | 'ground';
  score: number;
  effectOnly: boolean;
}

const arcMatch = (want: 'F' | 'B' | '360', a: ArcAnswer) => want === '360' || want === a.arc;

/** Compara armas primárias e ataques de melhoria e devolve o plano com mais dano esperado. */
export function planAttack(u: Unit, enemies: Unit[], answers: Record<string, ArcAnswer>, friends: Unit[] = []): AttackPlan | null {
  const plans: AttackPlan[] = [];
  const inReach = (e: Unit, min: number, max: number, arc: 'F' | 'B' | '360') => {
    const a = answers[e.id];
    return a && a.range && a.range >= min && a.range <= max && arcMatch(arc, a) ? (a.range as Dist) : null;
  };
  for (const w of u.attacks) {
    for (const e of enemies) {
      const r = inReach(e, 1, w.range, w.arc === 'Rear' ? 'B' : w.arc === '360' ? '360' : 'F');
      if (!r || (w.type === 'Melee' && !meleeLevelOk(u, e))) continue;
      const exp = expectedDamage(u.attack, e, false, false);
      const kill = exp >= e.health - e.dmg - e.crit ? 1.5 : 0;
      plans.push({ label: w.description, dice: u.attack, fixed: 0, penetrates: false, element: null, area: null, targets: [e], range: r, score: exp + kill + (r === 4 ? -0.2 : 0), effectOnly: false });
    }
  }
  for (const s of u.specials ?? []) {
    if (s.kind !== 'attack' || !specialReady(u, s)) continue;
    const dice = s.dice === 'pwv' ? u.attack : s.dice ?? 0;
    const effectOnly = !dice && !s.fixed;
    const hit = enemies.filter((e) => inReach(e, s.minRange, s.range, s.arc));
    if (!hit.length) continue;
    const value = (e: Unit) => (s.fixed ? s.fixed : effectOnly ? 0.9 : expectedDamage(dice, e, s.penetrates, !!s.element && e.element === s.element));
    // custo de usar: carta descartada vale mais guardar para um bom momento
    const cost = s.discards ? 1 : s.disables || s.dts ? 0.3 : 0;
    if (s.area) {
      // a área pega todo mundo no nível escolhido, aliadas também: cada aliada atingida pesa contra
      const near = friends.filter((f) => inReach(f, s.minRange, s.range, s.arc));
      const sum = (l: Unit[]) => l.reduce((t, e) => t + value(e), 0);
      const lvl = (air: boolean) => ({ level: air ? 'air' as const : 'ground' as const, foes: hit.filter((e) => e.air === air), pals: near.filter((f) => f.air === air) });
      const score = (o: ReturnType<typeof lvl>) => sum(o.foes) - sum(o.pals) * 1.3 - o.pals.length * 0.5;
      const pick = [lvl(true), lvl(false)].filter((o) => o.foes.length).sort((a, b) => score(b) - score(a))[0];
      if (!pick || score(pick) <= 0) continue;
      const list = [...pick.foes, ...pick.pals];
      const r = Math.min(...pick.foes.map((e) => answers[e.id].range as number)) as Dist;
      plans.push({ label: s.name, special: s, dice, fixed: s.fixed, penetrates: s.penetrates, element: s.element, area: s.area, targets: list, range: r, level: pick.level, score: score(pick) - cost + 0.2, effectOnly });
    } else {
      for (const e of hit) {
        plans.push({ label: s.name, special: s, dice, fixed: s.fixed, penetrates: s.penetrates, element: s.element, area: null, targets: [e], range: answers[e.id].range as Dist, score: value(e) - cost, effectOnly });
      }
    }
  }
  if (!plans.length) return null;
  plans.sort((a, b) => b.score - a.score);
  return plans[0];
}

/** Melhoria de cura que a IA pode usar como ação, se valer a pena. */
export function healOption(u: Unit) {
  if (!canAct(u)) return null;
  const s = (u.specials ?? []).find((x) => x.kind === 'heal' && specialReady(u, x));
  if (!s || u.dmg < Math.min(2, s.heal)) return null;
  return s;
}
