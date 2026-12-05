// Partida digital contra a IA: a mesa virtual é o tabuleiro, o app move as bases e rola todos os dados.
// A IA escolhe as manobras antes do jogador e só enxerga as posições na mesa, nunca os discos dele.

import type { Legion } from './engine';
import { aiCreatureAction, afterManeuver, applyCritToHit, attackMods, doCreatureAction, modifyAttack, modifyDefense, staticBonus, type AttackCtx, type Mods } from './abilities';
import { aiCardAction, applyCrit, canAct, canAttack, deepWoundCheck, doCardAction, effAgility, effArmor, effAttack, endPhaseCards, type DrawLog } from './damage';
import {
  ACTION_NAME, aiAttackRoll, aiDefenseRoll, applyAction, chooseAction, healOption, maneuverLabel, parseSpecial, paySpecial, planAttack,
  resolveDamage, specialReady, tickSpecials, turnOrder, type AtkFace, type DefFace, type Dist, type Maneuver, type Rng, type Special, type Unit,
} from './opponent';
import { applyManeuver, arcsFromTable, band, baseDistance, deploy, inArc, moveOnTable, offBoard, planOnTable, sizeOf, type Pose, type Pt } from './table';

export type Phase = 'posicionar' | 'planejar' | 'ativar' | 'combate' | 'acabou';

export interface AttackHit {
  target: string; first: AtkFace[]; atk: AtkFace[]; def: DefFace[]; dodges: number;
  normal: number; crit: number; blocked: number; cancelled: number; notes: string[]; effect?: string;
}
export interface AttackReport { attacker: string; side: 'me' | 'ai'; weapon: string; hits: AttackHit[]; drawn: DrawLog[]; text?: string }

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
}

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
      alignment: c.alignment, identifiers: c.identifiers,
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
    log: [`Partida iniciada. Iniciativa: ${initiative === 'me' ? 'sua' : 'da IA'} (${a} contra ${b} pontos).`], feed: [],
  };
}

export const left = (u: Unit) => Math.max(0, u.health - u.dmg - u.crit);
const alive = (g: Game, side?: 'me' | 'ai') => g.units.filter((u) => u.alive && (!side || u.side === side));
const enemiesOf = (g: Game, u: Unit) => g.units.filter((x) => x.alive && left(x) > 0 && x.side !== u.side && g.poses[x.id]);

/* ---------- planejamento ---------- */

/** A IA gira os discos dela olhando só a mesa. Os discos do jogador ainda não existem nesse momento. */
export function startPlanning(g: Game, rng: Rng = Math.random) {
  g.phase = 'planejar'; g.step = 0; g.myPlans = {}; g.feed = []; g.report = null;
  for (const u of alive(g, 'ai')) u.plan = planOnTable(u, g.units, g.poses, rng) ?? undefined;
  announce(g, { kind: 'phase', title: `Rodada ${g.round} · Planejamento`, sub: 'A IA já girou os discos dela, olhando só a mesa. Agora gire os seus, um por um.' });
}

export const allPlanned = (g: Game) => alive(g, 'me').every((u) => g.myPlans[u.id] !== undefined);

/* ---------- ativação ---------- */

export const activationOrder = (g: Game) => turnOrder(g.units, 'ativacao', g.initiative);
export const combatOrder = (g: Game) => turnOrder(g.units, 'combate', g.initiative);

function moveUnit(g: Game, u: Unit): { line: string; plan?: Maneuver; from?: Pose; path: Pt[]; to?: Pose; bumped: boolean; over: boolean; off: boolean } {
  const plan = u.side === 'ai' ? u.plan : g.myPlans[u.id] ?? undefined;
  let line = `${u.name}: `;
  const from = g.poses[u.id];
  let path: Pt[] = [], bumped = false, over = false;
  if (plan && from) {
    const r = moveOnTable(u, plan, g.poses, g.units);
    path = r.path;
    bumped = r.bumped; over = r.over;
    g.poses[u.id] = r.pose;
    line += `${maneuverLabel(plan)} (${plan.color === 'g' ? 'verde' : plan.color === 'r' ? 'vermelha' : 'branca'})${r.over ? ', voou por cima de uma criatura no solo' : r.bumped ? ', bateu em outra base e parou antes (a ação continua valendo)' : ''}`;
    if (offBoard(r.pose, sizeOf(u))) { u.alive = false; line += ', saiu da mesa e foi derrotada'; }
    afterManeuver(u, plan.color);
    u.lastSpeed = plan.speed;
  } else line += 'ficou parada';
  return { line, plan, from, path, to: g.poses[u.id], bumped, over, off: !u.alive };
}

function aiAction(g: Game, u: Unit, rng: Rng): string {
  const a = arcsFromTable(u, enemiesOf(g, u), g.poses);
  const ahead = Object.values(a).some((v) => v.arc === 'F' && v.range && v.range <= 3);
  if (u.tokens.exhausted) return 'sem ação: está exausta';
  const hx = healOption(u);
  if (hx) { const n = Math.min(hx.heal, u.dmg); u.dmg -= n; paySpecial(u, u.specials!.find((q) => q.uid === hx.uid)!); return `ação ${hx.name}, curou ${n}`; }
  const cra = canAct(u) ? aiCreatureAction(u, ahead) : null;
  if (cra) return `ação: ${doCreatureAction(u, cra.id)}`;
  const ca = aiCardAction(u, ahead);
  if (ca) return `ação da carta: ${doCardAction(u, ca.key, rng)}`;
  const act = chooseAction(u, ahead);
  applyAction(u, act);
  lastAiAction = act;
  return act ? `ação ${ACTION_NAME[act]}` : canAct(u) ? 'sem ação' : 'sem ação: está Atordoada';
}
let lastAiAction: string | null = null;

/** Ativa a próxima criatura da ordem: revela o disco, move e, se for da IA, faz a ação.
    A criatura do jogador para esperando a ação. Cada passo vira um evento para a tela mostrar. */
export function activateNext(g: Game, rng: Rng = Math.random) {
  if (g.phase !== 'ativar' || g.awaitingAction) return;
  const order = activationOrder(g);
  if (g.step >= order.length) { startCombat(g, rng); return; }
  const u = order[g.step];
  const mv = moveUnit(g, u);
  let action: string | undefined, actionKey: string | undefined;
  if (u.side === 'me' && u.alive) {
    g.awaitingAction = u.id;
    g.feed.push(mv.line + '.'); g.log.push(mv.line + '.');
  } else {
    lastAiAction = null;
    action = u.alive ? aiAction(g, u, rng) : undefined;
    actionKey = lastAiAction ?? undefined;
    const full = action ? `${mv.line}; ${action}.` : `${mv.line}.`;
    g.feed.push(full); g.log.push(full);
    g.step += 1;
  }
  announce(g, { kind: 'move', unitId: u.id, side: u.side, name: u.name, plan: mv.plan, from: mv.from, path: mv.path, to: mv.to, bumped: mv.bumped, over: mv.over, off: mv.off, action, actionKey });
}

/** Roda a ativação inteira de uma vez (usado nos testes e quando não há tela). */
export function runActivation(g: Game, rng: Rng = Math.random) {
  while (g.phase === 'ativar' && !g.awaitingAction) activateNext(g, rng);
}

export type PlayerAction = { kind: 'bar'; action: string } | { kind: 'card'; key: number } | { kind: 'creature'; id: string } | { kind: 'none' };

export function playerAction(g: Game, a: PlayerAction, rng: Rng = Math.random) {
  const u = g.units.find((x) => x.id === g.awaitingAction);
  if (!u) return;
  let txt = 'sem ação';
  if (a.kind === 'bar') { applyAction(u, a.action); txt = `ação ${ACTION_NAME[a.action] ?? a.action}`; }
  if (a.kind === 'card') txt = `ação da carta: ${doCardAction(u, a.key, rng)}`;
  if (a.kind === 'creature') txt = `ação: ${doCreatureAction(u, a.id)}`;
  g.feed.push(`${u.name}: ${txt}.`); g.log.push(`${u.name}: ${txt}.`);
  g.awaitingAction = null;
  g.step += 1;
  g.event = null;
}

/* ---------- combate ---------- */

export function startCombat(g: Game, rng: Rng = Math.random) {
  g.phase = 'combate'; g.step = 0; g.report = null;
  announce(g, { kind: 'phase', title: `Rodada ${g.round} · Combate`, sub: 'Do nível mais alto para o mais baixo, cada criatura ataca uma vez.' });
  for (const u of g.units) {
    u.usedOnce = false;
    const n = deepWoundCheck(u, rng);
    if (n) { g.log.push(n); g.feed.push(n); }
  }
}

export interface AttackOption {
  key: string; label: string; sub: string; dice: number; fixed: number; penetrates: boolean; element: string | null;
  area: Special['area']; special?: Special; effectOnly: boolean; targets: Unit[]; ranges: Record<string, Dist>;
  kind: 'Melee' | 'Ranged'; primary: boolean;
}

const AREA_PT: Record<string, string> = { Line: 'linha', Cone: 'cone', Burst: 'estouro' };

/** Todos os ataques possíveis daqui, com alvos já no arco e no alcance. */
export function attackOptions(g: Game, u: Unit): AttackOption[] {
  if (!u.alive || !canAttack(u)) return [];
  const foes = enemiesOf(g, u);
  const arcs = arcsFromTable(u, foes, g.poses);
  const out: AttackOption[] = [];
  for (const [i, a] of u.attacks.entries()) {
    for (const e of foes) {
      const r = arcs[e.id];
      if (!r?.range || r.range > a.range || r.arc !== (a.arc === 'Rear' ? 'B' : 'F')) continue;
      if (a.type === 'Melee' && e.air !== u.air) continue;
      out.push({
        key: `p${i}-${e.id}`, label: a.description, sub: `contra ${e.name} · Alcance ${r.range} · ${effAttack(u)} dados`, dice: effAttack(u), fixed: 0,
        penetrates: false, element: null, area: null, effectOnly: false, targets: [e], ranges: { [e.id]: r.range as Dist }, kind: a.type === 'Melee' ? 'Melee' : 'Ranged', primary: true,
      });
    }
  }
  for (const s of u.specials ?? []) {
    if (s.kind !== 'attack' || !specialReady(u, s)) continue;
    const dice = s.dice === 'pwv' ? effAttack(u) : Math.max(0, (s.dice ?? 0) - (u.cards?.some((c) => c.id === 'panicked') ? 1 : 0));
    const effectOnly = !dice && !s.fixed;
    const inReach = foes.filter((e) => { const r = arcs[e.id]; return r?.range && r.range >= s.minRange && r.range <= s.range && (s.arc === '360' || s.arc === r.arc); });
    const base = { special: s, dice, fixed: s.fixed, penetrates: s.penetrates, element: s.element, effectOnly, kind: (/Melee/.test(s.text) ? 'Melee' : 'Ranged') as 'Melee' | 'Ranged', primary: false };
    const sub = (n: string) => `${n} · ${s.fixed ? `${s.fixed} de dano fixo` : effectOnly ? 'efeito da carta' : `${dice} dados`}${s.penetrates ? ' · atravessa Armadura' : ''}`;
    if (s.area) {
      for (const lvl of [true, false]) {
        const list = inReach.filter((e) => e.air === lvl);
        if (!list.length) continue;
        out.push({ ...base, key: `s${s.uid}-${lvl ? 'ar' : 'solo'}`, label: s.name, sub: sub(`${AREA_PT[s.area]} contra ${list.length} criatura(s) ${lvl ? 'no ar' : 'no solo'}: ${list.map((e) => e.name).join(', ')}`), area: s.area, targets: list, ranges: Object.fromEntries(list.map((e) => [e.id, arcs[e.id].range as Dist])) });
      }
    } else {
      for (const e of inReach) out.push({ ...base, key: `s${s.uid}-${e.id}`, label: s.name, sub: sub(`contra ${e.name} · Alcance ${arcs[e.id].range}`), area: null, targets: [e], ranges: { [e.id]: arcs[e.id].range as Dist } });
    }
  }
  return out;
}

function ctxFor(g: Game, att: Unit, def: Unit, range: Dist, o: AttackOption): AttackCtx {
  const pa = g.poses[att.id], pd = g.poses[def.id];
  return {
    att, def, range, kind: o.kind, weapon: o.label, primary: o.primary,
    spell: !!o.special && (o.special.slot === 'Arcane' || o.special.slot === 'Divine'),
    breath: !!o.special && /Breath/i.test(o.special.name), area: !!o.area,
    attInDefFront: pa && pd ? inArc(pd, pa, sizeOf(att), 'F') : undefined,
    defInAttFront: pa && pd ? inArc(pa, pd, sizeOf(def), 'F') : undefined,
    alliesNear: (u, max) => g.units.filter((x) => x.alive && x.side === u.side && x.id !== u.id && g.poses[x.id] && g.poses[u.id] && (band(baseDistance(g.poses[u.id], sizeOf(u), g.poses[x.id], sizeOf(x))) || 9) <= max),
  };
}

function applyDamage(g: Game, x: Unit, normal: number, crit: number, drawn: DrawLog[], rng: Rng) {
  x.dmg += normal;
  for (let i = 0; i < crit; i++) for (const d of applyCrit(x, g, rng)) { drawn.push(d); g.log.push(`${x.name} comprou uma carta de dano. ${d.note}`); }
}

/** Resolve um ataque inteiro: rolagem, fichas, habilidades, defesa, Armadura e cartas de dano. */
export function resolveAttack(g: Game, attId: string, o: AttackOption, rng: Rng = Math.random): AttackReport {
  const att = g.units.find((x) => x.id === attId)!;
  const report: AttackReport = { attacker: att.name, side: att.side, weapon: o.label, hits: [], drawn: [] };
  const tokens = { ...att.tokens };
  if (o.special) paySpecial(att, att.specials!.find((q) => q.uid === o.special!.uid)!);
  if (o.special?.needs === 'target') tokens.target = false;
  if (o.special?.needs === 'concentrate') tokens.concentrate = false;
  let usedT = false, usedC = false;
  o.targets.forEach((t0, i) => {
    const t = g.units.find((x) => x.id === t0.id)!;
    const range = o.ranges[t.id];
    if (o.effectOnly) { report.hits.push({ target: t.name, first: [], atk: [], def: [], dodges: 0, normal: 0, crit: 0, blocked: 0, cancelled: 0, notes: [], effect: `Aplique em ${t.name} o efeito da carta.` }); return; }
    if (o.fixed && !o.dice) { applyDamage(g, t, o.fixed, 0, report.drawn, rng); report.hits.push({ target: t.name, first: [], atk: [], def: [], dodges: 0, normal: o.fixed, crit: 0, blocked: 0, cancelled: 0, notes: [`${o.fixed} de dano fixo, sem defesa.`] }); return; }
    const mods: Mods = attackMods(ctxFor(g, att, t, range, o));
    const r = aiAttackRoll(Math.max(0, o.dice + mods.atkDice), i === 0 ? tokens : {}, rng);
    if (i === 0) { usedT = r.usedTarget; usedC = r.usedConcentrate; }
    const atk = modifyAttack(r.final, mods, rng);
    const d0 = aiDefenseRoll(Math.max(0, effAgility(t) + mods.defDice), range, {}, rng);
    const md = modifyDefense(d0.roll, mods, rng);
    const eyes = md.faces.filter((f) => f === 'eye').length;
    const resist = !!o.element && t.element === o.element;
    const notes = [...r.notes, ...mods.notes];
    let dodges = md.faces.filter((f) => f === 'dodge').length + md.extra + (resist ? 1 : 0);
    if (resist) notes.push(`${t.name} resiste a ${o.element}: +1 esquiva.`);
    const hc = applyCritToHit(atk.filter((f) => f === 'hit').length, atk.filter((f) => f === 'crit').length, mods);
    if (hc.hits + hc.crits > dodges && t.tokens.concentrate && eyes) { dodges += eyes; t.tokens.concentrate = false; notes.push(`${t.name} gastou Concentração: ${eyes} olho(s) viraram esquiva.`); }
    if (hc.hits + hc.crits > dodges && t.tokens.dodge) { dodges += 1; t.tokens.dodge = false; notes.push(`${t.name} gastou a ficha de Esquiva.`); }
    if (mods.usesOnce) t.usedOnce = true;
    const res = resolveDamage(hc.hits, hc.crits, dodges, o.penetrates && !mods.noPenetrate ? 0 : effArmor(t));
    const before = report.drawn.length;
    applyDamage(g, t, res.normal, res.crit, report.drawn, rng);
    void before;
    report.hits.push({ target: t.name, first: r.notes.length ? r.first : [], atk, def: md.faces, dodges, normal: res.normal, crit: res.crit, blocked: res.blocked, cancelled: res.cancelled, notes });
    g.log.push(`${att.name} usou ${o.label} em ${t.name}: ${res.normal} de dano e ${res.crit} crítico(s).`);
  });
  if (usedT) att.tokens.target = false;
  if (usedC) att.tokens.concentrate = false;
  return report;
}

/** A IA escolhe o melhor ataque entre as opções que a mesa permite. */
export function aiChooseAttack(g: Game, u: Unit): AttackOption | null {
  const opts = attackOptions(g, u);
  if (!opts.length) return null;
  const foes = enemiesOf(g, u);
  const answers = arcsFromTable(u, foes, g.poses);
  const plan = planAttack({ ...u, attack: effAttack(u) }, foes.map((e) => ({ ...e, agility: effAgility(e), armor: effArmor(e) })), answers);
  if (!plan) return opts[0];
  const ids = plan.targets.map((t) => t.id).sort().join();
  return opts.find((o) => o.label === plan.label && o.targets.map((t) => t.id).sort().join() === ids) ?? opts.find((o) => o.label === plan.label) ?? opts[0];
}

/* ---------- fase final ---------- */

export function endRound(g: Game, rng: Rng = Math.random) {
  for (const u of g.units) {
    if (u.alive && left(u) <= 0) { u.alive = false; g.log.push(`${u.name} foi derrotada.`); }
  }
  for (const u of g.units) {
    u.tokens = { exhausted: u.tokens.exhausted };
    tickSpecials(u);
    u.lastSpeed = 0;
    if (u.alive) g.log.push(...endPhaseCards(u));
  }
  if (!alive(g, 'me').length || !alive(g, 'ai').length) { g.phase = 'acabou'; return; }
  g.round += 1;
  startPlanning(g, rng);
}

export function winner(g: Game) {
  const me = alive(g, 'me').length, ai = alive(g, 'ai').length;
  if (me && !ai) return 'Você venceu.';
  if (ai && !me) return 'A IA venceu.';
  return 'Empate: as duas legiões caíram.';
}

/** Pontos destruídos de cada lado, o critério de desempate dos torneios. */
export function destroyedPoints(g: Game, costs: Record<string, number>) {
  const sum = (side: 'me' | 'ai') => g.units.filter((u) => u.side === side && !u.alive).reduce((t, u) => t + (costs[u.id] ?? 0), 0);
  return { byMe: sum('ai'), byAi: sum('me') };
}
