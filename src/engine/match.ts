// Partida digital contra a IA: a mesa virtual é o tabuleiro, o app move as bases e rola todos os dados.
// A IA escolhe as manobras antes do jogador e só enxerga as posições na mesa, nunca os discos dele.

import type { Legion } from './engine';
import { aiCreatureAction, afterManeuver, applyCritToHit, attackMods, doCreatureAction, modifyAttack, modifyDefense, staticBonus, type AttackCtx, type Mods } from './abilities';
import { aiCardAction, applyCrit, canAct, canAttack, canBarAct, deepWoundCheck, doCardAction, effAgility, effArmor, effAttack, endPhaseCards, type DrawLog } from './damage';
import {
  ACTION_NAME, rollAttack, aiAttackRoll, aiDefenseRoll, applyAction, availableManeuvers, chooseAction, isSpell, warCasterSlot, maneuverLabel, meleeLevelOk, parseSpecial, paySpecial, planAttack,
  resolveDamage, specialReady, swooping, tickSpecials, turnOrder, type AtkFace, type DefFace, type Dist, type Maneuver, type Rng, type Special, type Unit,
} from './opponent';
import { applyManeuver, arcsFromTable, band, baseDistance, BOARD, deploy, fwd, inArc, moveOnTable, offBoard, overlaps, planOnTable, right, sizeOf, SPEED_LEN, TEMPLATE_W, templateHit, type BumpChoice, type Pose, type Pt } from './table';
import { hooksFor, type ScState } from './scenarioHooks';
import {
  afterSpellHit, commandedBy, directSpell, directTargetOk, isZoneSpell, maxSpeedFor, onDamaged, placeZone, spellCombat, spellEndPhase, spellFrozen,
  spellNoAction, spellNoAltitude, spellNote, zoneText, type Zone,
} from './spellEffects';
import {
  afterAttackFx, aiUpgradeChoice, attackBlock, counterspell, deathWard, hellishRebuke, doUpgradeAction, endPhaseEffects, immuneTo, invisible, meleeBonusRange, noTail, onAltitude,
  onMeleeDeclared, reduceDamage,
} from './upgradeActions';
import { tt } from '../i18n/t';

export type Phase = 'posicionar' | 'planejar' | 'ativar' | 'combate' | 'acabou';

export interface AttackHit {
  target: string; first: AtkFace[]; atk: AtkFace[]; def: DefFace[]; dodges: number;
  normal: number; crit: number; blocked: number; cancelled: number; notes: string[]; effect?: string;
  /** Para a tela de combate: quem foi atingido e a Vida antes e depois. */
  targetUid?: number; targetSide?: 'me' | 'ai'; hpBefore?: number; hpAfter?: number; hpMax?: number; defeated?: boolean;
}
export interface AttackReport {
  attacker: string; side: 'me' | 'ai'; weapon: string; hits: AttackHit[]; drawn: DrawLog[]; text?: string;
  attackerUid?: number; element?: string | null; kind?: 'Melee' | 'Ranged'; area?: string | null; special?: boolean;
}

/** O que a tela mostra no centro: a virada de fase ou o disco revelado, o movimento e a ação de uma criatura. */
export type GameEvent =
  | { kind: 'phase'; seq: number; title: string; sub: string }
  | { kind: 'move'; seq: number; unitId: string; side: 'me' | 'ai'; name: string; plan?: Maneuver; from?: Pose; path: Pt[]; to?: Pose; bumped: boolean; over?: boolean; off: boolean; action?: string; actionKey?: string };

/** Escolha pendente do jogador: a voadora dele terminou sobre criatura no solo (p. 27). */
export interface BumpPick { unitId: string; names: string; opts: { id: BumpId; pose: Pose }[]; picked: BumpId; flown: string[] }
export type BumpId = 'past' | 'front' | 'past180' | 'front180';
/** Pivô: para onde a criatura gira, no lugar. */
export type PivotId = 'stay' | 'left' | 'right' | 'back';
export interface PivotPick { unitId: string; opts: { id: PivotId; pose: Pose }[]; picked: PivotId }

export interface Game {
  /** Voadora do jogador que terminou sobre criatura no solo: ele escolhe parar na frente ou passar. */
  bump?: BumpPick | null;
  /** Pivô do jogador esperando a escolha da nova frente. */
  pivot?: PivotPick | null;
  round: number;
  phase: Phase;
  step: number;
  units: Unit[];
  poses: Record<string, Pose>;
  initiative: 'me' | 'ai';
  myPlans: Record<string, Maneuver | null>;
  log: string[];
  feed: string[];
  deck?: string[];
  cardSeq?: number;
  report?: AttackReport | null;
  /** Unidade do jogador esperando a ação depois de mover. */
  awaitingAction?: string | null;
  event?: GameEvent | null;
  eventSeq?: number;
  /** Aventura em jogo, com as fichas e os contadores dela. */
  sc?: ScState | null;
  /** Criatura que ainda ataca de novo neste passo do combate (ataque grátis de armadilha, Haste, Close Quarters). */
  extraTurn?: string | null;
  /** Fichas de estouro de magias na mesa (Ice Storm, Cloudkill, Entangle, Web...). */
  zones?: Zone[] | null;
  /** Ataques em sequência da criatura da vez: garras do Close Quarters, 2º ataque do Haste, ataque a mais do Wise Counselor. */
  chain?: { unitId: string; round: number; queue: ChainStep[] } | null;
  /** Dificuldade da IA (padrão: normal). */
  diff?: Difficulty;
  /** Números da partida, para a tela final. */
  stats?: GameStats;
  /** Dados para o histórico: modo, legiões e se a partida já foi gravada. */
  meta?: MatchMeta;
}

export interface MatchMeta {
  /** Identificador da partida, para não gravar a mesma duas vezes. */
  id: string;
  mode: 'livre' | 'aventura';
  myName: string;
  myCode: string;
  aiCode: string;
  startedAt: string;
  /** Já foi para o histórico (terminada ou abandonada). */
  saved?: boolean;
}

export type Difficulty = 'facil' | 'normal' | 'dificil';
export const DIFFICULTY: Record<Difficulty, { label: string; sub: string; noise: number; caution: number; randomAttack: number }> = {
  facil: { label: tt("Aprendiz"), sub: tt("manobras mais soltas, às vezes escolhe mal o alvo"), noise: 5, caution: 0.6, randomAttack: 0.5 },
  normal: { label: tt("Veterano"), sub: tt("o jogo da IA de sempre"), noise: 0.6, caution: 1.2, randomAttack: 0 },
  dificil: { label: tt("Lenda"), sub: tt("manobra com mais cuidado e quase sem acaso"), noise: 0.1, caution: 1.7, randomAttack: 0 },
};
export interface GameStats {
  dealt: { me: number; ai: number };
  crits: { me: number; ai: number };
  attacks: { me: number; ai: number };
  /** Dano por golpe, com o lado: chave "lado|nome". */
  weapons: Record<string, number>;
}
const blankStats = (): GameStats => ({ dealt: { me: 0, ai: 0 }, crits: { me: 0, ai: 0 }, attacks: { me: 0, ai: 0 }, weapons: {} });

const announce = (g: Game, e: Omit<Extract<GameEvent, { kind: 'phase' }>, 'seq'> | Omit<Extract<GameEvent, { kind: 'move' }>, 'seq'>) => {
  g.eventSeq = (g.eventSeq ?? 0) + 1;
  g.event = { ...e, seq: g.eventSeq } as GameEvent;
};

export function unitsFrom(legion: Legion, side: 'ai' | 'me'): Unit[] {
  return legion.creatures.map((c, i) => {
    const uids = c.equipped.filter(Boolean).map((u) => u!.uid);
    const bonus = staticBonus(uids);
    // Giant Vulture: a criatura de solo passa a voar e, no ar, usa o disco do abutre
    const vul = ((c.equipped.find((x) => x?.uid === 4003)?.data as { movement?: { flight?: unknown } } | undefined)?.movement?.flight ?? null) as NonNullable<Unit['movement']>['flight'] | null;
    return {
      id: `${side}${i}`, side, uid: c.uid, name: c.name, level: c.level, attack: c.attack,
      agility: c.agility + bonus.agility, health: c.health + bonus.health, armor: c.baseArmorWithUpgrades(),
      flyer: c.flyer || vul !== null, movement: vul ? { ...c.movement, flight: vul } : c.movement, mountFlyer: !c.flyer && vul !== null,
      attacks: c.data.primary_attacks, actions: c.actions,
      upgrades: c.equipped.filter(Boolean).map((u) => u!.name), upgradeUids: uids,
      dmg: 0, crit: 0, alive: true, air: c.flyer || vul !== null, tokens: {}, element: c.element, base: c.base,
      alignment: c.alignment, identifiers: c.identifiers, unique: !!(c.data as { unique?: boolean }).unique,
      specials: [
        ...c.equipped.filter(Boolean).map((x) => parseSpecial(x!.data as never)).filter(Boolean) as Special[],
        // melhorias sem "Ação:" que guardam fichas de duração: Saddle of the Cavalier e Evil Sorcerer
        ...c.equipped.filter((x) => x && DT_SLOTS.includes(x.uid)).map((x) => dtSlot(x!.uid, x!.name, x!.data as { upgrade?: string; text?: string })),
      ],
      riders: c.equipped.filter(Boolean).map((x) => (x!.data as { classtype?: string }).classtype ?? '').filter((t) => /rider|mount/i.test(t)),
      gear: c.equipped.filter((x) => x && (x.data as { upgrade?: string }).upgrade === 'Equipment').map((x) => x!.uid),
    };
  }).map((u) => { buletteAir(u); return u; });
}

// melhorias sem "Ação:" e sem "Ataque:" cujo estado (desativada, descartada, fichas) o simulador acompanha:
// Saddle of the Cavalier, Evil Sorcerer, Counterspell, Hellish Rebuke, War Caster e Spell Sniper
// e as que reagem a sobrepor bases: Bulette, Aggressive Surge, Focused; e Slammed (2 fichas de duração)
// e as da Finta: Sadistic Coward, Stealth, Ambush, Sweep, Exploit Weakness, Skulk
const DT_SLOTS = [4708, 4709, 4710, 3306, 2307, 1308, 5108, 5109, 5110, 5111, 3604, 3005, 3105, 2503, 2006, 4007, 4506, 5106, 5505, 5504];
/** Carta passiva ainda em jogo (não descartada nem desativada). */
const liveSlot = (u: Unit, uid: number) => (u.specials ?? []).find((x) => x.uid === uid && !x.spent && !x.disabled && !(u.disabledUids ?? []).includes(uid)) ?? null;
/** Bulette: se ela estiver no ar, a carta é descartada (mesmo desativada). */
function buletteAir(u: Unit): string {
  const s = (u.specials ?? []).find((x) => x.uid === 3604 && !x.spent);
  if (!s || !(u.flyer && u.air)) return '';
  s.spent = true;
  return tt("{0} ficou no ar e descartou a Bulette", u.name);
}
/** Giant Vulture desativado: a criatura que só voava pela montaria pousa na hora, em segurança, e não decola mais. */
export function vultureCheck(g: Game): string[] {
  const out: string[] = [];
  for (const u of g.units) {
    if (!u.mountFlyer) continue;
    const live = !(u.disabledUids ?? []).includes(4003);
    if (u.flyer === live) continue;
    u.flyer = live;
    if (!live && u.air) {
      u.air = false; u.swoop = false;
      if (u.alive && g.poses[u.id]) out.push(tt("{0}: o Giant Vulture foi desativado e ela pousou em segurança", u.name));
    }
  }
  for (const l of out) { g.log.push(`${l}.`); g.feed.push(`${l}.`); }
  return out;
}
/** Spell Sniper pronto: +1 de alcance numa magia. */
export const sniperSlot = (u: Unit) => (u.specials ?? []).find((x) => (x.uid === 5110 || x.uid === 5111) && !x.spent && !x.disabled && !(u.disabledUids ?? []).includes(x.uid)) ?? null;
export const dtSlot = (uid: number, name: string, d: { upgrade?: string; text?: string }): Special => ({
  uid, name, kind: 'action', dice: null, fixed: 0, minRange: 1, range: 0, arc: 'F', area: null, penetrates: false, element: null,
  needs: null, discards: false, disables: false, dts: uid === 3306 ? 3 : 2, slot: d.upgrade ?? '', text: d.text ?? '', heal: 0, ready: 0, spent: false,
});

/** Saddle of the Cavalier pronta, com o cavaleiro ou a montaria que ela pede. */
export function saddleSlot(u: Unit): Special | null {
  const need: Record<number, (t: string) => boolean> = {
    4710: (t) => t.startsWith('Dragonrider'),
    4709: (t) => /Rider/.test(t) && !t.startsWith('Dragonrider'),
    4708: (t) => /Mount/.test(t),
  };
  const s = (u.specials ?? []).find((x) => need[x.uid] && !x.spent && !x.disabled && x.ready <= 0 && !(u.disabledUids ?? []).includes(x.uid));
  return s && (u.riders ?? []).some(need[s.uid]) ? s : null;
}

/** Iniciativa: fica com a legião de menos pontos; no empate, sorteio. */
export function newGame(me: Legion, ai: Legion, rng: Rng = Math.random): Game {
  const units = [...unitsFrom(me, 'me'), ...unitsFrom(ai, 'ai')];
  const a = me.totalCost(), b = ai.totalCost();
  const initiative = a < b ? 'me' : b < a ? 'ai' : rng() < 0.5 ? 'me' : 'ai';
  return {
    round: 1, phase: 'posicionar', step: 0, units, poses: deploy(units), initiative, myPlans: {},
    log: [tt("Partida iniciada. Iniciativa: {0} ({1} contra {2} pontos).", initiative === 'me' ? tt('sua') : tt("da IA"), a, b)], feed: [],
  };
}

export const left = (u: Unit) => Math.max(0, u.health - u.dmg - u.crit);
const alive = (g: Game, side?: 'me' | 'ai') => g.units.filter((u) => u.alive && (!side || u.side === side));
/** Aliadas na mesa (sem a própria criatura), que um ataque em área também pode pegar. */
const alliesOnTable = (g: Game, u: Unit) => g.units.filter((x) => x.alive && left(x) > 0 && x.side === u.side && x.id !== u.id && !x.escaped && g.poses[x.id]);
const enemiesOf = (g: Game, u: Unit) => {
  const h = hooksFor(g);
  return g.units.filter((x) => x.alive && left(x) > 0 && x.side !== u.side && g.poses[x.id] && (!h?.targetable || h.targetable(g, u, x)));
};
export const isActive = (u: Unit) => u.alive && !u.fixed;
/** Parada nesta rodada pelo cenário (ataque surpresa). */
export const isFrozen = (g: Game, u: Unit) => u.frozenRound === g.round || spellFrozen(g, u);

/** Confere os objetivos da aventura; quando alguém cumpre o seu, a partida acaba. */
export function scCheck(g: Game, final = false) {
  const h = hooksFor(g);
  if (!h || !g.sc || g.sc.result) return !!g.sc?.result;
  const r = h.check(g, final);
  if (r) { g.sc.result = r; g.phase = 'acabou'; g.awaitingAction = null; g.log.push(tt("Fim da aventura: {0}", r.text)); }
  return !!r;
}

/* ---------- planejamento ---------- */

/** A IA gira os discos dela olhando só a mesa. Os discos do jogador ainda não existem nesse momento. */
export function startPlanning(g: Game, rng: Rng = Math.random) {
  g.phase = 'planejar'; g.step = 0; g.myPlans = {}; g.feed = []; g.report = null;
  vultureCheck(g);
  for (const u of g.units) u.maxSpeed = u.alive ? maxSpeedFor(g, u) : undefined;
  for (const u of alive(g, 'ai').filter(isActive)) u.plan = autoPlan(g, u, rng) ?? undefined;
  // Command e Charm: a IA escolhe a manobra da criatura do jogador que ela controla
  for (const u of alive(g, 'me').filter(isActive)) if (!isFrozen(g, u) && commandedBy(g, u) === 'ai') g.myPlans[u.id] = commandPlan(g, u);
  announce(g, { kind: 'phase', title: tt("Rodada {0} · Planejamento", g.round), sub: tt("A IA já girou os discos dela, olhando só a mesa. Agora gire os seus, um por um.") });
}

/** A manobra que a IA escolheria para esta criatura, com as dicas do cenário. */
export function autoPlan(g: Game, u: Unit, rng: Rng = Math.random) {
  if (isFrozen(g, u)) return null;
  const h = hooksFor(g);
  const hint = h?.plan?.(g, u) ?? {};
  const d = DIFFICULTY[g.diff ?? 'normal'];
  return planOnTable(u, g.units, g.poses, rng, {
    foes: enemiesOf(g, u), solids: h?.solids?.(g, u), allow: h?.allow ? (m) => h.allow!(g, u, m) : undefined,
    noise: d.noise, caution: d.caution, ...hint,
  });
}

/** Ações da aventura que a criatura do jogador pode fazer agora. */
export const scActions = (g: Game, u: Unit) => (u.noActionRound ? [] : hooksFor(g)?.actions?.(g, u) ?? []);
/** A manobra é permitida pelo cenário nesta posição? */
export const scAllows = (g: Game, u: Unit, m: Maneuver) => hooksFor(g)?.allow?.(g, u, m) ?? true;

export const allPlanned = (g: Game) => plannable(g).every((u) => g.myPlans[u.id] !== undefined);

/** Discos que o jogador gira nesta rodada: as criaturas dele e as da IA que ele controla com Command ou Charm. */
export const plannable = (g: Game) => [
  ...alive(g, 'me').filter((u) => isActive(u) && !isFrozen(g, u) && commandedBy(g, u) !== 'ai'),
  ...alive(g, 'ai').filter((u) => isActive(u) && !isFrozen(g, u) && commandedBy(g, u) === 'me'),
];
/** A criatura do jogador está sob Command ou Charm da IA. */
export const controlledByAi = (g: Game, u: Unit) => u.side === 'me' && commandedBy(g, u) === 'ai';

/** Manobra que quem comanda escolhe: a que deixa menos inimigos dele no arco frontal da criatura comandada. */
function commandPlan(g: Game, u: Unit): Maneuver | null {
  const foes = enemiesOf(g, u);
  let best: { m: Maneuver; score: number } | null = null;
  for (const m of availableManeuvers(u)) {
    const r = moveOnTable(u, m, g.poses, g.units, hooksFor(g)?.solids?.(g, u));
    if (offBoard(r.pose, sizeOf(u))) continue;
    const arcs = arcsFromTable(u, foes, { ...g.poses, [u.id]: r.pose });
    const score = Object.values(arcs).filter((a) => a.arc === 'F' && a.range && a.range <= 3).length * 2 + (m.color === 'r' ? 1 : 0) - (m.color === 'r' ? 0 : 0.1);
    if (!best || score < best.score) best = { m, score };
  }
  return best?.m ?? null;
}

/* ---------- altitude ---------- */

export type AltChoice = 'stay' | 'swoop' | 'unswoop' | 'land' | 'takeoff';
export interface AltOption { id: AltChoice; label: string; sub: string }

/** Mudanças de altitude que a criatura pode fazer depois de mover: uma por rodada, mesmo exausta ou depois de Pivô. */
export function altitudeOptions(g: Game, u: Unit): AltOption[] {
  if (!u.alive || !u.flyer || u.obj || u.altRound === g.round || !g.poses[u.id] || isFrozen(g, u) || spellNoAltitude(g, u)) return [];
  let out: AltOption[];
  if (!u.air) out = [
    { id: 'stay', label: tt("Continuar no solo"), sub: tt("usa o disco de solo na próxima rodada") },
    { id: 'takeoff', label: tt("Decolar"), sub: tt("volta ao ar e usa o disco de voo na próxima rodada") },
  ];
  else if (swooping(u)) out = [
    { id: 'stay', label: tt("Continuar em rasante"), sub: tt("segue trocando golpes com o solo e com o ar") },
    { id: 'unswoop', label: tt("Subir"), sub: tt("sai do rasante e volta a voar alto") },
    { id: 'land', label: tt("Pousar"), sub: tt("vai para o solo e usa o disco de solo na próxima rodada") },
  ];
  else out = [
    { id: 'stay', label: tt("Continuar voando"), sub: tt("fica no ar, fora do alcance do corpo a corpo de quem está no solo") },
    { id: 'swoop', label: tt("Rasante"), sub: tt("continua no ar, mas ataca e é atacada corpo a corpo por criaturas no solo e no ar") },
    { id: 'land', label: tt("Pousar"), sub: tt("vai para o solo e usa o disco de solo na próxima rodada") },
  ];
  const h = hooksFor(g);
  return h?.altitude ? out.filter((o) => o.id === 'stay' || h.altitude!(g, u, o.id)) : out;
}

/** Aplica a mudança de altitude. Devolve a frase para o histórico (vazia se nada mudou). */
export function changeAltitude(g: Game, u: Unit, c: AltChoice): string {
  if (c === 'stay' || !altitudeOptions(g, u).some((o) => o.id === c)) return '';
  u.altRound = g.round;
  const clearSc = () => { if (u.sc?.swoop) u.sc = { ...u.sc, swoop: false }; };
  if (c === 'swoop') u.swoop = true;
  if (c === 'unswoop') { u.swoop = false; clearSc(); }
  if (c === 'land') { u.air = false; u.swoop = false; clearSc(); }
  if (c === 'takeoff') { u.air = true; if (hooksFor(g)?.swoopOnTakeoff) u.swoop = true; }
  onAltitude(g, u);
  const txt = { swoop: tt("deu um rasante"), unswoop: tt("saiu do rasante e voltou a voar alto"), land: tt("pousou"), takeoff: hooksFor(g)?.swoopOnTakeoff ? tt("decolou em rasante") : tt("decolou") }[c];
  const bu = c === 'takeoff' ? buletteAir(u) : '';
  return [txt, ...(bu ? [bu] : []), ...(hooksFor(g)?.afterAltitude?.(g, u, c) ?? [])].join('; ');
}

/** Quantos inimigos a criatura conseguiria atacar daqui, numa altitude. */
function targetsAt(g: Game, u: Unit, air: boolean, swoop: boolean) {
  const me = { ...u, air, swoop };
  const foes = enemiesOf(g, u);
  const arcs = arcsFromTable(u, foes, g.poses);
  return foes.filter((e) => {
    const r = arcs[e.id];
    if (!r?.range) return false;
    const prim = u.attacks.some((a) => r.range <= a.range && (a.arc === 'Rear' ? r.arc === 'B' : r.arc === 'F') && (a.type !== 'Melee' || meleeLevelOk(me, e)));
    const spec = (u.specials ?? []).some((s) => s.kind === 'attack' && specialReady(u, s) && r.range >= s.minRange && r.range <= s.range && (s.arc === '360' || s.arc === r.arc) && (!/Melee/.test(s.text) || meleeLevelOk(me, e)));
    return prim || spec;
  }).length;
}

/** A IA decide a altitude depois de mover: busca o nível em que tem mais alvos, sem se expor à toa. */
export function aiAltitude(g: Game, u: Unit): AltChoice {
  const opts = altitudeOptions(g, u);
  if (opts.length <= 1) return 'stay';
  let best: { id: AltChoice; score: number } = { id: 'stay', score: -Infinity };
  for (const o of opts) {
    const air = o.id === 'land' ? false : o.id === 'takeoff' ? true : u.air;
    const swoop = o.id === 'swoop' || (o.id === 'stay' && swooping(u)) || (o.id === 'takeoff' && !!hooksFor(g)?.swoopOnTakeoff);
    let score = targetsAt(g, u, air, swoop) * 2;
    if (o.id === 'stay') score += 0.6;
    if (o.id === 'swoop') score -= 0.8;
    if (o.id === 'land') score -= u.uid === 2401 ? 0 : 2.5; // Malebolge rola +2 dados no solo
    if (o.id === 'takeoff') score += 0.8;
    if (score > best.score) best = { id: o.id, score };
  }
  return best.id;
}

/* ---------- ativação ---------- */

export const activationOrder = (g: Game) => turnOrder(g.units.filter((u) => !u.fixed), 'ativacao', g.initiative);
export const combatOrder = (g: Game) => {
  const h = hooksFor(g);
  const list = turnOrder(g.units.filter((u) => !u.obj || u.attacks.length > 0), 'combate', g.initiative);
  return h?.combatLast ? [...list.filter((u) => !h.combatLast!(u)), ...list.filter((u) => h.combatLast!(u))] : list;
};

/** Põe a base de volta dentro da mesa, perto de onde saiu, virada para o centro. */
export function bounceBack(p: Pose, s: number): Pose {
  const m = s / 2 + 8;
  const x = Math.max(m, Math.min(BOARD - m, p.x)), y = Math.max(m, Math.min(BOARD - m, p.y));
  const a = Math.round((Math.atan2(BOARD / 2 - x, -(BOARD / 2 - y)) * 180) / Math.PI);
  return { x, y, a };
}

function moveUnit(g: Game, u: Unit, rng: Rng): { line: string; plan?: Maneuver; from?: Pose; path: Pt[]; to?: Pose; bumped: boolean; over: boolean; off: boolean } {
  let plan = isFrozen(g, u) ? undefined : u.side === 'ai' ? g.myPlans[u.id] ?? u.plan : g.myPlans[u.id] ?? undefined;
  let line = `${u.name}: `;
  const from = g.poses[u.id];
  // Drizzt soma +1 à velocidade de manobra que não é Pivô; Chuth soma +1 à Ré. Só quando não tira a criatura da mesa.
  if (plan && from && ((u.uid === 2701 && plan.speed >= 1) || (u.uid === 5001 && plan.speed < 0))) {
    const up = { ...plan, speed: plan.speed + (plan.speed < 0 ? -1 : 1) };
    const test = moveOnTable(u, up, g.poses, g.units, hooksFor(g)?.solids?.(g, u));
    if (!offBoard(test.pose, sizeOf(u))) { plan = up; line += tt("{0} somou +1 à velocidade; ", u.uid === 2701 ? tt("Drizzt") : tt("Chuth")); }
  }
  let path: Pt[] = [], bumped = false, over = false;
  if (plan && from) {
    const h = hooksFor(g);
    const r = moveOnTable(u, plan, g.poses, g.units, h?.solids?.(g, u));
    // voadora sobre criatura no solo: parar na frente ou passar (e, na Volta, girar ou não)
    let bumpTxt = '';
    let flownLater = false;
    if (r.choice) {
      const opts = bumpOptions(r.choice);
      const under = g.units.filter((x) => x.alive && x.id !== u.id && g.poses[x.id] && onGround(x) && overlaps(applyManeuver(from, r.choice!.kturn ? { speed: plan.speed, col: 2 } : plan, sizeOf(u)).pose, sizeOf(u), [{ p: g.poses[x.id], s: sizeOf(x) }]));
      const names = under.map((x) => x.name).join(', ') || tt("uma peça no solo");
      if (u.side === 'me' && !controlledByAi(g, u) && opts.length > 1) {
        const def = opts[0];
        g.bump = { unitId: u.id, names, opts, picked: def.id, flown: under.map((x) => x.id) };
        flownLater = true;
      } else {
        const pick = aiBumpPick(g, u, opts);
        const wasOver = r.over;
        r.pose = pick.pose; r.over = pick.id.startsWith('past');
        if (wasOver && !r.over) r.path = r.path.slice(0, -1);
        bumpTxt = r.over ? tt(", voou por cima de {0}", names) : tt(", parou na frente de {0}", names);
        if (pick.id.endsWith('180')) bumpTxt += tt(" e girou 180°");
      }
    }
    path = r.path;
    bumped = r.bumped; over = r.over;
    // Atropelo: no solo, passar por um inimigo no solo pede o teste
    const ideal = applyManeuver(from, plan, sizeOf(u)).pose;
    const ov = overrun(g, u, from, ideal, r.pose, r.path, rng);
    if (ov.stopped) { bumped = true; over = false; }
    g.poses[u.id] = ov.pose;
    line += `${maneuverLabel(plan)} (${plan.color === 'g' ? tt('verde') : plan.color === 'r' ? tt('vermelha') : tt('branca')})${ov.stopped ? '' : bumpTxt ? bumpTxt : flownLater ? tt(", terminou sobre uma criatura no solo (você escolhe onde ela fica)") : r.bumped ? tt(", bateu em outra base e parou antes (a ação continua valendo)") : ''}`;
    for (const n of ov.notes) line += `; ${n}`;
    const flown = r.over && !flownLater ? g.units.filter((x) => x.alive && x.id !== u.id && g.poses[x.id] && onGround(x) && overlaps(ideal, sizeOf(u), [{ p: g.poses[x.id], s: sizeOf(x) }])) : [];
    for (const n of afterOverlap(g, u, ov.through, [], flown, false)) line += `; ${n}`;
    afterManeuver(u, plan.color);
    u.lastSpeed = plan.speed;
    // Pivô: fica no lugar e escolhe a nova frente; sem ação nesta rodada e quem a ataca rola +1 dado
    if (plan.speed === 0 && u.alive) {
      u.pivotRound = g.round; u.noActionRound = true;
      const opts = pivotOptions(g, u);
      if (u.side === 'me' && !controlledByAi(g, u) && opts.length > 1) g.pivot = { unitId: u.id, opts, picked: 'stay' };
      else {
        const pick = opts.reduce((a, b) => (posScore(g, u, b.pose) > posScore(g, u, a.pose) + 0.01 ? b : a), opts[0]);
        if (pick) { g.poses[u.id] = pick.pose; line += `, ${pivotTxt(pick.id)}`; }
      }
      line += tt("; ficha de Pivô: sem ação e +1 dado de ataque contra ela nesta rodada");
    }
    if (offBoard(r.pose, sizeOf(u))) {
      const how = h?.offBoard?.(g, u, r.pose) ?? 'defeat';
      if (how === 'defeat') { u.alive = false; line += tt(', saiu da mesa e foi derrotada'); }
      else if (how === 'escape') { u.alive = false; u.escaped = true; line += tt(', saiu da área cumprindo o objetivo'); }
      else if (how === 'bounce') {
        g.poses[u.id] = bounceBack(r.pose, sizeOf(u)); u.noActionRound = true; u.defMinus = 2;
        line += tt(', bateu na parede e voltou para dentro: sem ação e 2 dados de defesa a menos nesta rodada');
      } else if (how === 'recoil') {
        g.poses[u.id] = bounceBack(r.pose, sizeOf(u));
        if (u.air && u.flyer) { u.air = false; line += tt(', bateu na parede da caverna, voltou para dentro e pousou'); } else line += tt(', bateu na parede da caverna e voltou para dentro');
      } else line += tt(', atravessou a parede e reapareceu do outro lado com uma ficha de Exaustão');
    }
    if (u.alive && h?.afterMove) for (const n of h.afterMove(g, u, path, rng)) line += `; ${n}`;
    if (u.alive && u.uid === 2101) line += vakkaHelp(g, u);
  } else line += tt('ficou parada');
  return { line, plan, from, path, to: g.poses[u.id], bumped, over, off: !u.alive };
}

/** Vakka: depois de mover, 1 aliada a Alcance 1-2 faz uma ação da barra de graça. */
function vakkaHelp(g: Game, u: Unit): string {
  const p = g.poses[u.id];
  if (!p) return '';
  for (const x of g.units) {
    if (!x.alive || x.side !== u.side || x.id === u.id || !g.poses[x.id] || isFrozen(g, x)) continue;
    if ((band(baseDistance(p, sizeOf(u), g.poses[x.id], sizeOf(x))) || 9) > 2) continue;
    const ahead = Object.values(arcsFromTable(x, enemiesOf(g, x), g.poses)).some((v) => v.arc === 'F' && v.range && v.range <= 3);
    const act = chooseAction(x, ahead);
    if (!act) continue;
    applyAction(x, act);
    return tt("; Vakka deu a {0} uma ação grátis: {1}", x.name, ACTION_NAME[act] ?? act);
  }
  return '';
}

function aiAction(g: Game, u: Unit, rng: Rng): string {
  const alt = isFrozen(g, u) ? '' : changeAltitude(g, u, aiAltitude(g, u));
  const act = aiPickAction(g, u, rng);
  return alt ? `${alt}; ${act}` : act;
}

function aiPickAction(g: Game, u: Unit, rng: Rng): string {
  const a = arcsFromTable(u, enemiesOf(g, u), g.poses);
  const ahead = Object.values(a).some((v) => v.arc === 'F' && v.range && v.range <= 3);
  if (u.noActionRound || isFrozen(g, u)) return tt("sem ação nesta rodada");
  if (u.tokens.exhausted) return tt("sem ação: está exausta");
  const sa = hooksFor(g)?.aiAction?.(g, u);
  if (sa) return tt("ação da aventura: {0}", sa);
  // Evil Sorcerer: magia Arcana como ação grátis antes da ação comum
  const fr = canAct(u) ? aiUpgradeChoice(g, u, 3, true) : null;
  const pre = fr ? `${doUpgradeAction(g, u, fr.key, rng)}; ` : '';
  const up = canAct(u) ? aiUpgradeChoice(g, u) : null;
  if (up) return pre + tt("ação: {0}", doUpgradeAction(g, u, up.key, rng));
  return pre + aiBarAction(g, u, rng, ahead);
}

function aiBarAction(g: Game, u: Unit, rng: Rng, ahead: boolean): string {
  const cra = canAct(u) ? aiCreatureAction(u, ahead) : null;
  if (cra) return tt("ação: {0}", doCreatureAction(u, cra.id));
  const ca = aiCardAction(u, ahead);
  if (ca) return tt("ação da carta: {0}", doCardAction(u, ca.key, rng));
  const fo = canFeintAction(g, u) && canBarAct(u) ? aiFeint(g, u) : null;
  if (fo) { lastAiAction = 'Feint'; return tt("ação {0}", doFeint(g, u, fo, rng)); }
  const act = chooseAction(u, ahead, chargeGood(g, u));
  applyAction(u, act);
  lastAiAction = act;
  let txt = act ? tt("ação {0}", ACTION_NAME[act]) : canAct(u) ? tt("sem ação") : tt("sem ação: está Atordoada");
  // Finta grátis depois da ação (Invisibility, Cloak of Invisibility, Skulk)
  const fsrc = act ? freeFeintSource(g, u, { kind: 'bar', action: act }) : null;
  const ff = fsrc ? aiFeint(g, u) : null;
  if (fsrc && ff) { if (fsrc.uid === 5504) fsrc.disabled = true; txt += `; ${tt("Finta grátis ({0})", fsrc.name)}: ${doFeint(g, u, ff, rng)}`; }
  const sv = aiSivartFree(g, u, act, ahead);
  if (sv) txt += `; ${sv}`;
  return txt;
}
let lastAiAction: string | null = null;

/** Ativa a próxima criatura da ordem: revela o disco, move e, se for da IA, faz a ação.
    A criatura do jogador para esperando a ação. Cada passo vira um evento para a tela mostrar. */
export function activateNext(g: Game, rng: Rng = Math.random) {
  if (g.phase !== 'ativar' || g.awaitingAction) return;
  const hs = hooksFor(g);
  if (g.step === 0 && hs?.activationStart && g.sc && g.sc.flags.actStart !== g.round) {
    g.sc.flags.actStart = g.round;
    for (const l of hs.activationStart(g, rng)) { g.log.push(l); g.feed.push(l); }
    if (scCheck(g)) return;
  }
  const order = activationOrder(g);
  if (g.step >= order.length) { startCombat(g, rng); return; }
  const u = order[g.step];
  vultureCheck(g);
  const mv = moveUnit(g, u, rng);
  // magias que tiram a ação: Shocking Grasp, Suggestion, Charm, Web
  const noAct = u.alive ? spellNoAction(g, u) : null;
  if (noAct && !u.noActionRound) { u.noActionRound = true; mv.line += ` (${noAct})`; }
  let action: string | undefined, actionKey: string | undefined;
  if (u.side === 'me' && u.alive && !isFrozen(g, u) && (!u.noActionRound || altitudeOptions(g, u).length > 1 || g.bump?.unitId === u.id || g.pivot?.unitId === u.id) && !scCheck(g)) {
    g.awaitingAction = u.id;
    g.feed.push(mv.line + '.'); g.log.push(mv.line + '.');
  } else {
    lastAiAction = null;
    action = u.alive ? aiAction(g, u, rng) : undefined;
    actionKey = lastAiAction ?? undefined;
    const full = action ? `${mv.line}; ${action}.` : `${mv.line}.`;
    g.feed.push(full); g.log.push(full);
    g.step += 1;
    scCheck(g);
  }
  announce(g, { kind: 'move', unitId: u.id, side: u.side, name: u.name, plan: mv.plan, from: mv.from, path: mv.path, to: mv.to, bumped: mv.bumped, over: mv.over, off: mv.off, action, actionKey });
}

/** Roda a ativação inteira de uma vez (usado nos testes e quando não há tela). */
export function runActivation(g: Game, rng: Rng = Math.random) {
  while (g.phase === 'ativar' && !g.awaitingAction) activateNext(g, rng);
}

/** Sivart (uid 1801): 1 das ações dele como ação grátis por rodada; depois recebe Exaustão.
    Ela vem depois da ação comum, porque a Exaustão impede novas ações. Devolve as ações que ele ainda pode fazer. */
export function sivartFreeOptions(g: Game, u: Unit, main?: string): string[] {
  if (u.uid !== 1801 || u.freeActRound === g.round || u.noActionRound || isFrozen(g, u) || u.tokens.exhausted || !canAct(u) || !canBarAct(u)) return [];
  return ['Dodge', 'Target', 'Concentrate', 'Charge'].filter((a) => a !== main && u.actions.includes(a) && (a !== 'Charge' || canChargeAction(g, u)));
}
/** Faz a ação grátis de Sivart e dá a Exaustão. */
export function doSivartFree(g: Game, u: Unit, action: string): string {
  if (!sivartFreeOptions(g, u).includes(action)) return '';
  applyAction(u, action);
  u.freeActRound = g.round;
  u.tokens.exhausted = true;
  return tt("ação grátis de Sivart: {0}, e recebeu Exaustão", ACTION_NAME[action] ?? action);
}
/** A IA usa a ação grátis de Sivart quando há inimigo à frente: prepara o ataque com o que ainda não tem. */
function aiSivartFree(g: Game, u: Unit, main: string | null, ahead: boolean): string {
  const opts = sivartFreeOptions(g, u, main ?? undefined);
  if (!opts.length || !ahead) return '';
  const pref = ['Target', 'Concentrate', 'Dodge'].find((a) => opts.includes(a) && !u.tokens[({ Target: 'target', Concentrate: 'concentrate', Dodge: 'dodge' } as const)[a as 'Target']]);
  return pref ? doSivartFree(g, u, pref) : '';
}

export type PlayerAction = ({ kind: 'bar'; action: string } | { kind: 'card'; key: number } | { kind: 'creature'; id: string } | { kind: 'sc'; id: string } | { kind: 'upgrade'; key: string } | { kind: 'feint'; id: string } | { kind: 'none' }) & {
  /** Finta grátis depois da ação (Invisibility, Cloak of Invisibility ou Skulk): id da opção de Finta. */
  freeFeint?: string;
  /** Ação grátis de Sivart depois da ação comum (ele recebe Exaustão). */
  sivart?: string;
};

/** Ação grátis do jogador (Evil Sorcerer): resolve e continua esperando a ação comum. */
export function playerFreeAction(g: Game, key: string, rng: Rng = Math.random) {
  const u = g.units.find((x) => x.id === g.awaitingAction);
  if (!u || !key.startsWith('f|')) return;
  const line = `${u.name}: ${doUpgradeAction(g, u, key, rng)}.`;
  g.feed.push(line); g.log.push(line);
}

/** Ação do jogador depois de mover. A mudança de altitude (se houver) vem antes da ação, como na regra. */
export function playerAction(g: Game, a: PlayerAction, rng: Rng = Math.random, alt: AltChoice = 'stay') {
  const u = g.units.find((x) => x.id === g.awaitingAction);
  if (!u) return;
  const bumpTxt = g.bump?.unitId === u.id ? finishBump(g, u) : '';
  const pivTxt = g.pivot?.unitId === u.id ? tt("Pivô: {0}", pivotTxt(g.pivot.picked)) : '';
  if (g.pivot?.unitId === u.id) g.pivot = null;
  const altTxt = [bumpTxt, pivTxt, changeAltitude(g, u, alt)].filter(Boolean).join('; ');
  let txt = tt("sem ação");
  if (u.noActionRound) { a = { kind: 'none' }; txt = tt("sem ação nesta rodada"); }
  const mainBar = a.kind === 'bar' ? a.action : undefined;
  if (a.sivart && a.sivart === mainBar) a = { ...a, sivart: undefined };
  if (a.kind === 'upgrade') txt = tt("ação: {0}", doUpgradeAction(g, u, a.key, rng));
  if (a.kind === 'bar') { applyAction(u, a.action); txt = tt("ação {0}", ACTION_NAME[a.action] ?? a.action); }
  if (a.kind === 'card') txt = tt("ação da carta: {0}", doCardAction(u, a.key, rng));
  if (a.kind === 'creature') txt = tt("ação: {0}", doCreatureAction(u, a.id));
  if (a.kind === 'sc') txt = tt("ação da aventura: {0}", hooksFor(g)?.doAction?.(g, u, a.id, rng) ?? tt("nada aconteceu"));
  if (a.kind === 'feint') { const o = feintOptions(g, u).find((x) => x.id === a.id); txt = o ? doFeint(g, u, o, rng) : tt("sem ação"); }
  if (a.freeFeint && u.alive && a.kind !== 'none') {
    const src = freeFeintSource(g, u, a);
    const o = feintOptions(g, u).find((x) => x.id === a.freeFeint);
    if (src && o) { if (src.uid === 5504) src.disabled = true; txt += `; ${tt("Finta grátis ({0})", src.name)}: ${doFeint(g, u, o, rng)}`; }
  }
  if (a.sivart && u.alive) {
    const fr = doSivartFree(g, u, a.sivart);
    if (fr) txt = a.kind === 'none' ? fr : `${txt}; ${fr}`;
  }
  const line = `${u.name}: ${altTxt ? `${altTxt}; ` : ''}${txt}.`;
  g.feed.push(line); g.log.push(line);
  g.awaitingAction = null;
  g.step += 1;
  g.event = null;
  scCheck(g);
}

/* ---------- combate ---------- */

export function startCombat(g: Game, rng: Rng = Math.random) {
  g.phase = 'combate'; g.step = 0; g.report = null; g.bump = null; g.pivot = null;
  vultureCheck(g);
  for (const l of hooksFor(g)?.beforeCombat?.(g, rng) ?? []) { g.log.push(l); g.feed.push(l); }
  if (scCheck(g)) return;
  announce(g, { kind: 'phase', title: tt("Rodada {0} · Combate", g.round), sub: tt("Do nível mais alto para o mais baixo, cada criatura ataca uma vez.") });
  for (const u of g.units) {
    u.usedOnce = false; u.onceCombat = false;
    const n = deepWoundCheck(u, rng);
    if (n) { g.log.push(n); g.feed.push(n); }
  }
}

export type ChainStep = { kind: 'claw'; target: string } | { kind: 'haste' } | { kind: 'extra' };

export interface AttackOption {
  key: string; label: string; sub: string; dice: number; fixed: number; penetrates: boolean; element: string | null;
  area: Special['area']; special?: Special; effectOnly: boolean; targets: Unit[]; ranges: Record<string, Dist>;
  kind: 'Melee' | 'Ranged'; primary: boolean;
  /** Primeiro de dois ataques do Haste (ou Rapid Reload), com 1 dado a menos. */
  haste?: boolean;
  /** Ataque de uma sequência (garra, 2º do Haste, ataque a mais): resolve um passo da fila. */
  chain?: ChainStep['kind'];
  /** Usa o Spell Sniper (+1 de alcance): desativa a carta. */
  sniper?: boolean;
  /** Dados a mais da Investida já somados em dice. */
  charge?: number;
  /** Ataque do cenário (armadilha, empurrar a carroça), resolvido pelo gancho da aventura. */
  sc?: string;
}

const AREA_PT: Record<string, string> = { Line: tt('linha'), Cone: tt('cone'), Burst: tt('estouro') };

/** Haste e Rapid Reload: dois ataques com arma primária no lugar de um. */
const hasteFx = (u: Unit) => u.effects?.find((e) => e.uid === 123 || e.uid === 206);

/** Linha de baixo de um ataque primário, com outro número de dados. */
const primSub = (o: AttackOption, dice: number) => {
  const t = o.targets[0];
  return tt("contra {0} · Alcance {1} · {2} dados", t.name, o.ranges[t.id], dice) + (/traseiro|rear/i.test(o.sub) ? tt(" · arco traseiro") : '');
};

/** Passo atual da sequência de ataques da criatura, se houver. */
export function chainStep(g: Game, u: Unit): ChainStep | null {
  const c = g.chain;
  return c && c.unitId === u.id && c.round === g.round && c.queue.length ? c.queue[0] : null;
}

/** Opções de um passo da sequência. */
function chainOptions(g: Game, u: Unit, st: ChainStep): AttackOption[] {
  if (!u.alive || !canAttack(u) || attackBlock(g, u)) return [];
  if (st.kind === 'claw') {
    const t = g.units.find((x) => x.id === st.target);
    if (!t || !t.alive || left(t) <= 0 || !g.poses[t.id] || !g.poses[u.id]) return [];
    const r = (band(baseDistance(g.poses[u.id], sizeOf(u), g.poses[t.id], sizeOf(t))) || 1) as Dist;
    const dice = Math.max(0, effAttack(u) - 2);
    return [{
      key: `cq-${t.id}`, label: 'Claws', sub: tt("Close Quarters: garra contra {0} · {1} dados (arma primária −2)", t.name, dice), dice, fixed: 0,
      penetrates: false, element: null, area: null, effectOnly: false, targets: [t], ranges: { [t.id]: r }, kind: 'Melee', primary: true, chain: 'claw',
    }];
  }
  const base = baseOptions(g, u, true);
  if (st.kind === 'haste') {
    return base.filter((o) => o.primary).map((o) => ({ ...o, key: `${o.key}-h2`, dice: Math.max(0, o.dice - 1), sub: `${primSub(o, Math.max(0, o.dice - 1))} · ${tt("Haste: 2º ataque, 1 dado a menos")}`, chain: 'haste' as const }));
  }
  return base.map((o) => ({ ...o, key: `${o.key}-wc`, sub: `${o.sub} · ${tt("Wise Counselor: ataque a mais (recebe Exaustão)")}`, chain: 'extra' as const }));
}

/** Todos os ataques possíveis daqui, com alvos já no arco e no alcance. */
export function attackOptions(g: Game, u: Unit): AttackOption[] {
  const st = chainStep(g, u);
  return chargeFilter(g, u, st ? chainOptions(g, u, st) : baseOptions(g, u, false));
}

/* ---------- Investida (Charge, p. 13 e 16) ---------- */

/** Tem a ação de Investida: ícone na carta ou Bear Form ativa. */
export const hasCharge = (u: Unit) => u.actions.includes('Charge') || !!u.effects?.some((e) => e.uid === 1703);
/** Ancient Lore: um Dragão Ancião a Alcance 1-4 no arco frontal de quem tem a carta não faz a ação de Investida. */
export function ancientLoreBlock(g: Game, u: Unit): string | null {
  if (!(u.identifiers ?? []).includes('Ancient Dragon') || !g.poses[u.id]) return null;
  for (const e of enemiesOf(g, u)) {
    if (!(e.upgradeUids ?? []).includes(5508)) continue;
    const r = arcsFromTable(e, [u], g.poses)[u.id];
    if (r?.arc === 'F' && r.range) return tt("Ancient Lore de {0}: Dragão Ancião no arco frontal dela não faz Investida nem Finta.", e.name);
  }
  return null;
}
/** Pode fazer a ação de Investida agora. */
export const canChargeAction = (g: Game, u: Unit) => hasCharge(u) && !ancientLoreBlock(g, u);
/** Gastou a ficha de Investida nesta rodada. */
export const chargedNow = (g: Game, u: Unit) => u.chargeRound === g.round;
/** Dados a mais por Investida no corpo a corpo pelo arco frontal: +1, e +1 do Soaring Assault se estava no ar. */
const chargeDice = (u: Unit) => 1 + (u.chargeAir && (u.upgradeUids ?? []).includes(1205) ? 1 : 0);

/** Depois da Investida: só corpo a corpo (Aaroqua deixa atacar à distância, sem o bônus), com +1 dado no arco frontal. */
function chargeFilter(g: Game, u: Unit, list: AttackOption[]): AttackOption[] {
  if (!chargedNow(g, u)) return list;
  const ranged = (u.upgradeUids ?? []).includes(1015);
  const arcs = arcsFromTable(u, enemiesOf(g, u), g.poses);
  const bonus = chargeDice(u);
  return list.filter((o) => o.sc || o.kind === 'Melee' || ranged).map((o) => {
    if (o.sc || o.kind !== 'Melee' || o.effectOnly || (!o.dice && o.fixed)) return o;
    if (!o.targets.some((t) => t.side !== u.side && arcs[t.id]?.arc === 'F')) return o;
    const nd = o.dice + bonus;
    const pb = o.primary && o.targets.length === 1 ? primSub(o, o.dice) : '';
    const was = tt('{0} dados', o.dice);
    const sub = pb && o.sub.startsWith(pb) ? primSub(o, nd) + o.sub.slice(pb.length) : o.sub.includes(was) ? o.sub.replace(was, tt('{0} dados', nd)) : o.sub;
    return { ...o, dice: nd, charge: bonus, sub: `${sub} · ${tt("Investida: +{0} dado(s)", bonus)}` };
  });
}

/** Velocidades da Investida que ela pode usar agora: Reta 1, ou Reta 2 com Momentum. Vazio se não tem a ficha. */
export function chargeSpeeds(g: Game, u: Unit): number[] {
  if (g.phase !== 'combate' || !u.alive || !u.tokens.charge || chargedNow(g, u) || isFrozen(g, u) || chainStep(g, u) || !g.poses[u.id]) return [];
  if (!canAttack(u) || u.sc?.atkRound === g.round) return [];
  return (u.upgradeUids ?? []).includes(2406) ? [1, 2] : [1];
}

/** Onde a criatura termina a Investida: reta à frente, podendo ficar sobre outra base. Peças do cenário fazem recuar. */
function chargePose(g: Game, u: Unit, speed: number): Pose {
  const p = g.poses[u.id], s = sizeOf(u);
  const end = applyManeuver(p, { speed, col: 2 }, s).pose;
  const solids = hooksFor(g)?.solids?.(g, u) ?? [];
  if (!solids.length || !overlaps(end, s, solids)) return end;
  for (let k = 0.9; k > 0; k -= 0.1) {
    const q: Pose = { x: p.x + (end.x - p.x) * k, y: p.y + (end.y - p.y) * k, a: p.a };
    if (!overlaps(q, s, solids)) return q;
  }
  return { ...p };
}

/** Gasta a ficha de Investida: avança com a Reta 1 (ou 2) antes de declarar o alvo. */
export function doCharge(g: Game, u: Unit, speed: number, rng: Rng = Math.random): string {
  if (!chargeSpeeds(g, u).includes(speed)) return '';
  const s = sizeOf(u);
  const from = g.poses[u.id];
  const ideal = chargePose(g, u, speed);
  const f = { x: Math.sin((from.a * Math.PI) / 180), y: -Math.cos((from.a * Math.PI) / 180) };
  const path = [{ x: from.x + f.x * s / 2, y: from.y + f.y * s / 2 }, { x: ideal.x + f.x * s / 2, y: ideal.y + f.y * s / 2 }];
  // Atropelo: inimigos no solo que ela atravessa (quem fica sob a base no fim não pede teste)
  const ov = overrun(g, u, from, ideal, ideal, path, rng);
  const to = ov.pose;
  g.poses[u.id] = to;
  u.tokens.charge = false; u.chargeRound = g.round; u.chargeAir = !!(u.flyer && u.air);
  let line = tt("{0} gastou a ficha de Investida e avançou com a Reta {1}", u.name, speed) + ((u.upgradeUids ?? []).includes(2406) && speed === 2 ? tt(" (Momentum)") : '');
  for (const n of ov.notes) line += `; ${n}`;
  const over = g.units.filter((x) => x.alive && x.id !== u.id && g.poses[x.id] && overlaps(to, s, [{ p: g.poses[x.id], s: sizeOf(x) }]));
  if (over.length) line += tt(", parando sobre a base de {0}", over.map((x) => x.name).join(', '));
  for (const n of afterOverlap(g, u, ov.through, over, [], true)) line += `; ${n}`;
  const h = hooksFor(g);
  if (offBoard(to, s)) {
    const how = h?.offBoard?.(g, u, to) ?? 'defeat';
    if (how === 'defeat') { u.alive = false; line += tt(', saiu da mesa e foi derrotada'); }
    else if (how === 'escape') { u.alive = false; u.escaped = true; line += tt(', saiu da área cumprindo o objetivo'); }
    else g.poses[u.id] = bounceBack(to, s);
  }
  if (u.alive && h?.afterMove) for (const n of h.afterMove(g, u, path, rng)) line += `; ${n}`;
  line += '.';
  g.log.push(line); g.feed.push(line);
  scCheck(g);
  return line;
}

/* ---------- Voadora sobre criatura no solo (p. 27) ---------- */

/** As posições possíveis: passar (se der) ou parar na frente; na Volta, cada uma também girada 180°. A primeira é a padrão. */
function bumpOptions(c: BumpChoice): { id: BumpId; pose: Pose }[] {
  const turn = (p: Pose): Pose => ({ ...p, a: ((p.a + 180 + 540) % 360) - 180 });
  const out: { id: BumpId; pose: Pose }[] = [];
  if (c.past) out.push({ id: 'past', pose: c.past });
  out.push({ id: 'front', pose: c.front });
  if (c.kturn) { if (c.past) out.push({ id: 'past180', pose: turn(c.past) }); out.push({ id: 'front180', pose: turn(c.front) }); }
  return out;
}

/** Valor de uma posição para a IA: inimigos no próprio arco e ao alcance contam a favor; estar no arco de um inimigo próximo conta contra. */
function posScore(g: Game, u: Unit, p: Pose): number {
  const foes = enemiesOf(g, u);
  const reach = u.attacks.length ? Math.max(...u.attacks.map((a) => a.range)) : 0;
  const poses = { ...g.poses, [u.id]: p };
  const mine = arcsFromTable(u, foes, poses);
  let v = 0;
  for (const e of foes) {
    const r = mine[e.id];
    if (r?.arc === 'F' && r.range && r.range <= reach) v += 2;
    const back = arcsFromTable(e, [u], poses)[u.id];
    if (back?.arc === 'F' && back.range && back.range <= 3) v -= 3;
  }
  return v;
}

function aiBumpPick(g: Game, u: Unit, opts: { id: BumpId; pose: Pose }[]) {
  let best = opts[0], bv = posScore(g, u, best.pose);
  for (const o of opts.slice(1)) { const v = posScore(g, u, o.pose); if (v > bv) { best = o; bv = v; } }
  return best;
}

/** O jogador troca a posição escolhida (a base muda na mesa na hora). */
const PIVOT_TURN: Record<PivotId, number> = { stay: 0, left: -90, right: 90, back: 180 };
/** Frentes possíveis no Pivô: girar 90° para um lado, 180° ou ficar. Não gira se a base terminaria sobre outra criatura. */
export function pivotOptions(g: Game, u: Unit): { id: PivotId; pose: Pose }[] {
  const p = g.poses[u.id];
  if (!p) return [];
  const others = g.units.filter((x) => x.alive && x.id !== u.id && g.poses[x.id]).map((x) => ({ p: g.poses[x.id], s: sizeOf(x) }));
  return (Object.keys(PIVOT_TURN) as PivotId[])
    .map((id) => ({ id, pose: { ...p, a: ((p.a + PIVOT_TURN[id] + 540) % 360) - 180 } }))
    .filter((o) => o.id === 'stay' || !overlaps(o.pose, sizeOf(u), others));
}
export function pickPivot(g: Game, id: PivotId) {
  const b = g.pivot;
  const o = b?.opts.find((x) => x.id === id);
  if (!b || !o) return;
  b.picked = id;
  g.poses[b.unitId] = o.pose;
}
const PIVOT_TXT: Record<PivotId, string> = { stay: '', left: 'girou 90° para a esquerda', right: 'girou 90° para a direita', back: 'girou 180°' };
const pivotTxt = (id: PivotId) => (id === 'stay' ? tt("manteve a frente") : tt(PIVOT_TXT[id]));

export function pickBump(g: Game, id: BumpId) {
  const b = g.bump;
  const o = b?.opts.find((x) => x.id === id);
  if (!b || !o) return;
  b.picked = id;
  g.poses[b.unitId] = o.pose;
}

/** Fecha a escolha antes da ação: texto para o registro e Focused de quem ficou para trás. */
function finishBump(g: Game, u: Unit): string {
  const b = g.bump!;
  g.bump = null;
  const past = b.picked.startsWith('past');
  let txt = past ? tt("voou por cima de {0}", b.names) : tt("parou na frente de {0}", b.names);
  if (b.picked.endsWith('180')) txt += tt(" e girou 180°");
  if (past) {
    const flown = g.units.filter((x) => b.flown.includes(x.id));
    const n = afterOverlap(g, u, [], [], flown, false);
    if (n.length) txt += `; ${n.join('; ')}`;
  }
  return txt;
}

/* ---------- Finta (Feint, p. 13 e 14) ---------- */

export interface FeintOpt { id: string; side: -1 | 1; slide: -1 | 0 | 1; speed: 1 | 2; label: string }

/** Pode fazer a ação de Finta agora (ícone na carta, sem Exaustão, sem Ancient Lore). */
export const canFeintAction = (g: Game, u: Unit) => u.actions.includes('Feint') && !u.tokens.exhausted && !ancientLoreBlock(g, u);

/** Fontes de Finta grátis depois da ação: Invisibility ou Cloak of Invisibility ativas, ou Skulk depois de Esquiva, Alvo ou Concentração. */
export function freeFeintSource(g: Game, u: Unit, a: PlayerAction): { uid: number; name: string; disabled?: boolean } | null {
  if (a.kind === 'feint' || u.tokens.exhausted || !u.actions.includes('Feint') || ancientLoreBlock(g, u)) return null;
  const inv = u.effects?.find((e) => e.uid === 409 || e.uid === 5608);
  if (inv) return { uid: inv.uid, name: inv.name };
  const sk = liveSlot(u, 5504);
  if (sk && a.kind === 'bar' && ['Dodge', 'Target', 'Concentrate'].includes(a.action)) return sk;
  return null;
}

/** As posições possíveis da Finta: esquerda ou direita, com a base deslizada para a frente, no meio ou para trás.
    Sweep troca o gabarito de Reta 1 pela Reta 2. */
export function feintOptions(_g: Game, u: Unit): FeintOpt[] {
  const out: FeintOpt[] = [];
  const speeds: (1 | 2)[] = liveSlot(u, 5106) ? [1, 2] : [1];
  for (const speed of speeds) for (const side of [-1, 1] as const) for (const slide of [1, 0, -1] as const) {
    const label = `${side < 0 ? tt("Esquerda") : tt("Direita")}, ${slide > 0 ? tt("mais à frente") : slide < 0 ? tt("mais atrás") : tt("na mesma altura")}${speed === 2 ? tt(" (Sweep, Reta 2)") : ''}`;
    out.push({ id: `${side < 0 ? 'L' : 'R'}${slide > 0 ? 'f' : slide < 0 ? 'b' : 'c'}${speed}`, side, slide, speed, label });
  }
  return out;
}

/** Onde a base termina: do lado, a uma Reta (ou duas) de distância, com a mesma frente. */
function feintGeom(p: Pose, s: number, o: FeintOpt): { pose: Pose; path: Pt[] } {
  const r = right(p.a), f = fwd(p.a);
  const lat = o.side * (o.speed * SPEED_LEN + s), fw = o.slide * Math.max(0, s - TEMPLATE_W);
  const a: Pt = { x: p.x + r.x * o.side * s / 2 + f.x * fw / 2, y: p.y + r.y * o.side * s / 2 + f.y * fw / 2 };
  const b: Pt = { x: a.x + r.x * o.side * o.speed * SPEED_LEN, y: a.y + r.y * o.side * o.speed * SPEED_LEN };
  return { pose: { x: p.x + r.x * lat + f.x * fw, y: p.y + r.y * lat + f.y * fw, a: p.a }, path: [a, b] };
}

/** A Finta falharia nessa posição? (sobrepõe base ou peça do cenário; com Sweep, o gabarito passa por outra criatura) */
function feintBlocked(g: Game, u: Unit, o: FeintOpt): boolean {
  const s = sizeOf(u);
  const { pose, path } = feintGeom(g.poses[u.id], s, o);
  const others = g.units.filter((x) => x.alive && x.id !== u.id && g.poses[x.id]).map((x) => ({ p: g.poses[x.id], s: sizeOf(x) }));
  const solids = hooksFor(g)?.solids?.(g, u) ?? [];
  return overlaps(pose, s, [...others, ...solids]) || (o.speed === 2 && others.some((b) => templateHit(path, b.p, b.s) >= 0));
}

/** Faz a Finta: move de lado, recebe Exaustão (Sadistic Coward ou Stealth evitam) e usa Ambush e Exploit Weakness. */
export function doFeint(g: Game, u: Unit, o: FeintOpt, _rng: Rng = Math.random): string {
  const s = sizeOf(u);
  const parts: string[] = [tt("Finta para a {0}", o.side < 0 ? tt("esquerda") : tt("direita"))];
  if (o.speed === 2) { const sw = liveSlot(u, 5106); if (sw) { sw.disabled = true; parts[0] += tt(" com Sweep (Reta 2)"); } }
  const ok = !feintBlocked(g, u, o);
  if (!ok) parts.push(tt("a nova posição sobrepunha outra base ou peça: a Finta falhou e ela ficou onde estava"));
  else {
    const to = feintGeom(g.poses[u.id], s, o).pose;
    g.poses[u.id] = to;
    u.feinted = true;
    if (offBoard(to, s)) {
      const how = hooksFor(g)?.offBoard?.(g, u, to) ?? 'defeat';
      if (how === 'defeat') { u.alive = false; parts.push(tt('saiu da mesa e foi derrotada')); }
      else if (how === 'escape') { u.alive = false; u.escaped = true; parts.push(tt('saiu da área cumprindo o objetivo')); }
      else g.poses[u.id] = bounceBack(to, s);
    }
  }
  if (!u.alive) return parts.join('; ');
  // Exaustão, ou a carta que a evita
  const avoid = liveSlot(u, 2006) ?? liveSlot(u, 4007);
  if (avoid) {
    avoid.disabled = true;
    parts.push(tt("{0} evitou a Exaustão", avoid.name));
    if (avoid.uid === 4007 && ok && (u.identifiers ?? []).includes('Rogue') && canBarAct(u)) {
      const act = chooseAction(u, Object.values(arcsFromTable(u, enemiesOf(g, u), g.poses)).some((v) => v.arc === 'F' && v.range && v.range <= 3));
      if (act && act !== 'Charge') { applyAction(u, act); parts.push(tt("Stealth: ação grátis {0}", ACTION_NAME[act] ?? act)); }
    }
  } else { u.tokens.exhausted = true; parts.push(tt("recebeu Exaustão")); }
  if (ok) {
    for (const uid of [4506, 5505]) {
      const sl = liveSlot(u, uid);
      if (!sl) continue;
      sl.disabled = true; sl.ready = 1;
      u.effects = [...(u.effects ?? []).filter((e) => e.uid !== uid), { uid, name: sl.name, src: u.id, left: 1 }];
      parts.push(uid === 4506 ? tt("Ambush: os alvos dela rolam 1 dado de defesa a menos nesta rodada") : tt("Exploit Weakness: o próximo ataque primário pode atravessar a Armadura"));
    }
  }
  return parts.join('; ');
}

/** A IA faz a Finta quando sair do arco dos inimigos ou pôr um inimigo no próprio arco vale mais que a ação comum e a Exaustão. */
export function aiFeint(g: Game, u: Unit): FeintOpt | null {
  if (!u.actions.includes('Feint') || u.tokens.exhausted || ancientLoreBlock(g, u) || !g.poses[u.id]) return null;
  const foes = enemiesOf(g, u);
  const reach = u.attacks.length ? Math.max(...u.attacks.map((a) => a.range)) : 0;
  const score = (p: Pose) => {
    const poses = { ...g.poses, [u.id]: p };
    const mine = arcsFromTable(u, foes, poses);
    let v = 0;
    for (const e of foes) {
      const r = mine[e.id];
      if (r?.arc === 'F' && r.range && r.range <= reach) v += 2;
      const back = arcsFromTable(e, [u], poses)[u.id];
      if (back?.arc === 'F' && back.range && back.range <= 3) v -= 3;
    }
    return v;
  };
  const now = score(g.poses[u.id]);
  const cost = liveSlot(u, 2006) || liveSlot(u, 4007) ? 0.5 : 1.5;
  let best: { o: FeintOpt; v: number } | null = null;
  for (const o of feintOptions(g, u)) {
    if (feintBlocked(g, u, o)) continue;
    const p = feintGeom(g.poses[u.id], sizeOf(u), o).pose;
    if (offBoard(p, sizeOf(u))) continue;
    const v = score(p) - cost - (o.speed === 2 ? 0.5 : 0);
    if (!best || v > best.v) best = { o, v };
  }
  return best && best.v - now >= 1.5 ? best.o : null;
}

/* ---------- Atropelo (Overrun, p. 26) e cartas que reagem a sobrepor bases ---------- */

const onGround = (x: Unit) => !(x.flyer && x.air);
/** Dados do Teste de Atropelo: 1 na base pequena, 2 na grande (3 na enorme, por extensão). */
const overrunDice = (u: Unit) => { const s = sizeOf(u); return s >= 100 ? 3 : s >= 60 ? 2 : 1; };
/** Acertos do teste: crítico vale 2. */
const overrunScore = (n: number, rng: Rng) => rollAttack(n, rng).reduce((t, f) => t + (f === 'hit' ? 1 : f === 'crit' ? 2 : 0), 0);
const lerpPose = (p: Pose, q: Pose, t: number): Pose => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, a: p.a + (((q.a - p.a + 540) % 360) - 180) * t });

/** Criatura no solo cujo gabarito passa por um inimigo no solo: Teste de Atropelo contra cada um, na ordem do caminho.
    Quem tira acertos iguais ou mais passa; quem tira menos para encostada na base. Quem fica sob a posição final
    (batida, ou fim da Investida) não pede teste. ideal = fim da manobra sem batida; end = posição se passar por todos. */
export function overrun(g: Game, u: Unit, from: Pose, ideal: Pose, end: Pose, path: Pt[], rng: Rng): { pose: Pose; through: Unit[]; notes: string[]; stopped: boolean } {
  const out = { pose: end, through: [] as Unit[], notes: [] as string[], stopped: false };
  if (!onGround(u) || path.length < 2) return out;
  const s = sizeOf(u);
  const cands = g.units
    .filter((x) => x.alive && x.id !== u.id && x.side !== u.side && !x.obj && g.poses[x.id] && onGround(x))
    .map((x) => ({ x, d: templateHit(path, g.poses[x.id], sizeOf(x)) }))
    .filter((c) => c.d >= 0 && !overlaps(from, s, [{ p: g.poses[c.x.id], s: sizeOf(c.x) }]))
    .sort((a, b) => a.d - b.d);
  for (const { x } of cands) {
    const other = [{ p: g.poses[x.id], s: sizeOf(x) }];
    if (overlaps(ideal, s, other)) continue;
    const a = overrunScore(overrunDice(u), rng), b = overrunScore(overrunDice(x), rng);
    if (a >= b) { out.through.push(x); out.notes.push(tt("Atropelo: passou por {0} ({1} contra {2})", x.name, a, b)); continue; }
    let k = 0;
    for (let t = 0; t <= 1.0001; t += 0.02) { if (overlaps(lerpPose(from, ideal, t), s, other)) break; k = t; }
    out.pose = lerpPose(from, ideal, k); out.stopped = true;
    out.notes.push(tt("Atropelo: não passou por {0} ({1} contra {2}) e parou encostada nela (a ação continua valendo)", x.name, a, b));
    break;
  }
  return out;
}

/** Depois de mover: Bulette (de quem move e de quem é sobreposto), Focused (de quem foi atravessado) e Aggressive Surge (Investida).
    through = inimigos atravessados no solo; endOn = criaturas sob a base no fim; flown = criaturas no solo que uma voadora passou por cima. */
function afterOverlap(g: Game, u: Unit, through: Unit[], endOn: Unit[], flown: Unit[], charging: boolean): string[] {
  const out: string[] = [];
  const touched = onGround(u) ? [...through, ...endOn].filter(onGround) : [];
  // Bulette de quem move: quem ela sobrepõe no solo perde Investida, Alvo e Concentração
  if (liveSlot(u, 3604) || (u.specials ?? []).some((x) => x.uid === 3604 && !x.spent)) {
    for (const x of touched) {
      if (!x.tokens.charge && !x.tokens.target && !x.tokens.concentrate) continue;
      x.tokens.charge = false; x.tokens.target = false; x.tokens.concentrate = false;
      out.push(tt("Bulette: {0} perdeu as fichas de Investida, Alvo e Concentração", x.name));
    }
  }
  // Bulette de quem é sobreposto: desativa para tirar as ações de quem passou (só vale antes da ação, na Ativação)
  if (g.phase === 'ativar' && !u.noActionRound) {
    for (const x of touched) {
      const s = x.side !== u.side ? liveSlot(x, 3604) : null;
      if (!s) continue;
      s.disabled = true; u.noActionRound = true;
      out.push(tt("{0} desativou a Bulette: {1} não faz ações nesta rodada", x.name, u.name));
      break;
    }
  }
  // Focused: quem foi atravessado (no solo) gira 90° ou 180° para ficar de frente para quem passou
  for (const x of [...through, ...flown]) {
    if (x.side === u.side || !onGround(x) || !x.alive) continue;
    const s = liveSlot(x, 3105);
    const p = g.poses[x.id], q = g.poses[u.id];
    if (!s || !p || !q || inArc(p, q, sizeOf(u), 'F')) continue;
    const turn = [90, -90, 180].find((d) => inArc({ ...p, a: p.a + d }, q, sizeOf(u), 'F'));
    if (turn === undefined) continue;
    g.poses[x.id] = { ...p, a: ((p.a + turn + 540) % 360) - 180 };
    s.spent = true;
    out.push(tt("{0} descartou Focused e girou {1}° para ficar de frente para {2}", x.name, Math.abs(turn), u.name));
  }
  // Aggressive Surge: depois da Investida, sobre um inimigo, desativa 1 Equipamento dele
  const sg = charging ? liveSlot(u, 3005) : null;
  if (sg) {
    for (const x of endOn) {
      if (x.side === u.side) continue;
      const gear = (x.gear ?? []).find((id) => !(x.disabledUids ?? []).includes(id));
      if (gear === undefined) continue;
      x.disabledUids = [...(x.disabledUids ?? []), gear];
      const sp = x.specials?.find((q) => q.uid === gear); if (sp) sp.disabled = true;
      sg.disabled = true;
      out.push(tt("Aggressive Surge: {0} desativou {1} de {2}", u.name, x.upgrades?.[(x.upgradeUids ?? []).indexOf(gear)] ?? gear, x.name));
      break;
    }
  }
  return out;
}

/** Simula a Investida e devolve os ataques que ela teria depois, sem mudar o jogo. */
export function optionsAfterCharge(g: Game, u: Unit, speed: number): AttackOption[] {
  const save = { p: g.poses[u.id], r: u.chargeRound, a: u.chargeAir };
  const to = chargePose(g, u, speed);
  if (offBoard(to, sizeOf(u))) return [];
  g.poses[u.id] = to; u.chargeRound = g.round; u.chargeAir = !!(u.flyer && u.air);
  try { return attackOptions(g, u); } finally { g.poses[u.id] = save.p; u.chargeRound = save.r; u.chargeAir = save.a; }
}

const optValue = (u: Unit, o: AttackOption) => ((o.effectOnly ? 3 : o.dice + o.fixed * 2) * Math.max(1, o.targets.filter((t) => t.side !== u.side).length - o.targets.filter((t) => t.side === u.side).length));

/** A IA gasta a Investida (e com que velocidade) quando o melhor ataque depois do avanço vale mais que o de agora. 0 = não gasta. */
export function aiCharge(g: Game, u: Unit): number {
  const speeds = chargeSpeeds(g, u);
  if (!speeds.length) return 0;
  const best = (l: AttackOption[]) => Math.max(0, ...l.filter((o) => !o.sc).map((o) => optValue(u, o)));
  const now = best(attackOptions(g, u));
  let pick = 0, top = now;
  for (const sp of speeds) { const v = best(optionsAfterCharge(g, u, sp)); if (v > top) { top = v; pick = sp; } }
  return pick;
}

/** Na Ativação, vale a ação de Investida: o avanço põe um inimigo ao alcance do corpo a corpo que hoje está fora,
    ou ela já está no corpo a corpo e não tem a ação de Alvo. */
function chargeGood(g: Game, u: Unit): boolean {
  if (!canChargeAction(g, u) || !g.poses[u.id] || !u.attacks.some((a) => a.type === 'Melee')) return false;
  const reach = (p: Pose) => {
    const save = g.poses[u.id];
    g.poses[u.id] = p;
    try {
      const arcs = arcsFromTable(u, enemiesOf(g, u), g.poses);
      return enemiesOf(g, u).some((e) => { const r = arcs[e.id]; return r?.arc === 'F' && r.range && meleeLevelOk(u, e) && u.attacks.some((a) => a.type === 'Melee' && a.arc !== 'Rear' && r.range! <= a.range + meleeBonusRange(u)); });
    } finally { g.poses[u.id] = save; }
  };
  const s = sizeOf(u);
  const speeds = (u.upgradeUids ?? []).includes(2406) ? [1, 2] : [1];
  const after = speeds.some((sp) => { const q = applyManeuver(g.poses[u.id], { speed: sp, col: 2 }, s).pose; return !offBoard(q, s) && reach(q); });
  if (!after) return false;
  return !reach(g.poses[u.id]) || !u.actions.includes('Target');
}

function baseOptions(g: Game, u: Unit, again: boolean): AttackOption[] {
  if (!u.alive || u.escaped || !g.poses[u.id] || isFrozen(g, u)) return [];
  const extra = again ? [] : hooksFor(g)?.extraAttacks?.(g, u) ?? [];
  if (!canAttack(u) || (!again && u.sc?.atkRound === g.round) || attackBlock(g, u)) return extra;
  // Zeno: quem levou dano dos Tentáculos não o ataca nesta rodada, nem com área que o pegue
  const foes = enemiesOf(g, u).filter((e) => !(e.uid === 4101 && u.zenoBlock === g.round));
  const arcs = arcsFromTable(u, enemiesOf(g, u), g.poses);
  const out: AttackOption[] = [];
  for (const [i, a] of u.attacks.entries()) {
    if (noTail(u) && /Tail/i.test(a.description)) continue;
    const reach = a.range + (a.type === 'Melee' ? meleeBonusRange(u) : 0);
    for (const e of foes) {
      const r = arcs[e.id];
      if (!r?.range || r.range > reach || (a.arc !== '360' && r.arc !== (a.arc === 'Rear' ? 'B' : 'F'))) continue;
      if (a.type === 'Melee' && !meleeLevelOk(u, e)) continue;
      if (immuneTo(u, e, { label: a.description, area: null, spell: false })) continue;
      out.push({
        key: `p${i}-${e.id}`, label: a.description, sub: tt("contra {0} · Alcance {1} · {2} dados", e.name, r.range, effAttack(u)) + (a.arc === 'Rear' ? tt(" · arco traseiro") : ''), dice: effAttack(u), fixed: 0,
        penetrates: false, element: null, area: null, effectOnly: false, targets: [e], ranges: { [e.id]: r.range as Dist }, kind: a.type === 'Melee' ? 'Melee' : 'Ranged', primary: true,
      });
    }
  }
  // Haste / Rapid Reload: cada ataque primário pode virar o 1º de dois, com 1 dado a menos em cada
  const hf = !again && hasteFx(u);
  if (hf) {
    for (const o of out.filter((x) => x.primary)) {
      out.push({ ...o, key: `${o.key}-h`, haste: true, dice: Math.max(0, o.dice - 1), sub: `${primSub(o, Math.max(0, o.dice - 1))} · ${tt("{0}: 1º de 2 ataques", hf.name)}` });
    }
  }
  for (const s of u.specials ?? []) {
    if (s.kind !== 'attack' || !specialReady(u, s)) continue;
    if (s.uid === 4207 && u.air) continue; // Magic Stone: só no solo
    const dice = s.dice === 'pwv' ? effAttack(u) : Math.max(0, (s.dice ?? 0) - (u.cards?.some((c) => c.id === 'panicked') ? 1 : 0));
    const effectOnly = !dice && !s.fixed && s.uid !== 5408;
    // Spell Sniper: +1 de alcance (até 4) numa magia que não é de área
    const snipe = isSpell(s) && (!s.area || isZoneSpell(s)) && !!sniperSlot(u);
    const maxR = Math.min(4, s.range + (snipe ? 1 : 0));
    const inReachAll = enemiesOf(g, u).filter((e) => { const r = arcs[e.id]; return r?.range && r.range >= s.minRange && r.range <= maxR && (s.arc === '360' || s.arc === r.arc); })
      .filter((e) => !immuneTo(u, e, { label: s.name, area: s.area, spell: isSpell(s) }));
    const far = (e: Unit) => (arcs[e.id]?.range ?? 0) > s.range;
    const snTag = (e: Unit) => (far(e) ? tt(" · Spell Sniper: +1 de alcance") : '');
    const base = { special: s, dice, fixed: s.fixed, penetrates: s.penetrates || s.uid === 5105, element: s.element, effectOnly, kind: (/Melee/.test(s.text) ? 'Melee' : 'Ranged') as 'Melee' | 'Ranged', primary: s.uid === 4207 || s.uid === 2705 };
    if (s.uid === 5105) {
      // Whirlwind: 3 dados contra toda criatura a Alcance 1, em todas as direções, no solo e no ar, aliadas também
      const all = [...enemiesOf(g, u), ...alliesOnTable(g, u)];
      const near = arcsFromTable(u, all, g.poses);
      const list = all.filter((e) => near[e.id]?.range === 1 && !immuneTo(u, e, { label: s.name, area: 'Burst', spell: false }));
      if (list.some((e) => e.side !== u.side)) out.push({ ...base, key: `s${s.uid}-all`, label: s.name, sub: tt("3 dados contra todas as criaturas a Alcance 1 (solo e ar), sem Armadura: {0} · depois recebe Exaustão", list.map((e) => (e.side === u.side ? tt("{0} (aliada)", e.name) : e.name)).join(', ')), area: 'Burst', targets: list, ranges: Object.fromEntries(list.map((e) => [e.id, 1 as Dist])) });
      continue;
    }
    const sub = (n: string) => `${n} · ${s.fixed ? tt("{0} de dano fixo", s.fixed) : effectOnly ? tt("efeito da carta") : tt('{0} dados', dice)}${s.penetrates ? tt(" · atravessa Armadura") : ''}`;
    // ataque corpo a corpo de carta (Twinkle and Icingdeath, Sun Blade...): só contra quem está no mesmo nível, como a arma primária
    const inReach = inReachAll.filter((e) => foes.includes(e) && (!effectOnly || directTargetOk(s, e)) && (base.kind !== 'Melee' || s.area || meleeLevelOk(u, e)));
    if (isZoneSpell(s)) {
      // ficha de estouro: o jogador escolhe sobre qual inimigo ela cai
      for (const e of inReach) out.push({ ...base, effectOnly: true, sniper: far(e), key: `s${s.uid}-z-${e.id}`, label: s.name, sub: tt("ficha de estouro sobre {0} · {1}", e.name, zoneText(s.uid)) + snTag(e), area: s.area, targets: [e], ranges: { [e.id]: arcs[e.id].range as Dist } });
      continue;
    }
    if (s.area) {
      // Ataque em área: o atacante escolhe o nível (ar ou solo) e ataca todas as criaturas da área nesse nível, aliadas também
      const pals = alliesOnTable(g, u);
      const palArcs = arcsFromTable(u, pals, g.poses);
      const palsIn = pals.filter((e) => { const r = palArcs[e.id]; return r?.range && r.range >= s.minRange && r.range <= s.range && (s.arc === '360' || s.arc === r.arc); })
        .filter((e) => !immuneTo(u, e, { label: s.name, area: s.area, spell: isSpell(s) }));
      const rangeOf = (e: Unit) => (arcs[e.id]?.range ?? palArcs[e.id]?.range) as Dist;
      const names = (l: Unit[]) => l.map((e) => (e.side === u.side ? tt("{0} (aliada)", e.name) : e.name)).join(', ');
      const levels: (boolean | 'both')[] = [true, false];
      // Vargachir: o sopro pega quem está no solo e no ar, e ela recebe Exaustão
      if (u.uid === 5301 && /Breath/i.test(s.name) && inReachAll.some((e) => e.air) && inReachAll.some((e) => !e.air)) levels.push('both');
      for (const lvl of levels) {
        const hitFoes = inReachAll.filter((e) => lvl === 'both' || e.air === lvl);
        const hitPals = palsIn.filter((e) => lvl === 'both' || e.air === lvl);
        // precisa pegar pelo menos um inimigo; Zeno bloqueado impede a área que o pegue
        if (!hitFoes.length || hitFoes.some((e) => !foes.includes(e))) continue;
        const list = [...hitFoes, ...hitPals];
        const warn = hitPals.length ? tt(" · atinge {0} aliada(s)", hitPals.length) : '';
        const ranges = Object.fromEntries(list.map((e) => [e.id, rangeOf(e)]));
        if (lvl === 'both') { out.push({ ...base, key: `s${s.uid}-ambos`, label: s.name, sub: sub(tt("{0} no ar e no solo (Vargachir, recebe Exaustão): {1}", AREA_PT[s.area], names(list))) + warn, area: s.area, targets: list, ranges }); continue; }
        out.push({ ...base, key: `s${s.uid}-${lvl ? 'ar' : 'solo'}`, label: s.name, sub: sub(tt("{0} contra {1} criatura(s) {2}: {3}", AREA_PT[s.area], list.length, lvl ? tt("no ar") : tt("no solo"), names(list))) + warn, area: s.area, targets: list, ranges });
      }
    } else {
      for (const e of inReach) {
        // Finger of Death: dados iguais à Vida inicial do alvo
        const fod = s.uid === 5408 ? { dice: e.health } : {};
        const sb = s.uid === 5408 ? `${tt("contra {0} · Alcance {1}", e.name, arcs[e.id].range)} · ${tt('{0} dados', e.health)} · ${tt("ignora Armadura")}` : sub(tt("contra {0} · Alcance {1}", e.name, arcs[e.id].range));
        out.push({ ...base, ...fod, sniper: far(e), key: `s${s.uid}-${e.id}`, label: s.name, sub: sb + (spellNote(s.uid) ? ` · ${spellNote(s.uid)}` : '') + snTag(e), area: null, penetrates: base.penetrates || s.uid === 5408, targets: [e], ranges: { [e.id]: arcs[e.id].range as Dist } });
      }
    }
  }
  return [...extra, ...out];
}

export interface WeaponStatus { label: string; arc: 'F' | 'B' | '360'; range: number; kind: 'Melee' | 'Ranged'; ok: boolean; why?: string }

/** Cada arma primária da criatura e por que ela pode ou não atacar agora (arco, alcance, nível de voo). */
export function weaponStatus(g: Game, u: Unit): WeaponStatus[] {
  const foes = enemiesOf(g, u);
  const arcs = arcsFromTable(u, foes, g.poses);
  const block = !canAttack(u) ? whyNoAttackShort(u) : attackBlock(g, u);
  return u.attacks.map((a) => {
    const arc = a.arc === 'Rear' ? 'B' : a.arc === '360' ? '360' : 'F';
    const range = a.range + (a.type === 'Melee' ? meleeBonusRange(u) : 0);
    const base = { label: a.description, arc, range, kind: (a.type === 'Melee' ? 'Melee' : 'Ranged') } as const;
    if (block) return { ...base, ok: false, why: block };
    if (noTail(u) && /Tail/i.test(a.description)) return { ...base, ok: false, why: tt("Monocle of the Twitching Tail impede a Cauda.") };
    const inArcList = foes.filter((e) => arcs[e.id]?.range && (arc === '360' || arcs[e.id].arc === arc));
    const sideArc = foes.filter((e) => arcs[e.id]?.range && arc !== '360' && arcs[e.id].arc !== arc);
    if (!inArcList.length) {
      const where = arc === 'B' ? tt("no arco traseiro") : tt("no arco frontal");
      return { ...base, ok: false, why: sideArc.length ? tt("Nenhum inimigo {0} (há inimigo ao alcance em outro arco).", where) : tt("Nenhum inimigo {0} até Alcance 4.", where) };
    }
    const inRange = inArcList.filter((e) => arcs[e.id].range <= range);
    if (!inRange.length) return { ...base, ok: false, why: tt("Inimigo no arco, mas além do Alcance {0}.", range) };
    if (a.type === 'Melee' && !inRange.some((e) => meleeLevelOk(u, e))) {
      return { ...base, ok: false, why: u.air ? tt("O alvo está no solo. Corpo a corpo só no mesmo nível: dê um rasante ou pouse.") : tt("O alvo está no ar. Corpo a corpo só no mesmo nível, ou contra quem está em rasante.") };
    }
    return { ...base, ok: true };
  });
}
const whyNoAttackShort = (u: Unit) => (u.noAttack ? tt("Uma ação desta rodada impede o ataque.") : tt("Uma carta de dano impede o ataque."));

function ctxFor(g: Game, att: Unit, def: Unit, range: Dist, o: AttackOption): AttackCtx {
  const pa = g.poses[att.id], pd = g.poses[def.id];
  return {
    att, def, range, kind: o.kind, weapon: o.label, primary: o.primary,
    spell: !!o.special && (o.special.slot === 'Arcane' || o.special.slot === 'Divine'),
    breath: !!o.special && /Breath/i.test(o.special.name), area: !!o.area,
    attInDefFront: pa && pd ? inArc(pd, pa, sizeOf(att), 'F') : undefined,
    defInAttFront: pa && pd ? inArc(pa, pd, sizeOf(def), 'F') : undefined,
    nearOthroden: !!pa && g.units.some((x) => x.alive && x.uid === 5601 && x.id !== att.id && g.poses[x.id] && (band(baseDistance(pa, sizeOf(att), g.poses[x.id], sizeOf(x))) || 9) <= 1),
    alliesNear: (u, max) => g.units.filter((x) => x.alive && x.side === u.side && x.id !== u.id && g.poses[x.id] && g.poses[u.id] && (band(baseDistance(g.poses[u.id], sizeOf(u), g.poses[x.id], sizeOf(x))) || 9) <= max),
    areaKind: o.area, units: g.units,
    rangeOf: (a, b) => (g.poses[a.id] && g.poses[b.id] ? band(baseDistance(g.poses[a.id], sizeOf(a), g.poses[b.id], sizeOf(b))) || 0 : 0),
  };
}

export function applyDamage(g: Game, x: Unit, normal: number, crit: number, drawn: DrawLog[], rng: Rng) {
  if (x.noCrit) { normal += crit; crit = 0; }
  x.dmg += normal;
  for (let i = 0; i < crit; i++) for (const d of applyCrit(x, g, rng)) { drawn.push(d); g.log.push(tt("{0} comprou uma carta de dano. {1}", x.name, d.note)); }
  // Lorde Maximilian, no Baronato Inferior, não cai abaixo de 1 de Vida
  if (x.sc?.floor && left(x) < 1) {
    let over = 1 - left(x);
    const a = Math.min(over, x.dmg); x.dmg -= a; over -= a;
    x.crit = Math.max(0, x.crit - over);
  }
}

/** Resolve um ataque inteiro: rolagem, fichas, habilidades, defesa, Armadura e cartas de dano. */
/** Pausa do ataque de Ontharr Frume: a rolagem saiu e o jogador decide se rola tudo de novo. */
export class OntharrAsk extends Error {
  constructor(public faces: AtkFace[]) { super('ontharr'); }
}
/** Gerador que repete os números já sorteados (para refazer o ataque igual até a decisão de Ontharr) e depois sorteia. */
export function replayRng(rec: number[], base: Rng = Math.random): Rng {
  let i = 0;
  return () => (i < rec.length ? rec[i++] : base());
}
/** Gerador que anota cada número sorteado. */
export function recordRng(rec: number[], base: Rng = Math.random): Rng {
  return () => { const v = base(); rec.push(v); return v; };
}

export function resolveAttack(g: Game, attId: string, o: AttackOption, rng: Rng = Math.random, opt: { saddle?: boolean; warCaster?: boolean; ontharr?: 'ask' | 'keep' | 'reroll' } = {}): AttackReport {
  const att = g.units.find((x) => x.id === attId)!;
  const h = hooksFor(g);
  if (o.sc && h?.resolveExtra) { const rep = h.resolveExtra(g, att, o, rng); scCheck(g); return rep; }
  const report: AttackReport = { attacker: att.name, side: att.side, weapon: o.label, hits: [], drawn: [], attackerUid: att.uid, element: o.element, kind: o.kind, area: o.area, special: !!o.special };
  // a sequência: tira o passo que este ataque resolve
  if (o.chain && g.chain?.unitId === att.id) g.chain.queue.shift();
  // Saddle of the Cavalier: 2 fichas de duração para +1 dado na arma primária
  const saddle = opt.saddle && o.primary ? saddleSlot(att) : null;
  if (saddle) { saddle.ready = 2; o = { ...o, dice: o.dice + 1 }; }
  const saddleNote = saddle ? tt("{0}: +1 dado de ataque (2 fichas de duração).", saddle.name) : null;
  const tokens = { ...att.tokens };
  if (o.special) paySpecial(att, att.specials!.find((q) => q.uid === o.special!.uid)!);
  if (o.special?.needs === 'target') tokens.target = false;
  if (o.special?.needs === 'concentrate') tokens.concentrate = false;
  // Spell Sniper: desativa a carta ao usar o alcance a mais
  if (o.sniper) { const sn = sniperSlot(att); if (sn) sn.disabled = true; }
  // War Caster: +1 dado na magia, desativando a carta
  const wc = opt.warCaster && o.special && isSpell(o.special) && !o.effectOnly ? warCasterSlot(att) : null;
  if (wc) { wc.disabled = true; o = { ...o, dice: o.dice + 1 }; }
  const pre: string[] = [];
  // Twinkle and Icingdeath: depois do ataque, a ficha de duração na carta dá +1 dado de defesa pelo resto da rodada
  if (o.special?.uid === 2705) { att.twinkleRound = g.round; pre.push(tt("{0}: ficha de duração na carta, +1 dado de defesa até o fim da rodada.", o.special.name)); }
  if (saddleNote) pre.push(saddleNote);
  if (wc) pre.push(tt("{0}: +1 dado na magia.", wc.name));
  if (o.charge) pre.push(tt("Investida: +{0} dado(s) no corpo a corpo pelo arco frontal.", o.charge));
  // Counterspell: a magia é anulada depois de pagar o custo
  if (o.special && isSpell(o.special) && spellWorthCountering(o)) {
    const cs = counterspell(g, att);
    if (cs) {
      report.hits.push({ target: o.targets.map((t) => t.name).join(', '), first: [], atk: [], def: [], dodges: 0, normal: 0, crit: 0, blocked: 0, cancelled: 0, notes: [], effect: cs });
      g.log.push(cs); att.tokens = { ...att.tokens, target: tokens.target, concentrate: tokens.concentrate };
      queueFollowUps(g, att, o); scCheck(g);
      return report;
    }
  }
  let usedT = false, usedC = false;
  const dealtTo: { def: Unit; dealt: number }[] = [];
  // magias que deixam a ficha de estouro na mesa
  if (o.special && isZoneSpell(o.special) && o.targets[0]) {
    const lines = placeZone(g, att, o.special, g.units.find((x) => x.id === o.targets[0].id)!);
    report.hits.push({ target: o.targets[0].name, first: [], atk: [], def: [], dodges: 0, normal: 0, crit: 0, blocked: 0, cancelled: 0, notes: lines.slice(1), effect: lines[0] });
    g.log.push(...lines);
    queueFollowUps(g, att, o);
    scCheck(g);
    return report;
  }
  o.targets.forEach((t0, i) => {
    const t = g.units.find((x) => x.id === t0.id)!;
    const range = o.ranges[t.id];
    if (o.effectOnly) {
      const done = o.special ? directSpell(att, t, o.special) : null;
      if (done) g.log.push(`${o.label}: ${done}`);
      report.hits.push({ target: t.name, first: [], atk: [], def: [], dodges: 0, normal: 0, crit: 0, blocked: 0, cancelled: 0, notes: [], effect: done ?? tt("Aplique em {0} o efeito da carta.", t.name) });
      return;
    }
    if (o.fixed && !o.dice) {
      applyDamage(g, t, o.fixed, 0, report.drawn, rng);
      const fn = [tt("{0} de dano fixo, sem defesa.", o.fixed)];
      // Power Word Kill: dano letal tira a criatura da mesa na hora
      if (o.special?.uid === 3810 && left(t) <= 0 && t.alive) { t.alive = false; fn.push(tt("Power Word Kill: {0} sai da mesa na hora.", t.name)); }
      report.hits.push({ target: t.name, first: [], atk: [], def: [], dodges: 0, normal: o.fixed, crit: 0, blocked: 0, cancelled: 0, notes: fn });
      return;
    }
    const mods: Mods = attackMods(ctxFor(g, att, t, range, o));
    const sm = h?.mods?.(g, att, t, o) ?? {};
    // magias: efeitos no atacante e no defensor, fichas de estouro na mesa
    const sp = spellCombat(g, att, t, o);
    mods.atkDice += sp.atk; mods.defDice += sp.def; mods.eyeToHit += sp.eyeToHit; mods.hitToCrit += sp.hitToCrit;
    // Blade Barrier e Fire Shield: quem declara corpo a corpo contra ela sofre dano antes de rolar
    const ret = onMeleeDeclared(att, t, o.kind, rng);
    if (ret.normal + ret.crit) applyDamage(g, att, ret.normal, ret.crit, report.drawn, rng);
    const pivotHit = t.pivotRound === g.round && o.dice > 0;
    let nDice = Math.max(sp.minAtk && o.dice > 0 ? sp.minAtk : 0, o.dice + mods.atkDice + (sm.atk ?? 0) + (pivotHit ? 1 : 0));
    if (mods.maxAtkDice !== undefined) nDice = Math.min(nDice, mods.maxAtkDice);
    if (mods.onceCombat && !att.onceCombat) {
      att.onceCombat = true;
      if (mods.onceCombat === 'bastian') att.dmg += 1; else att.tokens.exhausted = true;
    }
    // Invisibility: ninguém gasta a ficha de Alvo contra ela
    const tk = i === 0 ? (invisible(t) || sp.noTarget ? { ...tokens, target: false } : tokens) : {};
    let r = aiAttackRoll(nDice, tk, rng);
    // Ontharr Frume: depois de rolar, pode rolar o ataque inteiro de novo e recebe Exaustão.
    // O jogador decide vendo os dados (opt.ontharr); a IA rola de novo quando a rolagem saiu ruim.
    const onth = att.uid === 1401 && !att.tokens.exhausted && i === 0 && nDice >= 1;
    if (onth && opt.ontharr === 'ask') throw new OntharrAsk(r.first);
    if (onth && (opt.ontharr === 'reroll' || (opt.ontharr === undefined && nDice >= 2 && r.final.filter((f) => f === 'hit' || f === 'crit').length * 3 < nDice))) {
      att.tokens.exhausted = true;
      r = aiAttackRoll(nDice, tk, rng);
      r.notes.unshift(tt("Ontharr Frume rolou todo o ataque de novo e recebeu Exaustão."));
    }
    // Dwarven Precision: no ataque à distância da arma primária, gastando Concentração, desativa a carta e os olhos viram críticos
    if (i === 0 && o.primary && o.kind === 'Ranged' && tk.concentrate && (att.upgradeUids ?? []).includes(208) && !(att.disabledUids ?? []).includes(208)) {
      const eyeIdx = r.final.map((f, k) => (f === 'hit' && (r.preConc?.[k] === 'eye') ? k : -1)).filter((k) => k >= 0);
      if (eyeIdx.length) {
        r = { ...r, final: r.final.map((f, k) => (eyeIdx.includes(k) ? 'crit' : f)) };
        att.disabledUids = [...(att.disabledUids ?? []), 208];
        r.notes.push(tt("Dwarven Precision: desativou a carta e {0} olho(s) viraram crítico em vez de acerto.", eyeIdx.length));
      }
    }
    if (i === 0) { usedT = r.usedTarget; usedC = r.usedConcentrate; }
    const atk = modifyAttack(r.final, mods, rng);
    const twinkleDef = t.twinkleRound === g.round ? 1 : 0;
    let nDef = Math.max(0, effAgility(t) + mods.defDice + (sm.def ?? 0) + twinkleDef - (t.defMinus ?? 0));
    if (mods.maxDefDice !== undefined) nDef = Math.min(nDef + (range === 4 ? 1 : 0), mods.maxDefDice) - (range === 4 ? 1 : 0);
    const d0 = sp.noDef ? { roll: [] as DefFace[] } : aiDefenseRoll(Math.max(0, nDef), range, {}, rng);
    const md = modifyDefense(d0.roll, mods, rng);
    const eyes = md.faces.filter((f) => f === 'eye').length;
    const element = mods.element ?? o.element;
    const resist = !!element && t.element === element;
    const notes = [...(i === 0 ? pre : []), ...ret.notes, ...r.notes, ...mods.notes, ...sp.notes, ...(sm.notes ?? [])];
    if (t.defMinus) notes.push(tt("{0} rola {1} dado(s) de defesa a menos nesta rodada.", t.name, t.defMinus));
    if (pivotHit) notes.push(tt("{0} fez Pivô nesta rodada: +1 dado de ataque.", t.name));
    if (twinkleDef) notes.push(tt("Twinkle and Icingdeath: {0} rola +1 dado de defesa.", t.name));
    let dodges = md.faces.filter((f) => f === 'dodge').length + md.extra + (resist ? 1 : 0);
    let eyesLeft = eyes;
    if (sm.eyeToDodge && eyes) { const k = Math.min(sm.eyeToDodge, eyes); dodges += k; eyesLeft -= k; notes.push(tt("{0} é Sombra no escuro: {1} olho(s) viram esquiva.", t.name, k)); }
    if (mods.defEyeToDodge && eyesLeft) { const k = Math.min(mods.defEyeToDodge, eyesLeft); dodges += k; eyesLeft -= k; }
    if (resist) notes.push(tt("{0} resiste a {1}: +1 esquiva.", t.name, element));
    const hc = applyCritToHit(atk.filter((f) => f === 'hit').length, atk.filter((f) => f === 'crit').length, mods);
    if (hc.hits + hc.crits > dodges && t.tokens.concentrate && eyesLeft) { dodges += eyesLeft; t.tokens.concentrate = false; notes.push(tt("{0} gastou Concentração: {1} olho(s) viraram esquiva.", t.name, eyesLeft)); }
    if (hc.hits + hc.crits > dodges && t.tokens.dodge) { dodges += 1; t.tokens.dodge = false; notes.push(tt("{0} gastou a ficha de Esquiva.", t.name)); }
    if (mods.usesOnce) t.usedOnce = true;
    let armor = t.fv !== undefined && !sm.ignoreFv ? t.fv : sm.armor !== undefined ? sm.armor : (o.penetrates || mods.penetrate) && !mods.noPenetrate ? 0 : effArmor(t);
    // Exploit Weakness: no ataque com arma primária, se a Armadura ia desviar dano, atravessa e gasta o efeito
    const ew = o.primary && armor > 0 ? att.effects?.find((e) => e.uid === 5505) : undefined;
    if (ew && resolveDamage(hc.hits, hc.crits, dodges, armor).normal < resolveDamage(hc.hits, hc.crits, dodges, 0).normal) {
      armor = 0; att.effects = att.effects!.filter((e) => e !== ew);
      notes.push(tt("Exploit Weakness: o ataque atravessou a Armadura de {0}.", t.name));
    }
    const res = resolveDamage(hc.hits, hc.crits, dodges, armor);
    reduceDamage(g, t, res, element, notes);
    notes.push(...afterSpellHit(att, t, o.special, res).filter(Boolean));
    if (t.fv !== undefined) notes.push(tt("Valor de Fortificação {0}: segura até {1} acerto(s), mesmo de ataques que penetram Armadura.", t.fv, t.fv));
    if (sm.critsFaceDown && res.crit) { res.normal += res.crit; res.crit = 0; notes.push(tt("Seta de treino: os críticos viram dano normal, com a carta virada para baixo.")); }
    if (t.noCrit && res.crit) notes.push(tt("{0} é imune a efeitos críticos: o crítico conta como dano normal.", t.name));
    const wasUp = left(t) > 0;
    const hpBefore = left(t);
    applyDamage(g, t, res.normal, res.crit, report.drawn, rng);
    if (wasUp) deathWard(g, t, notes);
    notes.push(...onDamaged(g, att, t, res.normal + res.crit));
    // Hellish Rebuke: quem sofreu o dano revida na hora
    const hr = hellishRebuke(g, att, t, res.normal + res.crit, rng);
    if (hr) { applyDamage(g, att, hr.normal, hr.crit, report.drawn, rng); notes.push(hr.note); }
    // Slammed: o alvo da Pedra fica sem fichas e sem ações enquanto durarem as 2 fichas de duração
    const sl = o.primary && /Rock/i.test(o.label) && res.normal + res.crit > 0 && t.alive && t.side !== att.side ? liveSlot(att, 2503) : null;
    if (sl && sl.ready <= 0 && !t.effects?.some((e) => e.uid === 2503 || e.uid === 3207)) {
      sl.ready = 2;
      t.tokens.charge = false; t.tokens.target = false; t.tokens.concentrate = false;
      t.effects = [...(t.effects ?? []), { uid: 2503, name: 'Slammed', src: att.id, left: 2, bad: true, data: { noAction: true } }];
      notes.push(tt("Slammed: {0} perdeu as fichas de Investida, Alvo e Concentração e fica sem ações por 2 rodadas.", t.name));
    }
    dealtTo.push({ def: t, dealt: res.normal + res.crit });
    if (att.uid === 4101 && o.primary && res.normal + res.crit > 0) { t.zenoBlock = g.round; notes.push(tt("{0} levou dano dos Tentáculos e não pode atacar Zeno nesta rodada.", t.name)); }
    // Ancient White Dracolich (criatura custom): Mordida de Kaelvyrax e Sopro de Gelo Necrótico dão Exaustão
    if (res.normal + res.crit > 0 && t.alive) {
      if (att.uid === 9901 && o.primary && /Bite/i.test(o.label)) {
        if (t.tokens.exhausted) { applyDamage(g, t, 1, 0, report.drawn, rng); notes.push(tt("Kaelvyrax: {0} já estava exausta e sofreu 1 de dano a mais.", t.name)); }
        else { t.tokens.exhausted = true; notes.push(tt("Kaelvyrax: {0} recebeu uma ficha de Exaustão.", t.name)); }
      }
      if (o.special?.uid === 9903) { t.tokens.exhausted = true; notes.push(tt("Sopro de Gelo Necrótico: {0} recebeu uma ficha de Exaustão.", t.name)); }
    }
    // Filactéria Congelada: na primeira vez que seria destruída, volta com 2 de Vida
    if (wasUp && left(t) <= 0 && t.alive && (t.upgradeUids ?? []).includes(9904) && !t.phylactery) {
      t.phylactery = true; t.crit = 0; t.dmg = Math.max(0, t.health - 2); if (t.cards) t.cards = [];
      notes.push(tt("Filactéria Congelada: {0} não caiu e voltou com 2 de Vida.", t.name)); g.log.push(tt("{0} usou a Filactéria Congelada.", t.name));
    }
    if (wasUp && left(t) <= 0 && t.alive) {
      if (att.uid === 2901 && !t.sc?.floor) { t.alive = false; att.dmg += 1; notes.push(tt("Maurghoros tirou {0} da mesa na hora e recebeu 1 carta de dano virada para baixo.", t.name)); g.log.push(tt("{0} foi derrotada.", t.name)); }
      if (att.uid === 3701 && att.dmg > 0) { att.dmg -= 1; notes.push(tt("Ulharos tirou 1 carta de dano virada para baixo de si.")); }
    }
    if (h?.afterHit) notes.push(...h.afterHit(g, att, t, res.normal, res.crit, o));
    report.hits.push({ target: t.name, first: r.notes.length ? r.first : [], atk, def: md.faces, dodges, normal: res.normal, crit: res.crit, blocked: res.blocked, cancelled: res.cancelled, notes, targetUid: t.uid, targetSide: t.side, hpBefore, hpAfter: left(t), hpMax: t.health, defeated: wasUp && (!t.alive || left(t) <= 0) });
    g.log.push(tt("{0} usou {1} em {2}: {3} de dano e {4} crítico(s).", att.name, o.label, t.name, res.normal, res.crit));
  });
  if (att.uid === 5301 && o.key.endsWith('-ambos')) att.tokens.exhausted = true;
  if (o.special?.uid === 5105) att.tokens.exhausted = true; // Whirlwind
  const fxNotes: string[] = [];
  afterAttackFx(g, att, dealtTo, fxNotes);
  if (fxNotes.length && report.hits.length) report.hits[report.hits.length - 1].notes.push(...fxNotes);
  if (usedT) att.tokens.target = false;
  if (usedC) att.tokens.concentrate = false;
  if (g.sc) {
    att.sc = { ...att.sc, atkRound: g.round };
    // ataque grátis do cenário (armadilha) ainda disponível depois do ataque normal
    if (h?.extraAttacks?.(g, att).some((x) => x.sc?.startsWith('trap'))) g.extraTurn = att.id;
  }
  queueFollowUps(g, att, o);
  scCheck(g);
  const st = (g.stats ??= blankStats());
  const dmg = report.hits.reduce((a, h) => a + h.normal + h.crit, 0);
  st.attacks[att.side] += 1;
  st.dealt[att.side] += dmg;
  st.crits[att.side] += report.hits.reduce((a, h) => a + h.crit, 0);
  if (dmg) st.weapons[`${att.side}|${o.label}`] = (st.weapons[`${att.side}|${o.label}`] ?? 0) + dmg;
  return report;
}

/** Vale gastar o Counterspell: magia de efeito, de estouro, ou de 3 dados ou mais. */
const spellWorthCountering = (o: AttackOption) => o.effectOnly || (o.special && (isZoneSpell(o.special) || !!spellNote(o.special.uid))) || o.dice >= 3 || o.fixed >= 2 || !!o.penetrates;

/** Monta os ataques que vêm em seguida: garras do Close Quarters, 2º ataque do Haste, ataque a mais do Wise Counselor. */
function queueFollowUps(g: Game, att: Unit, o: AttackOption) {
  if (!g.chain || g.chain.unitId !== att.id || g.chain.round !== g.round) g.chain = { unitId: att.id, round: g.round, queue: [] };
  const q = g.chain.queue;
  const front: ChainStep[] = [];
  const t = o.targets[0];
  // Close Quarters: depois da Mordida a Alcance 1, duas garras no mesmo alvo
  if (o.primary && /Bite/i.test(o.label) && t && o.ranges[t.id] === 1 && (att.upgradeUids ?? []).includes(117) && !(att.disabledUids ?? []).includes(117)) front.push({ kind: 'claw', target: t.id }, { kind: 'claw', target: t.id });
  if (o.haste) front.push({ kind: 'haste' });
  q.unshift(...front);
  // Wise Counselor: um ataque a mais na rodada, uma vez
  const wc = att.effects?.find((e) => e.uid === 4606);
  if (wc && !wc.data?.used && !o.chain) { wc.data = { ...wc.data, used: true }; q.push({ kind: 'extra' }); }
  if (o.chain === 'extra') att.tokens.exhausted = true;
  pruneChain(g, att);
}

/** Tira da fila os passos que já não têm alvo e marca se a criatura ataca de novo. */
function pruneChain(g: Game, att: Unit) {
  const c = g.chain;
  if (!c) return;
  while (c.queue.length && !chainOptions(g, att, c.queue[0]).length) c.queue.shift();
  if (c.queue.length) g.extraTurn = att.id;
  else { g.chain = null; if (g.extraTurn === att.id && !hooksFor(g)?.extraAttacks?.(g, att).some((x) => x.sc?.startsWith('trap'))) g.extraTurn = null; }
}

/** O jogador abre mão do passo atual da sequência. Devolve true se o combate deve seguir para a próxima criatura. */
export function skipChainStep(g: Game): boolean {
  const c = g.chain;
  if (!c) return true;
  const att = g.units.find((x) => x.id === c.unitId);
  c.queue.shift();
  if (att) pruneChain(g, att);
  return !g.chain;
}

/** A IA escolhe o melhor ataque entre as opções que a mesa permite. */
export function aiChooseAttack(g: Game, u: Unit): AttackOption | null {
  const ex = hooksFor(g)?.aiExtra?.(g, u);
  if (ex) return ex;
  const opts = attackOptions(g, u).filter((o) => !o.sc);
  if (!opts.length) return null;
  const ra = DIFFICULTY[g.diff ?? 'normal'].randomAttack;
  if (ra && Math.random() < ra) return opts[Math.floor(Math.random() * opts.length)];
  if (opts.length === 1 || opts[0].chain === 'claw') return opts[0];
  const foes = enemiesOf(g, u);
  const pals = alliesOnTable(g, u);
  const answers = arcsFromTable(u, [...foes, ...pals], g.poses);
  const prep = (e: Unit) => ({ ...e, agility: effAgility(e), armor: effArmor(e) });
  const plan = planAttack({ ...u, attack: effAttack(u) }, foes.map(prep), answers, pals.map(prep));
  if (!plan) return opts.find((o) => !o.targets.some((t) => t.side === u.side)) ?? null;
  const ids = plan.targets.map((t) => t.id).sort().join();
  const same = opts.filter((o) => o.label === plan.label && o.targets.map((t) => t.id).sort().join() === ids);
  // com Haste ativo, dois ataques de 1 dado a menos valem mais que um (a partir de 3 dados)
  const pick = same.find((o) => o.haste && o.dice >= 2) ?? same[0];
  return pick ?? opts.find((o) => o.label === plan.label && !o.targets.some((t) => t.side === u.side)) ?? opts.find((o) => !o.targets.some((t) => t.side === u.side)) ?? null;
}

/** A IA usa a Saddle of the Cavalier sempre que ela está pronta e o ataque é com a arma primária. */
export const aiUsesSaddle = (u: Unit, o: AttackOption) => o.primary && !!saddleSlot(u);
/** War Caster disponível para esta magia (ainda não gasto para lançar sem ficha). */
export const warCasterFor = (u: Unit, o: AttackOption) => !!o.special && isSpell(o.special) && !o.effectOnly && !!warCasterSlot(u) && (!o.special.needs || (o.special.needs === 'target' ? !!u.tokens.target : !!u.tokens.concentrate));
/** A IA usa o War Caster quando a magia tem 3 dados ou menos (o dado a mais pesa mais). */
export const aiUsesWarCaster = (u: Unit, o: AttackOption) => warCasterFor(u, o) && o.dice <= 4;

/* ---------- fase final ---------- */

export function endRound(g: Game, rng: Rng = Math.random) {
  if (g.phase === 'acabou') return;
  g.extraTurn = null; g.chain = null;
  for (const l of spellEndPhase(g, (x, n, c) => applyDamage(g, x, n, c, [], rng), rng)) g.log.push(l);
  for (const l of endPhaseEffects(g)) g.log.push(l);
  for (const u of g.units) {
    if (u.alive && left(u) <= 0) { u.alive = false; g.log.push(tt("{0} foi derrotada.", u.name)); }
  }
  for (const u of g.units) {
    const keep = u.uid === 1501 && u.alive ? (['dodge', 'target', 'concentrate'] as const).find((k) => u.tokens[k]) : undefined;
    u.tokens = { exhausted: u.tokens.exhausted };
    if (keep) { u.tokens[keep] = true; g.log.push(tt("Talon Everhale guardou 1 ficha de ação para a próxima rodada.")); }
    tickSpecials(u);
    u.lastSpeed = 0;
    u.noActionRound = false; u.defMinus = 0; u.feinted = false;
    if (u.alive) g.log.push(...endPhaseCards(u));
  }
  const h = hooksFor(g);
  if (h) {
    if (scCheck(g)) return;
    for (const l of h.endPhase?.(g, rng) ?? []) { g.log.push(l); g.feed.push(l); }
    if (scCheck(g, false)) return;
    // Na aventura, quem ficou sozinho na mesa ainda pode precisar cumprir o objetivo (fugir, sair com a tropa).
    const nobody = !g.units.some((u) => isActive(u));
    if (nobody || g.round >= 30) {
      scCheck(g, true);
      if (!g.sc?.result && g.sc) { g.sc.result = { win: 'draw', text: nobody ? tt("Não sobrou ninguém na mesa. Ninguém cumpriu o objetivo.") : tt("Trinta rodadas sem que alguém cumprisse o objetivo. Empate.") }; }
      g.phase = 'acabou';
      return;
    }
  } else if (!alive(g, 'me').length || !alive(g, 'ai').length) { g.phase = 'acabou'; return; }
  g.round += 1;
  startPlanning(g, rng);
}

export function winner(g: Game) {
  if (g.sc?.result) return g.sc.result.text;
  const me = alive(g, 'me').length, ai = alive(g, 'ai').length;
  if (me && !ai) return tt("Você venceu.");
  if (ai && !me) return tt("A IA venceu.");
  return tt("Empate: as duas legiões caíram.");
}

/** Pontos destruídos de cada lado, o critério de desempate dos torneios. */
export function destroyedPoints(g: Game, costs: Record<string, number>) {
  const sum = (side: 'me' | 'ai') => g.units.filter((u) => u.side === side && !u.alive).reduce((t, u) => t + (costs[u.id] ?? 0), 0);
  return { byMe: sum('ai'), byAi: sum('me') };
}
