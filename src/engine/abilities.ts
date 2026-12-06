// Habilidades impressas nas criaturas e melhorias de efeito passivo, aplicadas no combate do simulador.
// Cada regra olha o contexto do ataque e soma modificadores: dados a mais ou a menos, re-rolagens e conversões.
// Ficam de fora os efeitos opcionais que custam descartar ou desativar a carta e os ataques extras
// (Tiamat, Blackthorn, Sycorax, Close Quarters, Pounce, Stone Jaws), que o jogador resolve com a carta.

import type { AtkFace, DefFace, Dist, Rng, Unit } from './opponent';
import { flipDown } from './damage';

export interface AttackCtx {
  att: Unit;
  def: Unit;
  range: Dist;
  kind: 'Melee' | 'Ranged';
  weapon: string; // Bite, Claws, Tail, Rock, nome da melhoria...
  primary: boolean;
  spell: boolean;
  breath: boolean;
  area: boolean;
  /** O atacante está no arco frontal do defensor? undefined = não se sabe (mesa desligada). */
  attInDefFront?: boolean;
  defInAttFront?: boolean;
  /** Criaturas a Alcance 1 de Othroden (de qualquer lado), quando a mesa está ligada. */
  nearOthroden?: boolean;
  /** Aliados a Alcance 1 (e 1-2) de cada criatura, quando a mesa está ligada. */
  alliesNear?: (u: Unit, maxRange: number) => Unit[];
}

export interface Mods {
  atkDice: number; defDice: number;
  rerollAtkBlanks: number; rerollDefBlanks: number;
  eyeToHit: number; eyeToCrit: number; blankToHit: number; hitToCrit: number; addHit: number;
  addDodge: number; critToHit: number;
  forceAtkReroll: number; forceDefReroll: number;
  noPenetrate: boolean;
  usesOnce: boolean; // Morblatt: vale uma vez por fase de combate
  maxAtkDice?: number; // Othroden: no máximo 3 dados
  onceCombat?: 'bastian' | 'barsh'; // dado extra pago com carta de dano ou Exaustão
  notes: string[];
}

const empty = (): Mods => ({ atkDice: 0, defDice: 0, rerollAtkBlanks: 0, rerollDefBlanks: 0, eyeToHit: 0, eyeToCrit: 0, blankToHit: 0, hitToCrit: 0, addHit: 0, addDodge: 0, critToHit: 0, forceAtkReroll: 0, forceDefReroll: 0, noPenetrate: false, usesOnce: false, notes: [] });
const has = (u: Unit, uid: number) => (u.upgradeUids ?? []).includes(uid);
const isDragon = (u: Unit) => (u.identifiers ?? []).includes('Dragon');
const wpn = (c: AttackCtx, w: string) => c.primary && new RegExp(w, 'i').test(c.weapon);
const cards = (u: Unit) => u.dmg + u.crit;
/** As tropas numeradas (Zhentarim 2 a 6, Harpistas 3 a 6...) têm a mesma habilidade da carta 1. */
const TROOPS: Record<number, number> = { 502: 501, 503: 501, 504: 501, 505: 501, 506: 501, 601: 602, 603: 602, 604: 602, 605: 602, 606: 602, 1003: 1002, 1004: 1002, 1005: 1002, 1006: 1002, 1001: 1002, 4802: 4801, 4803: 4801, 4804: 4801, 4805: 4801, 4806: 4801 };
export const baseUid = (uid: number) => TROOPS[uid] ?? uid;

/** Regras das criaturas (pelo uid da carta) e das melhorias passivas (pelo uid da melhoria). */
export function attackMods(c: AttackCtx): Mods {
  const m = empty();
  const A = c.att, D = c.def;
  const add = (k: keyof Omit<Mods, 'notes' | 'noPenetrate' | 'usesOnce'>, n: number, why: string) => { (m[k] as number) += n; m.notes.push(why); };

  // ---------- atacante: criatura ----------
  switch (baseUid(A.uid)) {
    case 4801: if (A.feinted) add('atkDice', 1, "Grixom's Raiders: +1 dado depois da Finta."); break;
    case 4401: if (!A.onceCombat && A.health - cards(A) > 2) { add('atkDice', 1, 'Bastian Embers: +1 dado, recebe 1 carta de dano virada para baixo.'); m.onceCombat = 'bastian'; } break;
    case 4901: if (c.spell && !A.onceCombat && !A.tokens.exhausted) { add('atkDice', 1, 'Barsh: +1 dado na magia, recebe Exaustão.'); m.onceCombat = 'barsh'; } break;
    case 101: if (cards(D) < cards(A)) add('atkDice', 1, 'Balagos: +1 dado contra quem tem menos cartas de dano.'); break;
    case 103: if (c.range >= 3) add('atkDice', 1, 'Eshaedra: +1 dado a Alcance 3 ou 4.'); break;
    case 2201: if (c.range === 1) add('atkDice', 1, 'Quelindritar: +1 dado a Alcance 1.'); break;
    case 501: if (c.kind === 'Melee') add('rerollAtkBlanks', 1, 'Zhentarim Warband: rola de novo 1 branco no corpo a corpo.'); break;
    case 602: if (c.primary) add('eyeToHit', 1, 'Harper Legion Elves: 1 olho vira acerto.'); break;
    case 901: if (wpn(c, 'Claw')) add('atkDice', 1, 'Arveiaturace: +1 dado com as Garras.'); break;
    case 1002: if ((A.lastSpeed ?? 0) === 4) add('atkDice', 1, 'Aaqa Elite: +1 dado depois de manobra 4.'); break;
    case 1101: if (c.attInDefFront === false) add('atkDice', 1, 'Umberlis: +1 dado contra quem não o tem no arco frontal.'); break;
    case 1601: if (c.spell) add('rerollAtkBlanks', 1, 'Rath Modar: rola de novo 1 branco na magia.'); break;
    case 2401: if (!A.air) add('atkDice', 2, 'Malebolge: +2 dados no solo.'); break;
    case 3201: if (c.primary) add('rerollAtkBlanks', 1, 'Aeryn Crestin: rola de novo 1 branco com a arma primária.'); break;
    case 3301: if (wpn(c, 'Bite')) add('eyeToHit', 1, 'Nidhogrym: 1 olho vira acerto na Mordida.'); break;
    case 3101: if (c.range === 1) add('hitToCrit', 1, 'Ulfgar: 1 acerto vira crítico a Alcance 1.'); break;
    case 4201: if (c.primary && c.kind === 'Melee') add('atkDice', 1, 'Owain Montis: +1 dado corpo a corpo.'); break;
    case 4301: if (A.tokens.target) add('eyeToCrit', 1, 'Borion: gasta Alvo para 1 olho virar crítico.'); break;
    case 4501: if (isDragon(D)) add('addHit', 1, 'Vuthala: +1 acerto contra Dragão.'); break;
    case 4601: if (D.alignment === 'Evil') add('atkDice', 1, 'Ossalur: +1 dado contra criatura Má.'); break;
    case 5101: if (c.primary && c.kind === 'Melee' && D.air) add('atkDice', 2, 'Zephrylos: +2 dados contra quem está no ar.'); break;
    case 5201: if (D.level > A.level) add('eyeToHit', 1, 'Chalthazar: 1 olho vira acerto contra nível maior.'); break;
    case 6001: if (c.kind === 'Ranged' && D.air !== A.air) add('blankToHit', 1, 'Tlaxamar: 1 branco vira acerto contra outro nível de voo.'); break;
    case 2501: if (wpn(c, 'Rock')) add('defDice', -1, 'Ancoram: o alvo da Pedra rola −1 dado de defesa.'); break;
    case 4001: if (c.attInDefFront === false) add('defDice', -2, 'Mortimer Flax: o alvo rola −2 dados de defesa.'); break;
    case 3001: if (c.range === 1) add('forceDefReroll', 1, 'Torquo: o defensor rola de novo 1 esquiva.'); break;
  }
  // ---------- atacante: melhorias ----------
  if (has(A, 127) && wpn(c, 'Tail')) { add('atkDice', 1, 'Iron Tail Spike: +1 dado na Cauda.'); add('eyeToCrit', 1, 'Iron Tail Spike: 1 olho vira crítico.'); }
  if (has(A, 303) && c.primary && c.kind === 'Melee') add('atkDice', 1, 'Frost Battle Axe: +1 dado corpo a corpo.');
  if (has(A, 1704) && c.primary && c.kind === 'Melee') add('atkDice', 1, 'Staff of the Woodlands: +1 dado corpo a corpo.');
  if (has(A, 4905) && c.primary && c.kind === 'Melee') add('atkDice', 1, 'Magic Glaive: +1 dado corpo a corpo.');
  if (has(A, 4406) && c.primary && c.kind === 'Ranged') add('atkDice', 1, 'Flaming Spear: +1 dado à distância.');
  if (has(A, 1206) && c.primary && c.kind === 'Melee') {
    if (D.alignment === 'Evil') add('atkDice', 2, 'Holy Warhammer: +2 dados contra criatura Má.');
    else if (D.alignment === 'Neutral') add('atkDice', 1, 'Holy Warhammer: +1 dado contra criatura Neutra.');
  }
  if (has(A, 503) && c.primary && c.kind === 'Melee') add('hitToCrit', 1, 'Power Attack: 1 acerto vira crítico.');
  if (has(A, 1906) && c.primary && c.kind === 'Melee' && c.range === 1) add('blankToHit', 1, 'Ferocious: 1 branco vira acerto a Alcance 1.');
  if (has(A, 4909) && c.primary && c.kind === 'Ranged' && c.range >= 3) add('hitToCrit', 1, 'Vantage: 1 acerto vira crítico a Alcance 3 ou 4.');
  if (has(A, 4505) && c.alliesNear && !c.alliesNear(A, 2).length) add('atkDice', 1, 'Loner: +1 dado sem aliados a Alcance 1-2.');

  // ---------- auras de aliados (só com a mesa) ----------
  if (c.alliesNear) {
    if (A.alignment === 'Good' && c.alliesNear(A, 1).some((x) => x.uid === 3901)) add('atkDice', 1, 'Bahamut: +1 dado para criatura Boa a Alcance 1 dele.');
    if (c.alliesNear(D, 1).some((x) => x.uid === 3401)) add('defDice', 1, 'Auroniel: +1 dado de defesa a Alcance 1 dele.');
  }

  // ---------- defensor: criatura ----------
  switch (baseUid(D.uid)) {
    case 103: if (c.range >= 3) add('defDice', 1, 'Eshaedra: +1 dado de defesa a Alcance 3 ou 4.'); break;
    case 2201: if (c.range === 1) add('defDice', 1, 'Quelindritar: +1 dado de defesa a Alcance 1.'); break;
    case 105: if ((D.lastSpeed ?? 0) >= 4) add('defDice', 2, 'Galadaeros: +2 dados de defesa depois de manobra 4 ou 5.'); break;
    case 401: if (c.attInDefFront === true) add('atkDice', -1, 'Claugiyliamatar: quem ataca do arco frontal dela rola −1 dado.'); break;
    case 1701: add('rerollDefBlanks', 1, 'Dragonfly: rola de novo 1 branco na defesa.'); break;
    case 2601: if (c.spell) add('defDice', 3, 'Seti-Ram: +3 dados de defesa contra magia.'); break;
    case 3501: if (c.kind === 'Ranged') add('defDice', 1, 'Bellatoris: +1 dado de defesa contra ataque à distância.'); break;
    case 4701: if (c.range >= 2) add('forceAtkReroll', 1, 'Hordinox: o atacante rola de novo 1 dado.'); break;
    case 5401: if (A.alignment === 'Good' && !D.usedOnce) { add('addDodge', 1, 'Morblatt: +1 esquiva contra criatura Boa.'); m.usesOnce = true; } break;
    case 201: m.noPenetrate = true; m.notes.push('Calamity: a Armadura não é atravessada por dano normal.'); break;
  }
  // ---------- defensor: melhorias ----------
  if (has(D, 1603)) add('defDice', 1, 'Tattoo of Obfuscation: +1 dado de defesa.');
  if (has(D, 308) && c.primary && c.kind === 'Ranged') add('defDice', wpn(c, 'Rock') ? 3 : 1, 'Rock Catching: dados de defesa contra ataque à distância.');
  if ((has(D, 304) || has(D, 1407)) && c.primary) add('critToHit', 1, `${has(D, 304) ? "Blackguard's Mail" : 'Sacred Plate Mail'}: 1 crítico vira acerto.`);
  if (has(D, 1506) && c.primary) add('rerollDefBlanks', 1, 'Darkleaf: rola de novo 1 dado de defesa.');
  if (has(D, 3309) && c.spell) add('defDice', 2, 'Brooch of Shielding: +2 dados contra magia.');
  if (has(D, 4110) && c.breath) add('defDice', 2, 'Cloak of Resistance: +2 dados contra sopro.');
  if (has(D, 4210) && c.area) add('defDice', 1, 'Veterans: +1 dado contra ataque em área.');
  if (has(D, 3607) && c.breath) { m.noPenetrate = true; m.notes.push('Armor Crystals: o sopro não atravessa a Armadura com dano normal.'); }
  if (c.attInDefFront === true) {
    if (has(D, 1207)) { add('defDice', 1, 'Shield of Virtue: +1 dado contra o arco frontal.'); if (c.primary) add('critToHit', 1, 'Shield of Virtue: 1 crítico vira acerto.'); }
    if (has(D, 3206)) add('defDice', 1, 'Crabshell Shield: +1 dado contra o arco frontal.');
    if (has(D, 3106)) add('defDice', c.kind === 'Ranged' ? 2 : 1, 'Arrow-Catching Shield: dados de defesa contra o arco frontal.');
  } else if (c.attInDefFront === undefined && (has(D, 1207) || has(D, 3206) || has(D, 3106))) {
    m.notes.push(`${D.name} tem escudo: se o atacante estiver no arco frontal dela, ela rola dados de defesa a mais.`);
  }
  // Othroden: quem não é Negativo e está a Alcance 1 dele rola no máximo 3 dados (arma primária ou sopro)
  if (c.nearOthroden && A.element !== 'Negative' && (c.primary || c.breath)) { m.maxAtkDice = 3; m.notes.push('Othroden: a Alcance 1 dele, no máximo 3 dados de ataque.'); }
  return m;
}

/* ---------- aplicar nos dados ---------- */

const ATK: AtkFace[] = ['hit', 'hit', 'hit', 'crit', 'eye', 'eye', 'blank', 'blank'];
const DEF: DefFace[] = ['dodge', 'dodge', 'dodge', 'eye', 'eye', 'blank', 'blank', 'blank'];

/** Re-rolagens e conversões do atacante, depois das fichas de Alvo e Concentração. */
export function modifyAttack(faces: AtkFace[], m: Mods, rng: Rng): AtkFace[] {
  const f = [...faces];
  const swap = (from: AtkFace, to: AtkFace, n: number) => { for (let i = 0; i < f.length && n > 0; i++) if (f[i] === from) { f[i] = to; n--; } };
  let r = m.rerollAtkBlanks;
  for (let i = 0; i < f.length && r > 0; i++) if (f[i] === 'blank') { f[i] = ATK[Math.floor(rng() * 8)]; r--; }
  let fr = m.forceAtkReroll; // o defensor escolhe: o melhor dado do atacante
  for (const want of ['crit', 'hit'] as AtkFace[]) for (let i = 0; i < f.length && fr > 0; i++) if (f[i] === want) { f[i] = ATK[Math.floor(rng() * 8)]; fr--; }
  swap('blank', 'hit', m.blankToHit);
  swap('eye', 'crit', m.eyeToCrit);
  swap('eye', 'hit', m.eyeToHit);
  swap('hit', 'crit', m.hitToCrit);
  for (let i = 0; i < m.addHit; i++) f.push('hit');
  return f;
}

export function modifyDefense(faces: DefFace[], m: Mods, rng: Rng): { faces: DefFace[]; extra: number } {
  const f = [...faces];
  let r = m.rerollDefBlanks;
  for (let i = 0; i < f.length && r > 0; i++) if (f[i] === 'blank') { f[i] = DEF[Math.floor(rng() * 8)]; r--; }
  let fr = m.forceDefReroll;
  for (let i = 0; i < f.length && fr > 0; i++) if (f[i] === 'dodge') { f[i] = DEF[Math.floor(rng() * 8)]; fr--; }
  return { faces: f, extra: m.addDodge };
}

/** Críticos que o defensor transforma em acertos (armaduras e escudos). */
export const applyCritToHit = (hits: number, crits: number, m: Mods) => {
  const n = Math.min(crits, m.critToHit);
  return { hits: hits + n, crits: crits - n };
};

/* ---------- efeitos fixos das melhorias ---------- */

/** Agilidade, Vida e Armadura que as melhorias mudam o tempo todo. */
export function staticBonus(upgradeUids: number[]) {
  const has1 = (id: number) => upgradeUids.includes(id);
  return {
    agility: (has1(3509) ? 1 : 0) + (has1(615) ? 1 : 0),
    health: has1(4508) ? 1 : 0,
  };
}

/* ---------- ações impressas nas criaturas ---------- */

export interface CreatureAction { id: string; label: string }

/** Sarpiel, Pacatus e Valen Shatterhelm curam com a ação e não atacam na rodada. */
export function creatureActions(u: Unit): CreatureAction[] {
  const out: CreatureAction[] = [];
  const faceUp = (u.cards ?? []).length > 0;
  if (u.uid === 1201 && u.dmg > 0) out.push({ id: 'sarpiel', label: 'Sarpiel: tirar 1 dano virado para baixo de si mesmo' });
  if ((u.uid === 2301 || u.uid === 3601) && faceUp) out.push({ id: 'flip', label: `${u.name}: virar para baixo 1 carta de dano virada para cima` });
  if (u.uid === 3601 && (u.armorLost ?? 0) > 0) out.push({ id: 'repair', label: 'Valen: consertar 1 ficha de Armadura' });
  return out;
}

/** Faz a ação da criatura. A criatura não ataca nesta rodada. */
export function doCreatureAction(u: Unit, id: string): string {
  u.noAttack = true;
  if (id === 'sarpiel') { u.dmg = Math.max(0, u.dmg - 1); return `${u.name} tirou 1 dano virado para baixo e não ataca nesta rodada.`; }
  if (id === 'repair') { u.armorLost = Math.max(0, (u.armorLost ?? 0) - 1); return `${u.name} consertou 1 ficha de Armadura e não ataca nesta rodada.`; }
  const c = u.cards?.[0];
  if (c) flipDown(u, c.key);
  return `${u.name} virou para baixo uma carta de dano e não ataca nesta rodada.`;
}

/** A IA usa a ação de cura da criatura quando vale a pena. */
export function aiCreatureAction(u: Unit, enemyAhead: boolean): CreatureAction | null {
  const acts = creatureActions(u);
  if (!acts.length) return null;
  const flip = acts.find((a) => a.id === 'flip');
  const bad = (u.cards ?? []).some((c) => ['stunned', 'dazed', 'subdued', 'panicked', 'debilitated', 'deep-wound'].includes(c.id));
  if (flip && bad) return flip;
  if (!enemyAhead) return acts.find((a) => a.id === 'repair') ?? acts.find((a) => a.id === 'sarpiel') ?? flip ?? null;
  return null;
}

/** Exaustão depois da manobra, com as exceções de Rezmir e Irthosjach. */
export function afterManeuver(u: Unit, color?: 'g' | 'w' | 'r') {
  if (color === 'r') { if (!(u.uid === 5701 && u.tokens.exhausted)) u.tokens.exhausted = true; }
  else if (color === 'g') u.tokens.exhausted = false;
  else if (color === 'w' && u.uid === 1301) u.tokens.exhausted = false; // Rezmir
}
