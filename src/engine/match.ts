// Partida digital contra a IA: a mesa virtual é o tabuleiro, o app move as bases e rola todos os dados.
// A IA escolhe as manobras antes do jogador e só enxerga as posições na mesa, nunca os discos dele.

import type { Legion } from './engine';
import { aiCreatureAction, afterManeuver, applyCritToHit, attackMods, doCreatureAction, modifyAttack, modifyDefense, staticBonus, type AttackCtx, type Mods } from './abilities';
import { aiCardAction, applyCrit, canAct, canAttack, deepWoundCheck, doCardAction, effAgility, effArmor, effAttack, endPhaseCards, type DrawLog } from './damage';
import {
  ACTION_NAME, aiAttackRoll, aiDefenseRoll, applyAction, chooseAction, isSpell, maneuverLabel, meleeLevelOk, parseSpecial, paySpecial, planAttack,
  resolveDamage, specialReady, swooping, tickSpecials, turnOrder, type AtkFace, type DefFace, type Dist, type Maneuver, type Rng, type Special, type Unit,
} from './opponent';
import { applyManeuver, arcsFromTable, band, baseDistance, BOARD, deploy, inArc, moveOnTable, offBoard, planOnTable, sizeOf, type Pose, type Pt } from './table';
import { hooksFor, type ScState } from './scenarioHooks';
import {
  afterAttackFx, aiUpgradeChoice, attackBlock, deathWard, doUpgradeAction, endPhaseEffects, immuneTo, invisible, meleeBonusRange, noTail, onAltitude,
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

export interface Game {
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
  /** Criatura que ainda ataca de novo neste passo do combate (ataque grátis de armadilha). */
  extraTurn?: string | null;
  /** Dificuldade da IA (padrão: normal). */
  diff?: Difficulty;
  /** Números da partida, para a tela final. */
  stats?: GameStats;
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
    return {
      id: `${side}${i}`, side, uid: c.uid, name: c.name, level: c.level, attack: c.attack,
      agility: c.agility + bonus.agility, health: c.health + bonus.health, armor: c.baseArmorWithUpgrades(),
      flyer: c.flyer, movement: c.movement, attacks: c.data.primary_attacks, actions: c.actions,
      upgrades: c.equipped.filter(Boolean).map((u) => u!.name), upgradeUids: uids,
      dmg: 0, crit: 0, alive: true, air: c.flyer, tokens: {}, element: c.element, base: c.base,
      alignment: c.alignment, identifiers: c.identifiers, unique: !!(c.data as { unique?: boolean }).unique,
      specials: c.equipped.filter(Boolean).map((x) => parseSpecial(x!.data as never)).filter(Boolean) as Special[],
    };
  });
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
const enemiesOf = (g: Game, u: Unit) => {
  const h = hooksFor(g);
  return g.units.filter((x) => x.alive && left(x) > 0 && x.side !== u.side && g.poses[x.id] && (!h?.targetable || h.targetable(g, u, x)));
};
export const isActive = (u: Unit) => u.alive && !u.fixed;
/** Parada nesta rodada pelo cenário (ataque surpresa). */
export const isFrozen = (g: Game, u: Unit) => u.frozenRound === g.round;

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
  for (const u of alive(g, 'ai').filter(isActive)) u.plan = autoPlan(g, u, rng) ?? undefined;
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

export const allPlanned = (g: Game) => alive(g, 'me').filter((u) => isActive(u) && !isFrozen(g, u)).every((u) => g.myPlans[u.id] !== undefined);

/* ---------- altitude ---------- */

export type AltChoice = 'stay' | 'swoop' | 'unswoop' | 'land' | 'takeoff';
export interface AltOption { id: AltChoice; label: string; sub: string }

/** Mudanças de altitude que a criatura pode fazer depois de mover: uma por rodada, mesmo exausta ou depois de Pivô. */
export function altitudeOptions(g: Game, u: Unit): AltOption[] {
  if (!u.alive || !u.flyer || u.obj || u.altRound === g.round || !g.poses[u.id] || isFrozen(g, u)) return [];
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
  return [txt, ...(hooksFor(g)?.afterAltitude?.(g, u, c) ?? [])].join('; ');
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
  let plan = isFrozen(g, u) ? undefined : u.side === 'ai' ? u.plan : g.myPlans[u.id] ?? undefined;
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
    path = r.path;
    bumped = r.bumped; over = r.over;
    g.poses[u.id] = r.pose;
    line += `${maneuverLabel(plan)} (${plan.color === 'g' ? tt('verde') : plan.color === 'r' ? tt('vermelha') : tt('branca')})${r.over ? tt(", voou por cima de uma criatura no solo") : r.bumped ? tt(", bateu em outra base e parou antes (a ação continua valendo)") : ''}`;
    afterManeuver(u, plan.color);
    u.lastSpeed = plan.speed;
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
  if (u.noActionRound || isFrozen(g, u)) return tt("sem ação nesta rodada (regra da aventura)");
  if (u.tokens.exhausted) return tt("sem ação: está exausta");
  const sa = hooksFor(g)?.aiAction?.(g, u);
  if (sa) return tt("ação da aventura: {0}", sa);
  const up = canAct(u) ? aiUpgradeChoice(g, u) : null;
  if (up) return tt("ação: {0}", doUpgradeAction(g, u, up.key, rng));
  const cra = canAct(u) ? aiCreatureAction(u, ahead) : null;
  if (cra) return tt("ação: {0}", doCreatureAction(u, cra.id));
  const ca = aiCardAction(u, ahead);
  if (ca) return tt("ação da carta: {0}", doCardAction(u, ca.key, rng));
  const act = chooseAction(u, ahead);
  applyAction(u, act);
  lastAiAction = act;
  return act ? tt("ação {0}", ACTION_NAME[act]) : canAct(u) ? tt("sem ação") : tt("sem ação: está Atordoada");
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
  const mv = moveUnit(g, u, rng);
  let action: string | undefined, actionKey: string | undefined;
  if (u.side === 'me' && u.alive && !isFrozen(g, u) && (!u.noActionRound || altitudeOptions(g, u).length > 1) && !scCheck(g)) {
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

export type PlayerAction = { kind: 'bar'; action: string } | { kind: 'card'; key: number } | { kind: 'creature'; id: string } | { kind: 'sc'; id: string } | { kind: 'upgrade'; key: string } | { kind: 'none' };

/** Ação do jogador depois de mover. A mudança de altitude (se houver) vem antes da ação, como na regra. */
export function playerAction(g: Game, a: PlayerAction, rng: Rng = Math.random, alt: AltChoice = 'stay') {
  const u = g.units.find((x) => x.id === g.awaitingAction);
  if (!u) return;
  const altTxt = changeAltitude(g, u, alt);
  let txt = tt("sem ação");
  if (u.noActionRound) { a = { kind: 'none' }; txt = tt("sem ação nesta rodada (regra da aventura)"); }
  if (a.kind === 'upgrade') txt = tt("ação: {0}", doUpgradeAction(g, u, a.key, rng));
  if (a.kind === 'bar') { applyAction(u, a.action); txt = tt("ação {0}", ACTION_NAME[a.action] ?? a.action); }
  if (a.kind === 'card') txt = tt("ação da carta: {0}", doCardAction(u, a.key, rng));
  if (a.kind === 'creature') txt = tt("ação: {0}", doCreatureAction(u, a.id));
  if (a.kind === 'sc') txt = tt("ação da aventura: {0}", hooksFor(g)?.doAction?.(g, u, a.id, rng) ?? tt("nada aconteceu"));
  const line = `${u.name}: ${altTxt ? `${altTxt}; ` : ''}${txt}.`;
  g.feed.push(line); g.log.push(line);
  g.awaitingAction = null;
  g.step += 1;
  g.event = null;
  scCheck(g);
}

/* ---------- combate ---------- */

export function startCombat(g: Game, rng: Rng = Math.random) {
  g.phase = 'combate'; g.step = 0; g.report = null;
  for (const l of hooksFor(g)?.beforeCombat?.(g, rng) ?? []) { g.log.push(l); g.feed.push(l); }
  if (scCheck(g)) return;
  announce(g, { kind: 'phase', title: tt("Rodada {0} · Combate", g.round), sub: tt("Do nível mais alto para o mais baixo, cada criatura ataca uma vez.") });
  for (const u of g.units) {
    u.usedOnce = false; u.onceCombat = false;
    const n = deepWoundCheck(u, rng);
    if (n) { g.log.push(n); g.feed.push(n); }
  }
}

export interface AttackOption {
  key: string; label: string; sub: string; dice: number; fixed: number; penetrates: boolean; element: string | null;
  area: Special['area']; special?: Special; effectOnly: boolean; targets: Unit[]; ranges: Record<string, Dist>;
  kind: 'Melee' | 'Ranged'; primary: boolean;
  /** Ataque do cenário (armadilha, empurrar a carroça), resolvido pelo gancho da aventura. */
  sc?: string;
}

const AREA_PT: Record<string, string> = { Line: 'linha', Cone: 'cone', Burst: 'estouro' };

/** Todos os ataques possíveis daqui, com alvos já no arco e no alcance. */
export function attackOptions(g: Game, u: Unit): AttackOption[] {
  if (!u.alive || u.escaped || !g.poses[u.id] || isFrozen(g, u)) return [];
  const extra = hooksFor(g)?.extraAttacks?.(g, u) ?? [];
  if (!canAttack(u) || u.sc?.atkRound === g.round || attackBlock(g, u)) return extra;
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
  for (const s of u.specials ?? []) {
    if (s.kind !== 'attack' || !specialReady(u, s)) continue;
    const dice = s.dice === 'pwv' ? effAttack(u) : Math.max(0, (s.dice ?? 0) - (u.cards?.some((c) => c.id === 'panicked') ? 1 : 0));
    const effectOnly = !dice && !s.fixed;
    const inReachAll = enemiesOf(g, u).filter((e) => { const r = arcs[e.id]; return r?.range && r.range >= s.minRange && r.range <= s.range && (s.arc === '360' || s.arc === r.arc); })
      .filter((e) => !immuneTo(u, e, { label: s.name, area: s.area, spell: isSpell(s) }));
    const base = { special: s, dice, fixed: s.fixed, penetrates: s.penetrates, element: s.element, effectOnly, kind: (/Melee/.test(s.text) ? 'Melee' : 'Ranged') as 'Melee' | 'Ranged', primary: false };
    const sub = (n: string) => `${n} · ${s.fixed ? tt("{0} de dano fixo", s.fixed) : effectOnly ? tt("efeito da carta") : tt('{0} dados', dice)}${s.penetrates ? tt(" · atravessa Armadura") : ''}`;
    const inReach = inReachAll.filter((e) => foes.includes(e));
    if (s.area) {
      const levels: (boolean | 'both')[] = [true, false];
      // Vargachir: o sopro pega quem está no solo e no ar, e ela recebe Exaustão
      if (u.uid === 5301 && /Breath/i.test(s.name) && inReachAll.some((e) => e.air) && inReachAll.some((e) => !e.air)) levels.push('both');
      for (const lvl of levels) {
        const list = inReachAll.filter((e) => lvl === 'both' || e.air === lvl);
        if (!list.length || list.length !== list.filter((e) => foes.includes(e)).length) continue;
        if (lvl === 'both') { out.push({ ...base, key: `s${s.uid}-ambos`, label: s.name, sub: sub(tt("{0} no ar e no solo (Vargachir, recebe Exaustão): {1}", AREA_PT[s.area], list.map((e) => e.name).join(', '))), area: s.area, targets: list, ranges: Object.fromEntries(list.map((e) => [e.id, arcs[e.id].range as Dist])) }); continue; }
        out.push({ ...base, key: `s${s.uid}-${lvl ? 'ar' : 'solo'}`, label: s.name, sub: sub(tt("{0} contra {1} criatura(s) {2}: {3}", AREA_PT[s.area], list.length, lvl ? tt("no ar") : tt("no solo"), list.map((e) => e.name).join(', '))), area: s.area, targets: list, ranges: Object.fromEntries(list.map((e) => [e.id, arcs[e.id].range as Dist])) });
      }
    } else {
      for (const e of inReach) out.push({ ...base, key: `s${s.uid}-${e.id}`, label: s.name, sub: sub(tt("contra {0} · Alcance {1}", e.name, arcs[e.id].range)), area: null, targets: [e], ranges: { [e.id]: arcs[e.id].range as Dist } });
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
export function resolveAttack(g: Game, attId: string, o: AttackOption, rng: Rng = Math.random): AttackReport {
  const att = g.units.find((x) => x.id === attId)!;
  const h = hooksFor(g);
  if (o.sc && h?.resolveExtra) { const rep = h.resolveExtra(g, att, o, rng); scCheck(g); return rep; }
  const report: AttackReport = { attacker: att.name, side: att.side, weapon: o.label, hits: [], drawn: [], attackerUid: att.uid, element: o.element, kind: o.kind, area: o.area, special: !!o.special };
  const tokens = { ...att.tokens };
  if (o.special) paySpecial(att, att.specials!.find((q) => q.uid === o.special!.uid)!);
  if (o.special?.needs === 'target') tokens.target = false;
  if (o.special?.needs === 'concentrate') tokens.concentrate = false;
  let usedT = false, usedC = false;
  const dealtTo: { def: Unit; dealt: number }[] = [];
  o.targets.forEach((t0, i) => {
    const t = g.units.find((x) => x.id === t0.id)!;
    const range = o.ranges[t.id];
    if (o.effectOnly) { report.hits.push({ target: t.name, first: [], atk: [], def: [], dodges: 0, normal: 0, crit: 0, blocked: 0, cancelled: 0, notes: [], effect: tt("Aplique em {0} o efeito da carta.", t.name) }); return; }
    if (o.fixed && !o.dice) { applyDamage(g, t, o.fixed, 0, report.drawn, rng); report.hits.push({ target: t.name, first: [], atk: [], def: [], dodges: 0, normal: o.fixed, crit: 0, blocked: 0, cancelled: 0, notes: [tt("{0} de dano fixo, sem defesa.", o.fixed)] }); return; }
    const mods: Mods = attackMods(ctxFor(g, att, t, range, o));
    const sm = h?.mods?.(g, att, t, o) ?? {};
    // Blade Barrier e Fire Shield: quem declara corpo a corpo contra ela sofre dano antes de rolar
    const ret = onMeleeDeclared(att, t, o.kind, rng);
    if (ret.normal + ret.crit) applyDamage(g, att, ret.normal, ret.crit, report.drawn, rng);
    let nDice = Math.max(0, o.dice + mods.atkDice + (sm.atk ?? 0));
    if (mods.maxAtkDice !== undefined) nDice = Math.min(nDice, mods.maxAtkDice);
    if (mods.onceCombat && !att.onceCombat) {
      att.onceCombat = true;
      if (mods.onceCombat === 'bastian') att.dmg += 1; else att.tokens.exhausted = true;
    }
    // Invisibility: ninguém gasta a ficha de Alvo contra ela
    const tk = i === 0 ? (invisible(t) ? { ...tokens, target: false } : tokens) : {};
    let r = aiAttackRoll(nDice, tk, rng);
    // Ontharr Frume: rolagem ruim, rola tudo de novo e recebe Exaustão
    if (att.uid === 1401 && !att.tokens.exhausted && nDice >= 2 && r.final.filter((f) => f === 'hit' || f === 'crit').length * 3 < nDice) {
      att.tokens.exhausted = true;
      r = aiAttackRoll(nDice, tk, rng);
      r.notes.unshift(tt("Ontharr Frume rolou todo o ataque de novo e recebeu Exaustão."));
    }
    if (i === 0) { usedT = r.usedTarget; usedC = r.usedConcentrate; }
    const atk = modifyAttack(r.final, mods, rng);
    let nDef = Math.max(0, effAgility(t) + mods.defDice + (sm.def ?? 0) - (t.defMinus ?? 0));
    if (mods.maxDefDice !== undefined) nDef = Math.min(nDef + (range === 4 ? 1 : 0), mods.maxDefDice) - (range === 4 ? 1 : 0);
    const d0 = aiDefenseRoll(Math.max(0, nDef), range, {}, rng);
    const md = modifyDefense(d0.roll, mods, rng);
    const eyes = md.faces.filter((f) => f === 'eye').length;
    const element = mods.element ?? o.element;
    const resist = !!element && t.element === element;
    const notes = [...ret.notes, ...r.notes, ...mods.notes, ...(sm.notes ?? [])];
    if (t.defMinus) notes.push(tt("{0} rola {1} dado(s) de defesa a menos nesta rodada.", t.name, t.defMinus));
    let dodges = md.faces.filter((f) => f === 'dodge').length + md.extra + (resist ? 1 : 0);
    let eyesLeft = eyes;
    if (sm.eyeToDodge && eyes) { const k = Math.min(sm.eyeToDodge, eyes); dodges += k; eyesLeft -= k; notes.push(tt("{0} é Sombra no escuro: {1} olho(s) viram esquiva.", t.name, k)); }
    if (mods.defEyeToDodge && eyesLeft) { const k = Math.min(mods.defEyeToDodge, eyesLeft); dodges += k; eyesLeft -= k; }
    if (resist) notes.push(tt("{0} resiste a {1}: +1 esquiva.", t.name, element));
    const hc = applyCritToHit(atk.filter((f) => f === 'hit').length, atk.filter((f) => f === 'crit').length, mods);
    if (hc.hits + hc.crits > dodges && t.tokens.concentrate && eyesLeft) { dodges += eyesLeft; t.tokens.concentrate = false; notes.push(tt("{0} gastou Concentração: {1} olho(s) viraram esquiva.", t.name, eyesLeft)); }
    if (hc.hits + hc.crits > dodges && t.tokens.dodge) { dodges += 1; t.tokens.dodge = false; notes.push(tt("{0} gastou a ficha de Esquiva.", t.name)); }
    if (mods.usesOnce) t.usedOnce = true;
    const armor = t.fv !== undefined && !sm.ignoreFv ? t.fv : sm.armor !== undefined ? sm.armor : (o.penetrates || mods.penetrate) && !mods.noPenetrate ? 0 : effArmor(t);
    const res = resolveDamage(hc.hits, hc.crits, dodges, armor);
    reduceDamage(g, t, res, element, notes);
    if (t.fv !== undefined) notes.push(tt("Valor de Fortificação {0}: segura até {1} acerto(s), mesmo de ataques que penetram Armadura.", t.fv, t.fv));
    if (sm.critsFaceDown && res.crit) { res.normal += res.crit; res.crit = 0; notes.push(tt("Seta de treino: os críticos viram dano normal, com a carta virada para baixo.")); }
    if (t.noCrit && res.crit) notes.push(tt("{0} é imune a efeitos críticos: o crítico conta como dano normal.", t.name));
    const wasUp = left(t) > 0;
    const hpBefore = left(t);
    applyDamage(g, t, res.normal, res.crit, report.drawn, rng);
    if (wasUp) deathWard(g, t, notes);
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
  scCheck(g);
  const st = (g.stats ??= blankStats());
  const dmg = report.hits.reduce((a, h) => a + h.normal + h.crit, 0);
  st.attacks[att.side] += 1;
  st.dealt[att.side] += dmg;
  st.crits[att.side] += report.hits.reduce((a, h) => a + h.crit, 0);
  if (dmg) st.weapons[`${att.side}|${o.label}`] = (st.weapons[`${att.side}|${o.label}`] ?? 0) + dmg;
  return report;
}

/** A IA escolhe o melhor ataque entre as opções que a mesa permite. */
export function aiChooseAttack(g: Game, u: Unit): AttackOption | null {
  const ex = hooksFor(g)?.aiExtra?.(g, u);
  if (ex) return ex;
  const opts = attackOptions(g, u).filter((o) => !o.sc);
  if (!opts.length) return null;
  const ra = DIFFICULTY[g.diff ?? 'normal'].randomAttack;
  if (ra && Math.random() < ra) return opts[Math.floor(Math.random() * opts.length)];
  const foes = enemiesOf(g, u);
  const answers = arcsFromTable(u, foes, g.poses);
  const plan = planAttack({ ...u, attack: effAttack(u) }, foes.map((e) => ({ ...e, agility: effAgility(e), armor: effArmor(e) })), answers);
  if (!plan) return opts[0];
  const ids = plan.targets.map((t) => t.id).sort().join();
  return opts.find((o) => o.label === plan.label && o.targets.map((t) => t.id).sort().join() === ids) ?? opts.find((o) => o.label === plan.label) ?? opts[0];
}

/* ---------- fase final ---------- */

export function endRound(g: Game, rng: Rng = Math.random) {
  if (g.phase === 'acabou') return;
  g.extraTurn = null;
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
