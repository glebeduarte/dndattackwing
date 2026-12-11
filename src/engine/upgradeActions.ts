// Ações das cartas de melhoria (magias, equipamentos, montarias, habilidades com "Ação:") e os efeitos contínuos
// que elas criam. O custo segue a carta: fichas de duração (DT), desativar, descartar ou ficha permanente (PDT).
// O efeito fica numa lista ao lado da criatura que o recebe (u.effects) e sai quando a última DT sai, na Fase Final.
// O combate (match.ts e abilities.ts) consulta estes efeitos para somar dados, cancelar acertos e bloquear ataques.

import { aiAttackRoll, aiDefenseRoll, applyAction, chooseAction, resolveDamage, type Effect, type Rng, type Special, type Unit } from './opponent';
import { band, baseDistance, inArc, sizeOf, type Pose } from './table';
import { canCastSpell, effAgility, flipDown } from './damage';
import { tt } from '../i18n/t';
import { placeZone, SPELL_END_DISCARD } from './spellEffects';

export interface Board { units: Unit[]; poses: Record<string, Pose>; round: number }

const left = (u: Unit) => Math.max(0, u.health - u.dmg - u.crit);
export const effectOf = (u: Unit, uid: number) => u.effects?.find((e) => e.uid === uid);
const isSpellSlot = (s?: Special) => !!s && (s.slot === 'Arcane' || s.slot === 'Divine');
const slotOf = (u: Unit, uid: number) => u.specials?.find((s) => s.uid === uid);
const isTroop = (u: Unit) => (u.identifiers ?? []).includes('Troop');

/** Alcance entre as bases (1 a 4), ou 0 se estiver mais longe. */
export function rangeOn(b: Board, a: Unit, x: Unit): number {
  const p = b.poses[a.id], q = b.poses[x.id];
  if (!p || !q) return 0;
  return band(baseDistance(p, sizeOf(a), q, sizeOf(x))) || 0;
}
const within = (b: Board, a: Unit, x: Unit, max: number, min = 1) => { const r = rangeOn(b, a, x); return r >= min && r <= max; };
/** x está no arco frontal de a? */
const inFront = (b: Board, a: Unit, x: Unit) => { const p = b.poses[a.id], q = b.poses[x.id]; return !!p && !!q && inArc(p, q, sizeOf(x), 'F'); };
const onTable = (b: Board, u: Unit) => u.alive && !u.escaped && !!b.poses[u.id] && left(u) > 0;

/* ---------- cartas de dano: tirar e virar ---------- */

const WORST = ['stunned', 'dazed', 'subdued', 'panicked', 'deep-wound', 'debilitated', 'confused', 'staggered', 'crippled', 'hamstrung'];
const worstCard = (x: Unit) => [...(x.cards ?? [])].sort((a, b) => (WORST.indexOf(a.id) + 1 || 99) - (WORST.indexOf(b.id) + 1 || 99))[0];
function removeDown(x: Unit, n: number) { const k = Math.min(n, x.dmg); x.dmg -= k; return k; }
function removeUp(x: Unit) {
  const c = worstCard(x);
  if (!c) return false;
  x.cards!.splice(x.cards!.indexOf(c), 1);
  x.crit = Math.max(0, x.crit - 1);
  return true;
}
function flipUp(x: Unit) { const c = worstCard(x); if (!c) return false; flipDown(x, c.key); return true; }

/* ---------- catálogo das ações ---------- */

type Cost = 'dt' | 'disable' | 'disdt' | 'discard' | 'pdt' | 'free';
type Aim = 'off' | 'def' | 'heal' | 'debuff' | 'aura' | 'util';
interface Aimed {
  who: 'selfOrFriend' | 'enemy' | 'any' | 'other';
  max: number;
  min?: number;
  front?: boolean;
  /** O alvo não pode ter quem age no arco frontal dele. */
  notInTheirFront?: boolean;
  lower?: boolean;
  ok?(b: Board, u: Unit, x: Unit): boolean;
}
interface Def {
  cost: Cost;
  n?: number;
  aim: Aim;
  /** O que o app faz, em uma ou duas frases. */
  does: string;
  /** Efeito contínuo: em quem (padrão: em quem age, ou no alvo escolhido), e o que acontece quando acaba. */
  effect?: { bad?: boolean; end?: 'discard' | 'discardExhaust' | 'exhaustSelf'; data?(b: Board, u: Unit, x: Unit | undefined, v: string | undefined): Effect['data'] };
  pick?: Aimed;
  /** Quem recebe o efeito, quando são várias criaturas. */
  group?(b: Board, u: Unit): Unit[];
  variants?(b: Board, u: Unit, x?: Unit): { id: string; label: string }[];
  req?(b: Board, u: Unit): string | null;
  run?(b: Board, u: Unit, x: Unit | undefined, v: string | undefined, rng: Rng): string;
  noAttack?: boolean;
  ai?(b: Board, u: Unit, x: Unit | undefined, v: string | undefined, s: Situation): number;
}
interface Situation { ahead: boolean; threatened: boolean }

const ENERGY = [{ id: 'Fire', label: tt("Fogo") }, { id: 'Cold', label: tt("Frio") }, { id: 'Acid', label: tt("Ácido") }, { id: 'Lightning', label: tt("Raio") }];
const healModes = (down: number) => (_b: Board, _u: Unit, x?: Unit) => {
  const out: { id: string; label: string }[] = [];
  if (!x || x.dmg > 0) out.push({ id: 'down', label: down > 1 ? tt("tirar até {0} cartas viradas para baixo", down) : tt("tirar 1 carta virada para baixo") });
  if (!x || x.cards?.length) out.push({ id: 'up', label: tt("tirar 1 carta virada para cima") });
  return out;
};
const regenModes = (_b: Board, u: Unit) => {
  const out: { id: string; label: string }[] = [];
  if (u.dmg > 0) out.push({ id: 'down', label: tt("tirar 1 carta virada para baixo") });
  if (u.cards?.length) out.push({ id: 'flip', label: tt("virar para baixo 1 carta virada para cima") });
  return out;
};
const healAi = (_b: Board, _u: Unit, x: Unit | undefined, v: string | undefined, s: Situation) => {
  if (!x) return 0;
  const bad = (x.cards ?? []).some((c) => WORST.slice(0, 5).includes(c.id));
  const val = v === 'up' || v === 'flip' ? (bad ? 4.5 : x.cards?.length ? 2.5 : 0) : x.dmg >= 2 ? 4 : x.dmg ? 2.4 : 0;
  return val - (s.ahead ? 1.2 : 0) + (left(x) <= 2 ? 1 : 0);
};
const off = (n: number) => (_b: Board, _u: Unit, _x: Unit | undefined, _v: string | undefined, s: Situation) => (s.ahead ? n : 0);
const def = (n: number) => (_b: Board, _u: Unit, _x: Unit | undefined, _v: string | undefined, s: Situation) => (s.threatened ? n : 0);
const debuff = (n: number) => (_b: Board, _u: Unit, x?: Unit) => (x ? n + Math.min(2, x.attack * 0.2) : 0);
const friends = (b: Board, u: Unit, max: number, extra?: (x: Unit) => boolean) =>
  b.units.filter((x) => onTable(b, x) && x.side === u.side && x.id !== u.id && within(b, u, x, max) && (!extra || extra(x)));
const disableOneOn = (x: Unit) => {
  const sp = (x.specials ?? []).filter((s) => !s.spent && !s.disabled).sort((a, c) => (c.kind === 'attack' ? 1 : 0) - (a.kind === 'attack' ? 1 : 0))[0];
  if (sp) { sp.disabled = true; return sp.name; }
  const passive = (x.upgradeUids ?? []).find((id) => !(x.disabledUids ?? []).includes(id));
  if (passive !== undefined) { (x.disabledUids ??= []).push(passive); return x.upgrades[(x.upgradeUids ?? []).indexOf(passive)] ?? tt("uma melhoria"); }
  return null;
};
const hasUpgradeToDisable = (_b: Board, _u: Unit, x: Unit) => (x.specials ?? []).some((s) => !s.spent && !s.disabled) || (x.upgradeUids ?? []).some((id) => !(x.disabledUids ?? []).includes(id));
const disablerRun = (b: Board, u: Unit, x?: Unit) => {
  if (!x) return tt("sem alvo");
  const name = disableOneOn(x);
  return name ? tt("desativou {0} de {1}", name, x.name) : tt("{0} não tinha melhoria para desativar", x.name);
};

const DEFS: Record<number, Def> = {
  /* ----- defesa ----- */
  1608: { cost: 'dt', n: 3, aim: 'def', effect: {}, ai: def(4), does: tt("Põe a ficha de Mirror Image ao lado dela por 3 rodadas. No primeiro ataque que passar das esquivas, o app cancela até 2 acertos ou críticos e descarta a carta.") },
  118: { cost: 'disdt', n: 2, aim: 'def', effect: {}, ai: def(3.3), does: tt("Por 2 rodadas: +2 dados de defesa contra ataques à distância e imunidade a Magic Missile.") },
  121: { cost: 'dt', n: 3, aim: 'def', effect: {}, ai: def(3.2), does: tt("Por 3 rodadas, 1 olho da defesa vira esquiva (menos contra cone e estouro).") },
  619: { cost: 'disdt', n: 1, aim: 'def', effect: {}, ai: def(3.4), does: tt("Nesta rodada: +1 dado de defesa e até 2 olhos viram esquiva (menos contra cone e estouro).") },
  3307: { cost: 'dt', n: 1, aim: 'def', effect: {}, ai: def(3.1), does: tt("Nesta rodada, +1 esquiva contra arma primária.") },
  2508: { cost: 'disdt', n: 2, aim: 'def', effect: {}, ai: def(3.5), does: tt("Por 2 rodadas, quem a ataca com arma primária rola 1 dado a menos (2 a menos se a arma for 5 ou mais).") },
  1708: { cost: 'disdt', n: 2, aim: 'def', effect: {}, ai: def(3.4), does: tt("Por 2 rodadas, +1 de Armadura.") },
  706: { cost: 'pdt', aim: 'def', effect: {}, req: (_b, u) => (u.armor > 0 ? tt("Só funciona com Armadura base 0.") : null), ai: () => 3.6, does: tt("Armadura base 1 até o fim do jogo.") },
  2207: { cost: 'disdt', n: 2, aim: 'def', effect: {}, ai: def(3.2), does: tt("Por 2 rodadas, +2 dados de defesa contra corpo a corpo. O ataque grátis da mão ainda não está no simulador.") },
  1208: { cost: 'disdt', n: 1, aim: 'def', effect: {}, ai: def(3.3), does: tt("Nesta rodada: +2 dados de defesa contra arma primária à distância, e quem a declarar alvo de corpo a corpo sofre um ataque de 2 dados que penetra Armadura, sem defesa.") },
  4408: { cost: 'disdt', n: 2, aim: 'def', effect: {}, ai: def(3), does: tt("Por 2 rodadas: cancela 1 ponto de dano de Frio, e quem não é de Fogo e a declarar alvo de corpo a corpo sofre 1 de dano.") },
  3407: { cost: 'disdt', n: 3, aim: 'def', effect: {}, ai: (b, u, _x, _v, s) => (s.threatened && b.units.some((e) => e.side !== u.side && e.alive && e.alignment === 'Evil') ? 3.2 : 0), does: tt("Por 3 rodadas, +1 dado de defesa contra criaturas Más.") },
  4109: { cost: 'disdt', n: 2, aim: 'def', effect: { end: 'discard' }, ai: (b, u, _x, _v, s) => (s.threatened && b.units.some((e) => e.side !== u.side && e.alive && e.specials?.some((q) => isSpellSlot(q) && q.kind === 'attack')) ? 3.4 : 0), does: tt("Por 2 rodadas, imune a ataques de magia. Depois a carta é descartada.") },
  409: { cost: 'disdt', n: 3, aim: 'def', effect: {}, ai: def(3.6), does: tt("Por 3 rodadas: +2 dados de defesa, e ninguém gasta ficha de Alvo contra ela. Se ela atacar, a carta sai na Fase Final.") },
  406: { cost: 'dt', n: 3, aim: 'def', effect: { data: (_b, _u, _x, v) => ({ energy: v ?? 'Fire' }) }, variants: () => ENERGY,
    ai: (b, u, _x, v, s) => (s.threatened && b.units.some((e) => e.side !== u.side && e.alive && (e.element === v || e.specials?.some((q) => q.element === v))) ? 3.1 : 0),
    does: tt("Por 3 rodadas, cancela 1 ponto de dano do tipo de energia escolhido.") },
  3508: { cost: 'dt', n: 2, aim: 'def', effect: {}, ai: (_b, u, _x, _v, s) => (s.threatened && left(u) <= 3 ? 3.8 : 0), does: tt("Por 2 rodadas: se o dano fosse derrotá-la, ela fica com 1 de Vida, ignora o resto do ataque e descarta a carta.") },
  122: { cost: 'dt', n: 2, aim: 'def', effect: { data: () => ({ absorb: 2 }) }, ai: def(3.4), does: tt("Por 2 rodadas, até 2 cartas de dano que ela receberia vão para baixo da melhoria, viradas para baixo. Depois a carta é descartada.") },
  2405: { cost: 'disdt', n: 1, aim: 'def', effect: {}, req: (_b, u) => (u.air ? tt("Só no solo.") : null), ai: def(3.2), does: tt("Nesta rodada, a Armadura não é penetrada por nenhum dano. Acaba se ela voar ou atacar.") },
  4820: { cost: 'dt', n: 1, aim: 'def', effect: { end: 'discard', data: () => ({ noAttack: true }) }, ai: (_b, u, _x, _v, s) => (s.threatened && !s.ahead && left(u) <= 2 ? 3.5 : 0), does: tt("Nesta rodada ela não ataca e só pode ser atingida por cone ou estouro, com +2 dados de defesa. Depois a carta é descartada.") },
  4107: { cost: 'dt', n: 1, aim: 'debuff', effect: { end: 'discard', data: () => ({ noAttack: true }) },
    ai: (b, u) => { const near = b.units.filter((x) => onTable(b, x) && x.id !== u.id && !x.unique && within(b, u, x, 4)); const foes = near.filter((x) => x.side !== u.side).length; return foes >= 2 && foes > near.length - foes ? 3.6 : 0; },
    does: tt("Nesta rodada ela não ataca, e nenhuma criatura que não seja única a Alcance 1-4 dela ataca. Depois a carta é descartada.") },
  4706: { cost: 'dt', n: 2, aim: 'def', effect: { end: 'discard', data: () => ({ noAttack: true }) }, ai: (_b, u, _x, _v, s) => (s.threatened && !s.ahead && left(u) <= 2 ? 3.5 : 0), does: tt("Por 2 rodadas ela não ataca e não pode ser atacada. Depois a carta é descartada.") },

  /* ----- ataque ----- */
  123: { cost: 'disdt', n: 1, aim: 'off', effect: {}, ai: (b, u, x, v, s) => (u.attack >= 3 ? off(3.9)(b, u, x, v, s) : 0), does: tt("Nesta rodada, no combate, ela pode trocar um ataque com arma primária por dois ataques separados com arma primária, cada um com 1 dado a menos. O app oferece o 2º ataque logo depois do 1º.") },
  206: { cost: 'disdt', n: 1, aim: 'off', effect: { end: 'exhaustSelf' }, ai: (b, u, x, v, s) => (u.attack >= 3 ? off(3.7)(b, u, x, v, s) : 0), does: tt("Nesta rodada, no combate, ela pode trocar um ataque com arma primária por dois ataques separados com arma primária, cada um com 1 dado a menos. Quando o efeito acaba, ela recebe Exaustão.") },
  4606: { cost: 'disdt', n: 1, aim: 'aura', effect: {}, noAttack: true, pick: { who: 'selfOrFriend', max: 4, lower: true }, ai: (b, u, x) => (x && b.units.some((e) => onTable(b, e) && e.side !== u.side && inFront(b, x, e) && within(b, x, e, 3)) ? 3.4 : 0), does: tt("Uma aliada de nível menor a Alcance 1-4 pode fazer 1 ataque a mais no combate desta rodada; se fizer, recebe Exaustão. Quem age não ataca nesta rodada.") },
  508: { cost: 'disdt', n: 1, aim: 'off', effect: {}, ai: (_b, _u, _x, _v, s) => (s.ahead || s.threatened ? 3.5 : 0), does: tt("Nesta rodada, +1 dado de ataque e +1 dado de defesa.") },
  3108: { cost: 'dt', n: 1, aim: 'off', effect: { end: 'discard' }, ai: off(3.4), does: tt("Nesta rodada, +1 dado de ataque e +1 dado de defesa. Depois a carta é descartada.") },
  114: { cost: 'disdt', n: 1, aim: 'off', effect: {}, ai: off(3.6), does: tt("Nesta rodada, +1 dado contra quem está no arco frontal, e ela rola de novo todos os brancos uma vez.") },
  129: { cost: 'dt', n: 1, aim: 'off', effect: {}, ai: off(3.3), does: tt("Nesta rodada, na Mordida ou na Cauda, 1 olho vira crítico e os outros olhos viram acertos.") },
  307: { cost: 'dt', n: 2, aim: 'off', effect: { end: 'discard' }, ai: off(3.5), does: tt("Por 2 rodadas, no corpo a corpo: +1 dado e 1 acerto vira crítico (sem efeito contra criaturas de Veneno). Depois a carta é descartada.") },
  804: { cost: 'disdt', n: 1, aim: 'off', effect: {}, ai: off(3.8), does: tt("Nesta rodada, com a arma primária, todos os acertos viram críticos.") },
  1408: { cost: 'disdt', n: 2, aim: 'off', effect: {}, ai: off(3.4), does: tt("Por 2 rodadas, +1 dado no corpo a corpo com a arma primária, e o ataque passa a ser de Fogo.") },
  3406: { cost: 'disdt', n: 2, aim: 'off', effect: {}, ai: off(3.5), does: tt("Por 2 rodadas, +1 dado no corpo a corpo com a arma primária (ataque Positivo), e o alvo rola no máximo 2 dados de defesa.") },
  2703: { cost: 'disdt', n: 2, aim: 'off', effect: {}, ai: (_b, _u, _x, _v, s) => (s.ahead || s.threatened ? 3.4 : 0), does: tt("Por 2 rodadas, +1 dado no ataque corpo a corpo e +1 dado de defesa contra corpo a corpo.") },
  1703: { cost: 'disdt', n: 2, aim: 'off', effect: {}, ai: off(3.8), does: tt("Por 2 rodadas: +2 dados e +1 de alcance no corpo a corpo com a arma primária, e a ação de Investida. Magias e equipamentos ficam desativados enquanto durar.") },
  3203: { cost: 'disdt', n: 2, aim: 'off', effect: {}, ai: (_b, _u, _x, _v, s) => (s.ahead || s.threatened ? 3.4 : 0), does: tt("Por 2 rodadas: +1 dado no corpo a corpo com a arma primária e Armadura base 2. Magias ficam desativadas enquanto durar.") },
  4403: { cost: 'dt', n: 1, aim: 'off', effect: { end: 'discard' }, ai: off(3.7), does: tt("Nesta rodada, +3 dados no corpo a corpo com a arma primária, e quem a atacar rola +1 dado. Depois a carta é descartada.") },
  4507: { cost: 'dt', n: 1, aim: 'off', effect: { end: 'discard' }, ai: off(3.5), does: tt("No próximo ataque desta rodada ela rola de novo os brancos e transforma os olhos em acertos. Depois a carta é descartada.") },
  1507: { cost: 'dt', n: 1, aim: 'off', effect: { end: 'discard' }, ai: (b, u, x, v, s) => (u.attacks.some((a) => /Bow/i.test(a.description)) ? off(3.6)(b, u, x, v, s) : 0), does: tt("Nesta rodada, os ataques com arco (arma primária) penetram a Armadura. Depois a carta é descartada.") },

  /* ----- cura ----- */
  124: { cost: 'discard', aim: 'heal', noAttack: true, pick: { who: 'selfOrFriend', max: 2, ok: (_b, _u, x) => x.element !== 'Negative' && (x.dmg > 0 || !!x.cards?.length) }, variants: healModes(2), ai: healAi,
    run: (_b, _u, x, v) => (v === 'up' ? (removeUp(x!) ? tt("{0} perdeu 1 carta de dano virada para cima", x!.name) : tt("nada a tirar")) : tt("{0} perdeu {1} carta(s) virada(s) para baixo", x!.name, removeDown(x!, 2))),
    does: tt("Tira até 2 cartas de dano viradas para baixo (ou 1 virada para cima) dela ou de uma aliada a Alcance 1-2 que não seja Negativa. Ela não ataca nesta rodada.") },
  2308: { cost: 'disable', aim: 'heal', noAttack: true, pick: { who: 'selfOrFriend', max: 2, ok: (_b, _u, x) => x.element !== 'Negative' && (x.dmg > 0 || !!x.cards?.length) },
    variants: (_b, _u, x) => [...(!x || x.dmg > 0 ? [{ id: 'down', label: tt("tirar 1 carta virada para baixo") }] : []), ...(!x || x.cards?.length ? [{ id: 'flip', label: tt("virar para baixo 1 carta virada para cima") }] : [])], ai: healAi,
    run: (_b, _u, x, v) => (v === 'flip' ? (flipUp(x!) ? tt("{0} virou para baixo 1 carta de dano", x!.name) : tt("nada a virar")) : tt("{0} perdeu {1} carta virada para baixo", x!.name, removeDown(x!, 1))),
    does: tt("Tira 1 carta de dano virada para baixo, ou vira para baixo 1 carta virada para cima, dela ou de uma aliada a Alcance 1-2 que não seja Negativa. Ela não ataca nesta rodada.") },
  711: { cost: 'discard', aim: 'heal', noAttack: true, req: (_b, u) => (u.dmg || u.cards?.length ? null : tt("Ela não tem cartas de dano.")),
    ai: (_b, u, _x, _v, s) => (u.dmg + u.crit >= 3 ? 4.5 - (s.ahead ? 1 : 0) : 0),
    run: (_b, u) => { const n = u.dmg; u.dmg = 0; let f = 0; while (flipUp(u)) f++; return tt("tirou {0} carta(s) virada(s) para baixo e virou {1} para baixo", n, f); },
    does: tt("Tira todas as cartas de dano viradas para baixo e vira para baixo as que estão para cima. Ela não ataca nesta rodada.") },
  207: { cost: 'discard', aim: 'heal', variants: (_b, u) => [...((u.armorLost ?? 0) > 0 ? [{ id: 'armor', label: tt("consertar 1 ficha de Armadura") }] : []), ...(u.dmg || u.cards?.length ? [{ id: 'cards', label: tt("virar 1 carta e tirar até 2 viradas para baixo") }] : [])],
    ai: (_b, u, _x, v) => (v === 'armor' ? 3.2 : u.dmg + u.crit >= 2 ? 3.8 : 0),
    run: (_b, u, _x, v) => { if (v === 'armor') { u.armorLost = Math.max(0, (u.armorLost ?? 0) - 1); return tt("consertou 1 ficha de Armadura"); } flipUp(u); return tt("tirou {0} carta(s) virada(s) para baixo", removeDown(u, 2)); },
    does: tt("Conserta 1 ficha de Armadura, ou vira 1 carta de dano para baixo e tira até 2 viradas para baixo.") },
  3403: { cost: 'dt', n: 3, aim: 'heal', variants: regenModes, ai: (b, u, _x, v, s) => healAi(b, u, u, v, s), run: (_b, u, _x, v) => (v === 'flip' ? (flipUp(u), tt("virou 1 carta de dano para baixo")) : tt("tirou {0} carta virada para baixo", removeDown(u, 1))), does: tt("Tira 1 carta de dano virada para baixo ou vira para baixo 1 virada para cima.") },
  4903: { cost: 'dt', n: 3, aim: 'heal', variants: regenModes, ai: (b, u, _x, v, s) => healAi(b, u, u, v, s), run: (_b, u, _x, v) => (v === 'flip' ? (flipUp(u), tt("virou 1 carta de dano para baixo")) : tt("tirou {0} carta virada para baixo", removeDown(u, 1))), does: tt("Tira 1 carta de dano virada para baixo ou vira para baixo 1 virada para cima.") },
  5107: { cost: 'dt', n: 2, aim: 'heal', req: (_b, u) => (u.cards?.length ? null : tt("Ela não tem carta de dano virada para cima.")), ai: (b, u, _x, _v, s) => healAi(b, u, u, 'flip', s), run: (_b, u) => (flipUp(u), tt("virou 1 carta de dano para baixo")), does: tt("Vira para baixo 1 carta de dano virada para cima.") },
  3811: { cost: 'dt', n: 3, aim: 'heal', noAttack: true, effect: { end: 'discard' }, pick: { who: 'selfOrFriend', max: 1, front: true, ok: (_b, _u, x) => x.element !== 'Negative' }, ai: (_b, _u, x, _v, s) => (x && x.dmg + x.crit >= 2 && !s.ahead ? 3.6 : 0), does: tt("Por 3 rodadas, no começo da Fase Final, quem recebe tira 1 carta virada para baixo ou vira 1 para baixo. Quem age não ataca nesta rodada.") },

  /* ----- contra o inimigo ----- */
  405: { cost: 'free', aim: 'debuff', pick: { who: 'enemy', max: 2, front: true, lower: true, ok: (_b, _u, x) => !x.tokens.exhausted }, ai: debuff(3.4), run: (_b, _u, x) => { x!.tokens.exhausted = true; return tt("{0} recebeu uma ficha de Exaustão", x!.name); }, does: tt("Uma criatura de nível menor a Alcance 1-2 no arco frontal recebe uma ficha de Exaustão.") },
  806: { cost: 'dt', n: 1, aim: 'debuff', effect: { bad: true, end: 'discardExhaust', data: () => ({ noAttack: true }) }, pick: { who: 'any', max: 2, notInTheirFront: true }, ai: (_b, u, x) => (x && x.side !== u.side ? 3.8 + x.attack * 0.2 : 0), does: tt("Uma criatura a Alcance 1-2 que não a tem no arco frontal não ataca nesta rodada. Depois a carta é descartada e ela recebe Exaustão.") },
  1805: { cost: 'dt', n: 1, aim: 'debuff', effect: { end: 'discard', data: (_b, u) => ({ pair: u.id }) }, pick: { who: 'any', max: 2, front: true, lower: true }, ai: () => 0, does: tt("Ela e uma criatura de nível menor a Alcance 1-2 no arco frontal não se atacam nesta rodada. Depois a carta é descartada.") },
  2004: { cost: 'disdt', n: 1, aim: 'debuff', effect: { bad: true }, pick: { who: 'any', max: 2, front: true }, ai: (_b, u, x) => (x && x.side !== u.side && x.attack > 3 ? 3.5 : 0), does: tt("Nesta rodada, a criatura escolhida (Alcance 1-2, arco frontal) rola no máximo 3 dados ao atacar e ao defender.") },
  2906: { cost: 'dt', n: 2, aim: 'debuff', effect: { bad: true, end: 'discard' }, pick: { who: 'any', max: 3, front: true }, ai: (_b, u, x) => (x && x.side !== u.side && x.attack > 3 ? 3.4 + (x.attack - 3) * 0.3 : 0), does: tt("Por 2 rodadas, a arma primária da criatura escolhida (Alcance 1-3, arco frontal) vale no máximo 3. Depois a carta é descartada.") },
  5604: { cost: 'dt', n: 2, aim: 'debuff', effect: { bad: true, end: 'discard' }, pick: { who: 'any', max: 3, front: true, ok: (_b, _u, x) => !isTroop(x) }, ai: (_b, u, x) => (x && x.side !== u.side ? 3.4 + x.agility * 0.3 : 0), does: tt("Por 2 rodadas, a criatura escolhida (Alcance 1-3, arco frontal, sem ser tropa) rola no máximo 1 dado de defesa. Depois a carta é descartada.") },
  2109: { cost: 'disdt', n: 2, aim: 'debuff', effect: { bad: true, end: 'discard' }, pick: { who: 'any', max: 4, front: true, ok: (_b, _u, x) => x.attacks.some((a) => /Tail/i.test(a.description)) }, ai: debuff(3.2), does: tt("Por 2 rodadas, a criatura escolhida (Alcance 1-4, arco frontal, com ataque de Cauda) não ataca com a Cauda e, no ar, só faz retas e inclinações. Depois a carta é descartada.") },
  1505: { cost: 'pdt', aim: 'debuff', effect: { bad: true, data: (_b, u) => ({ by: u.id }) }, pick: { who: 'enemy', max: 3 }, ai: debuff(3.2), does: tt("Até o fim do jogo, ela rola +1 dado sempre que atacar a criatura escolhida (Alcance 1-3).") },
  4704: { cost: 'disdt', n: 1, aim: 'debuff', effect: { bad: true }, group: (b, u) => b.units.filter((x) => onTable(b, x) && x.id !== u.id && within(b, u, x, 2) && inFront(b, u, x)), ai: (b, u) => { const g = DEFS[4704].group!(b, u); return g.some((x) => x.side === u.side) ? 0 : g.length ? 3 + g.length * 0.4 : 0; },
    run: (b, u) => { const g = DEFS[4704].group!(b, u); for (const x of g) x.tokens.target = false; return tt("a fumaça pegou {0}", g.map((x) => x.name).join(', ') || tt('ninguém')); },
    does: tt("Toda criatura num cone de Alcance 2 no arco frontal (no solo e no ar) perde as fichas de Alvo e rola 1 dado de ataque a menos nesta rodada.") },
  113: { cost: 'disable', aim: 'debuff', pick: { who: 'enemy', max: 2, notInTheirFront: true, ok: hasUpgradeToDisable }, ai: debuff(3.2), run: (b, u, x) => disablerRun(b, u, x), does: tt("Desativa 1 melhoria de uma criatura a Alcance 1-2 que não a tem no arco frontal. O app escolhe a melhoria (ataques primeiro).") },
  1307: { cost: 'discard', aim: 'debuff', pick: { who: 'enemy', max: 2, front: true, ok: hasUpgradeToDisable }, ai: debuff(2.8), run: (b, u, x) => disablerRun(b, u, x), does: tt("Desativa 1 melhoria de uma criatura a Alcance 1-2 no arco frontal. O app escolhe a melhoria (ataques primeiro).") },
  5207: { cost: 'disable', aim: 'debuff', pick: { who: 'enemy', max: 3, front: true, ok: hasUpgradeToDisable }, ai: debuff(3.2), run: (b, u, x) => disablerRun(b, u, x), does: tt("Desativa 1 melhoria de uma criatura a Alcance 1-3 no arco frontal. O app escolhe a melhoria (ataques primeiro). A ação grátis ainda não está no simulador.") },
  4307: { cost: 'dt', n: 2, aim: 'debuff', pick: { who: 'enemy', max: 2, front: true, notInTheirFront: true, ok: hasUpgradeToDisable }, ai: debuff(3.1), run: (b, u, x) => disablerRun(b, u, x), does: tt("Desativa 1 melhoria de uma criatura a Alcance 1-2 no arco frontal que não a tem no arco frontal dela.") },
  6002: { cost: 'discard', aim: 'debuff', pick: { who: 'enemy', max: 2, front: true, ok: hasUpgradeToDisable }, ai: debuff(2.8), run: (b, u, x) => disablerRun(b, u, x), does: tt("Desativa 1 melhoria de uma criatura a Alcance 1-2 no arco frontal.") },

  /* ----- aliados ----- */
  306: { cost: 'dt', n: 1, aim: 'aura', effect: {}, group: (b, u) => friends(b, u, 2, (x) => x.level < u.level), ai: (b, u) => DEFS[306].group!(b, u).length * 1.6, does: tt("Nesta rodada, as aliadas de nível menor a Alcance 1-2 rolam +1 dado com a arma primária.") },
  3907: { cost: 'dt', n: 1, aim: 'aura', effect: { end: 'discard' }, group: (b, u) => [u, ...friends(b, u, 2)], ai: (b, u, _x, _v, s) => (s.threatened ? 2.4 + DEFS[3907].group!(b, u).length * 0.6 : 0), does: tt("Nesta rodada, ela e as aliadas a Alcance 1-2 rolam +1 dado de defesa, e criatura Má que causar dano a uma delas recebe Exaustão. Depois a carta é descartada.") },
  4208: { cost: 'dt', n: 1, aim: 'aura', effect: {}, group: (b, u) => friends(b, u, 3, (x) => x.level < u.level && isTroop(x)), ai: (b, u) => DEFS[4208].group!(b, u).length * 1.8, does: tt("Nesta rodada, tropas aliadas de nível menor a Alcance 1-3, com 2 ou mais soldados, rolam +1 dado de ataque e de defesa.") },
  4209: { cost: 'dt', n: 1, aim: 'aura', effect: {}, group: (b, u) => friends(b, u, 3, (x) => x.level < u.level && isTroop(x)), ai: (b, u) => DEFS[4209].group!(b, u).length * 1.8, does: tt("Nesta rodada, tropas aliadas de nível menor a Alcance 1-3, com 2 ou mais soldados, rolam +1 dado de ataque e de defesa.") },
  4106: { cost: 'dt', n: 1, aim: 'aura', effect: {}, group: (b, u) => friends(b, u, 3, (x) => x.level < u.level && isTroop(x)), ai: (b, u) => DEFS[4106].group!(b, u).length * 1.6, does: tt("Nesta rodada, tropas aliadas de nível menor a Alcance 1-3 rolam +1 dado de defesa (2 a mais com 4 ou mais soldados).") },
  5307: { cost: 'dt', n: 1, aim: 'aura', effect: {}, group: (b, u) => [u, ...friends(b, u, 2)], ai: (b, u, _x, _v, s) => (s.ahead ? 2.4 + DEFS[5307].group!(b, u).length * 0.5 : 0), does: tt("Nesta rodada, ela e as aliadas a Alcance 1-2 transformam 1 olho em crítico no primeiro ataque.") },
  5404: { cost: 'dt', n: 1, aim: 'aura', effect: {}, group: (b, u) => [u, ...friends(b, u, 3, (x) => x.alignment === 'Evil')], ai: (b, u, _x, _v, s) => (s.ahead ? 2.4 + DEFS[5404].group!(b, u).length * 0.5 : 0), does: tt("Nesta rodada, ela e as aliadas Más a Alcance 1-3 transformam 1 branco em acerto no primeiro ataque.") },
  5603: { cost: 'dt', n: 1, aim: 'aura', effect: { end: 'discard' }, ai: (b, u) => friends(b, u, 3, (x) => x.alignment === 'Evil').length * 1.5, does: tt("Nesta rodada, as aliadas Más a Alcance 1-3 dela rolam +1 dado contra criaturas Neutras e +2 contra Boas. Depois a carta é descartada.") },
  2408: { cost: 'dt', n: 1, aim: 'aura', effect: { end: 'discard' }, ai: (b, u) => { const near = b.units.filter((x) => onTable(b, x) && x.id !== u.id && within(b, u, x, 4)); const foes = near.filter((x) => x.side !== u.side).length; return foes >= 2 && foes > near.length - foes ? 3.5 : 0; }, does: tt("Nesta rodada, toda criatura a Alcance 1-4 dela rola 1 dado de ataque e 1 de defesa a menos. Ela não é afetada. Depois a carta é descartada.") },
  5006: { cost: 'dt', n: 1, aim: 'aura', effect: {}, group: (b, u) => b.units.filter((x) => onTable(b, x) && x.side === u.side), req: (b, u) => (b.units.filter((x) => onTable(b, x) && x.side === u.side).length > b.units.filter((x) => onTable(b, x) && x.side !== u.side).length ? null : tt("Só com mais criaturas na mesa do que o oponente.")), ai: (_b, _u, _x, _v, s) => (s.ahead ? 3.2 : 0), does: tt("Nesta rodada, ela e as aliadas transformam 1 olho em acerto ao atacar as criaturas do oponente.") },

  2708: { cost: 'disdt', n: 2, aim: 'debuff', pick: { who: 'enemy', max: 3, front: true }, ai: (b, u, x) => (x ? 3.2 + b.units.filter((e) => onTable(b, e) && e.side !== u.side && e.id !== x.id && within(b, x, e, 1)).length * 0.6 : 0),
    run: (b, u, x) => placeZone(b as never, u, slotOf(u, 2708)!, x!).join(' '),
    does: tt("Põe a ficha de estouro sobre o inimigo escolhido (Alcance 1-3, arco frontal) por 2 rodadas: quem estiver a Alcance 1 dela rola 1 dado de defesa a menos.") },
  5608: { cost: 'disdt', n: 2, aim: 'def', effect: {}, ai: def(3.5), does: tt("Por 2 rodadas: ninguém gasta ficha de Alvo contra ela, e ela rola +1 dado de defesa.") },
  3207: { cost: 'disdt', n: 2, aim: 'def', effect: {}, ai: (b, u, _x, _v, s) => (s.threatened && b.units.some((e) => e.side !== u.side && e.alive && e.specials?.some((q) => isSpellSlot(q))) ? 3.1 : 0), does: tt("Por 2 rodadas, nenhuma criatura inimiga consegue pôr ficha de efeito nela.") },
  5208: { cost: 'dt', n: 3, aim: 'util', ai: (b, u) => adventurers(b, u).length >= 1 ? 3.3 : 0,
    run: (b, u) => {
      const who = [u, ...adventurers(b, u)].filter((x) => !x.tokens.exhausted);
      const done = who.map((x) => { const a = chooseAction(x, situation(b, x).ahead); applyAction(x, a); return a ? `${x.name}: ${a}` : null; }).filter(Boolean);
      return done.length ? tt("ações grátis: {0}", done.join(', ')) : tt("ninguém fez ação grátis");
    },
    does: tt("Ela e as aliadas aventureiras (únicas, base pequena, sem ser tropa) a Alcance 1-3 no mesmo nível fazem uma ação da barra de graça. O app escolhe a ação de cada uma.") },

  /* ----- utilidade ----- */
  704: { cost: 'free', aim: 'util', req: (_b, u) => (u.specials?.some((s) => s.slot === 'Arcane' && s.disabled) ? null : tt("Nenhuma magia Arcana está desativada.")), ai: () => 3.6, run: (_b, u) => { let n = 0; for (const s of u.specials ?? []) if (s.slot === 'Arcane' && s.disabled) { s.disabled = false; n++; } return tt("reativou {0} magia(s) Arcana(s)", n); }, does: tt("Tira a ficha de desativada de todas as magias Arcanas dela.") },
  3506: { cost: 'free', aim: 'util', req: (b, u) => (b.units.some((x) => onTable(b, x) && x.side !== u.side && within(b, u, x, 4)) ? null : tt("Nenhum inimigo a Alcance 1-4.")), ai: off(2.9), run: (_b, u) => { u.tokens.target = true; return tt("adquiriu alvo"); }, does: tt("Faz a ação de Adquirir alvo.") },
  4306: { cost: 'free', aim: 'util', ai: off(2.9), run: (_b, u) => { u.tokens.concentrate = true; return tt("recebeu uma ficha de Concentração"); }, does: tt("Faz a ação de Concentração.") },
  3507: { cost: 'free', aim: 'util', ai: off(2.9), run: (_b, u) => { u.tokens.concentrate = true; return tt("recebeu uma ficha de Concentração"); }, does: tt("Faz a ação de Concentração. A ação grátis de magia Divina ainda não está no simulador.") },
  510: { cost: 'free', aim: 'util', ai: def(3), run: (_b, u) => { u.tokens.dodge = true; return tt("recebeu ficha de Esquiva"); }, does: tt("Põe fichas de Esquiva ao lado da tropa. No simulador ela fica com 1 ficha, porque a mesa só guarda uma.") },
  707: { cost: 'disable', aim: 'util', pick: { who: 'selfOrFriend', max: 3, ok: (_b, _u, x) => !!x.effects?.some((e) => e.spell && e.bad) }, ai: () => 3.7,
    run: (b, _u, x) => { const e = x!.effects!.find((q) => q.spell && q.bad)!; endEffect(b, x!, e); return tt("tirou {0} de {1}", e.name, x!.name); },
    does: tt("Tira de si mesma ou de uma aliada a Alcance 1-3 o efeito de uma magia do inimigo.") },
  5406: { cost: 'disable', aim: 'util', pick: { who: 'other', max: 3, ok: (_b, u, x) => !!x.effects?.some((e) => e.spell && (x.side === u.side ? e.bad : !e.bad)) }, ai: () => 3.6,
    run: (b, u, x) => { const e = x!.effects!.find((q) => q.spell && (x!.side === u.side ? q.bad : !q.bad))!; endEffect(b, x!, e); return tt("tirou {0} de {1}", e.name, x!.name); },
    does: tt("Tira o efeito de uma magia de si mesma ou de outra criatura a Alcance 1-3 (de aliada, a magia ruim; de inimiga, a boa).") },
};
// Draconic Nature (duas edições) e Angelic Resistance: tiram 1 DT de um efeito inimigo ao lado dela.
for (const uid of [1807, 3956, 1203]) {
  DEFS[uid] = { cost: 'free', aim: 'util', req: (b, u) => (u.effects?.some((e) => e.bad && b.units.find((x) => x.id === e.src)?.side !== u.side) ? null : tt("Nenhum efeito inimigo ao lado dela.")), ai: () => 3.3,
    run: (b, u) => {
      const e = u.effects!.find((q) => q.bad && b.units.find((x) => x.id === q.src)?.side !== u.side)!;
      const src = b.units.find((x) => x.id === e.src), s = src && slotOf(src, e.uid);
      if (s && s.ready > 0) s.ready -= 1;
      if (!e.perm) { e.left -= 1; if (e.left <= 0) endEffect(b, u, e); }
      return tt("tirou 1 ficha de duração de {0}", e.name);
    },
    does: tt("Tira 1 ficha de duração da melhoria de um inimigo cujo efeito está ao lado dela.") };
}

/** Aventureiras aliadas para o Party Leader: únicas, base pequena, sem ser tropa, no mesmo nível, a Alcance 1-3. */
function adventurers(b: Board, u: Unit) {
  return friends(b, u, 3, (x) => !!x.unique && (x.base ?? 'Small') === 'Small' && !isTroop(x) && x.air === u.air);
}

/* ---------- efeitos: criar e acabar ---------- */

function makeEffect(u: Unit, uid: number, d: Def, x: Unit | undefined, v: string | undefined, b: Board): Effect {
  const s = slotOf(u, uid);
  return { uid, name: s?.name ?? String(uid), src: u.id, left: d.cost === 'pdt' ? 1 : d.n ?? 1, perm: d.cost === 'pdt', spell: isSpellSlot(s), bad: d.effect?.bad, data: d.effect?.data?.(b, u, x, v) };
}

/** Tira o efeito de quem o carrega e cumpre o que a carta manda quando ele acaba. */
export function endEffect(b: Board, holder: Unit, e: Effect) {
  holder.effects = (holder.effects ?? []).filter((q) => q !== e);
  const src = b.units.find((x) => x.id === e.src);
  const s = src && slotOf(src, e.uid);
  const d = DEFS[e.uid];
  if (s && e.perm) s.ready = 0;
  if ((d?.effect?.end || (!d && SPELL_END_DISCARD.has(e.uid))) && s) s.spent = true;
  if (d?.effect?.end === 'discardExhaust' && src) src.tokens.exhausted = true;
  if (d?.effect?.end === 'exhaustSelf') holder.tokens.exhausted = true;
  // Parley: o efeito sai das duas criaturas juntas
  if (e.uid === 1805 && e.data?.pair) {
    const other = b.units.find((x) => x.id === e.data!.pair);
    const o = other?.effects?.find((q) => q.uid === 1805);
    if (other && o) other.effects = other.effects!.filter((q) => q !== o);
  }
}

/** Fase Final: Regenerate cura, depois sai 1 ficha de duração de cada efeito. */
export function endPhaseEffects(b: Board): string[] {
  const out: string[] = [];
  for (const u of b.units) {
    if (!u.effects?.length) continue;
    if (u.alive && effectOf(u, 3811)) {
      if (flipUp(u)) out.push(tt("Regenerate: {0} virou 1 carta de dano para baixo.", u.name));
      else if (removeDown(u, 1)) out.push(tt("Regenerate: {0} tirou 1 carta de dano.", u.name));
    }
    for (const e of [...u.effects]) {
      if (e.uid === 409 && e.data?.attacked) { endEffect(b, u, e); const s = slotOf(u, 409); if (s) s.spent = true; out.push(tt("{0} atacou invisível: Invisibility foi descartada.", u.name)); continue; }
      if (e.perm) continue;
      e.left -= 1;
      if (e.left <= 0) endEffect(b, u, e);
    }
  }
  return out;
}

/* ---------- opções para a tela e para a IA ---------- */

export interface UpgradeOption {
  key: string;
  uid: number;
  name: string;
  label: string;
  /** Uma linha: custo e alvo. */
  sub: string;
  /** O que o app faz. */
  does: string;
  ok: boolean;
  why?: string;
  /** O simulador resolve esta carta. */
  impl: boolean;
  /** Ação grátis (Evil Sorcerer): não gasta a ação da criatura. */
  free?: boolean;
}

/** Evil Sorcerer pronto para fazer a ação de uma magia Arcana como ação grátis. */
export function evilSorcerer(u: Unit): Special | null {
  const s = slotOf(u, 3306);
  return s && !s.spent && !s.disabled && s.ready <= 0 && !(u.disabledUids ?? []).includes(3306) ? s : null;
}

const COST_TXT: Record<Cost, (n?: number) => string> = {
  dt: (n) => tt("{0} ficha(s) de duração", n ?? 1),
  disable: () => tt("desativa a carta"),
  disdt: (n) => tt("desativa a carta e põe {0} ficha(s) de duração", n ?? 1),
  discard: () => tt("descarta a carta"),
  pdt: () => tt("ficha permanente"),
  free: () => tt("sem custo"),
};

/** A melhoria pode ser ativada agora? Devolve o motivo quando não pode. */
function blocked(b: Board, u: Unit, s: Special, d?: Def): string | null {
  if (s.spent) return tt("Carta já descartada.");
  if (s.disabled) return tt("Carta desativada: use uma ação para reativar.");
  if (s.ready > 0) return s.ready > 90 ? tt("O efeito permanente já está em jogo.") : tt("Ainda tem {0} ficha(s) de duração.", s.ready);
  if (isSpellSlot(s) && !canCastSpell(u)) return u.effects?.some((e) => e.uid === 908) ? tt("Feeblemind impede magias.") : tt("A carta Confuso impede magias.");
  if (isSpellSlot(s) && (effectOf(u, 1703) || effectOf(u, 3203))) return tt("Magias desativadas enquanto durar a transformação.");
  if (s.slot === 'Equipment' && effectOf(u, 1703)) return tt("Equipamentos desativados na forma de urso.");
  if ((u.disabledUids ?? []).includes(s.uid)) return tt("Carta desativada por um inimigo.");
  return d?.req?.(b, u) ?? null;
}

function targetsFor(b: Board, u: Unit, p: Aimed): Unit[] {
  return b.units.filter((x) => {
    if (!onTable(b, x) || x.obj) return false;
    if (p.who === 'enemy' && x.side === u.side) return false;
    if (p.who === 'selfOrFriend' && x.side !== u.side) return false;
    if (x.id === u.id) { if (p.who !== 'selfOrFriend' && p.who !== 'other') return false; }
    else {
      if (!within(b, u, x, p.max, p.min ?? 1)) return false;
      if (p.front && !inFront(b, u, x)) return false;
      if (p.notInTheirFront && inFront(b, x, u)) return false;
    }
    if (p.lower && x.level >= u.level) return false;
    if (x.effects?.some((e) => e.uid === 4706)) return false; // Ethereal Stride: imune a ações de outras criaturas
    return !p.ok || p.ok(b, u, x);
  });
}

/** Todas as ações de melhoria da criatura, com o motivo quando não dá para usar agora. Inclui reativar cartas desativadas. */
export function upgradeOptions(b: Board, u: Unit): UpgradeOption[] {
  const out: UpgradeOption[] = [];
  for (const s of u.specials ?? []) {
    if (s.disabled && !s.spent) out.push({ key: `re|${s.uid}`, uid: s.uid, name: s.name, label: tt("Reativar {0}", s.name), sub: tt("tira a ficha de desativada"), does: tt("Usa a ação para tirar a ficha de desativada desta carta. Ela volta a poder ser usada."), ok: true, impl: true });
    if (!/\*Action(:\*|\*:)/.test(s.text)) continue;
    const d = DEFS[s.uid];
    if (!d) { out.push({ key: `x|${s.uid}`, uid: s.uid, name: s.name, label: s.name, sub: tt("ainda não automatizada"), does: tt("O simulador ainda não resolve a ação desta carta. Use outra ação."), ok: false, why: tt("Ainda não automatizada no simulador."), impl: false }); continue; }
    if (s.disabled) continue;
    const why = blocked(b, u, s, d);
    const sub = COST_TXT[d.cost](d.n);
    const base = { uid: s.uid, name: s.name, does: d.does, impl: true };
    if (why) { out.push({ ...base, key: `u|${s.uid}`, label: s.name, sub, ok: false, why }); continue; }
    const tg = d.pick ? targetsFor(b, u, d.pick) : [undefined];
    if (!tg.length) { out.push({ ...base, key: `u|${s.uid}`, label: s.name, sub, ok: false, why: tt("Nenhum alvo válido agora.") }); continue; }
    const es = s.slot === 'Arcane' ? evilSorcerer(u) : null;
    for (const x of tg) {
      const vs = d.variants?.(b, u, x) ?? [undefined];
      for (const v of vs) {
        const parts = [x && x.id !== u.id ? tt("em {0}", x.name) : x ? tt("em si mesma") : '', v?.label ?? ''].filter(Boolean).join(' · ');
        const label = parts ? `${s.name}: ${parts}` : s.name;
        const tail = `|${s.uid}|${x?.id ?? ''}|${v?.id ?? ''}`;
        out.push({ ...base, key: `u${tail}`, label, sub, ok: true });
        if (es) out.push({ ...base, key: `f${tail}`, label: tt("{0} (ação grátis)", label), sub: tt("{0}; Evil Sorcerer: 3 fichas de duração, e ela ainda faz a ação normal", sub), does: tt("Evil Sorcerer faz esta ação de graça: põe 3 fichas de duração no Evil Sorcerer, e a criatura continua podendo fazer uma ação comum. {0}", d.does), ok: true, free: true });
      }
    }
  }
  return out;
}

/** Faz a ação de melhoria escolhida. Devolve a frase para o histórico. */
export function doUpgradeAction(b: Board, u: Unit, key: string, rng: Rng): string {
  const [kind, uidS, xid, v] = key.split('|');
  const uid = Number(uidS);
  const s = slotOf(u, uid);
  if (!s) return tt("nada aconteceu");
  if (kind === 're') { s.disabled = false; return tt("reativou {0}", s.name); }
  const d = DEFS[uid];
  if (!d || blocked(b, u, s, d)) return tt("nada aconteceu");
  if (kind === 'f') { const es = evilSorcerer(u); if (!es) return tt("nada aconteceu"); es.ready = 3; }
  const x = xid ? b.units.find((y) => y.id === xid) : undefined;
  // custo
  if (d.cost === 'discard') s.spent = true;
  if (d.cost === 'disable' || d.cost === 'disdt') s.disabled = true;
  if (d.cost === 'dt' || d.cost === 'disdt') s.ready = d.n ?? 1;
  if (d.cost === 'pdt') s.ready = 999;
  // Counterspell: a magia é anulada depois de pagar o custo
  const cs = isSpellSlot(s) && d.aim !== 'util' ? counterspell(b, u) : null;
  if (cs) return `${s.name}: ${cs}`;
  const parts: string[] = [];
  if (d.run) parts.push(d.run(b, u, x, v || undefined, rng));
  if (d.effect) {
    const who = d.group ? d.group(b, u) : x ? [x] : [u];
    for (const r of who) {
      if (r.side !== u.side && r.effects?.some((e) => e.uid === 3207)) { parts.push(tt("{0} tem Freedom of Movement: o efeito não entra", r.name)); continue; }
      r.effects = (r.effects ?? []).filter((e) => e.uid !== uid || e.src !== u.id);
      (r.effects ??= []).push(makeEffect(u, uid, d, x, v || undefined, b));
    }
    if (uid === 1805 && x) { u.effects = (u.effects ?? []).filter((e) => e.uid !== uid); (u.effects ??= []).push({ ...makeEffect(u, uid, d, x, undefined, b), data: { pair: x.id } }); }
    if (!d.run) parts.push(d.group ? tt("efeito em {0}", who.map((r) => r.name).join(', ') || tt('ninguém')) : x && x.id !== u.id ? tt("efeito em {0}", x.name) : tt("efeito ativo"));
  }
  if (d.noAttack) { u.noAttack = true; parts.push(tt("não ataca nesta rodada")); }
  return `${kind === 'f' ? tt("Evil Sorcerer, ação grátis, ") : ''}${s.name}: ${parts.join(', ')}`;
}

/** Situação da criatura para a IA: inimigo no arco frontal ao alcance, ou inimigo que a tem na frente. */
function situation(b: Board, u: Unit): Situation {
  const foes = b.units.filter((x) => onTable(b, x) && x.side !== u.side);
  const reach = Math.max(1, ...u.attacks.map((a) => a.range));
  return {
    ahead: foes.some((x) => inFront(b, u, x) && within(b, u, x, reach)),
    threatened: foes.some((x) => inFront(b, x, u) && within(b, x, u, Math.max(1, ...x.attacks.map((a) => a.range), 3))),
  };
}

/** A melhor ação de melhoria para a IA, se valer mais que uma ação comum. */
export function aiUpgradeChoice(b: Board, u: Unit, threshold = 3, free = false): UpgradeOption | null {
  const sit = situation(b, u);
  let best: { o: UpgradeOption; score: number } | null = null;
  for (const o of upgradeOptions(b, u)) {
    if (!o.ok || !!o.free !== free) continue;
    let score = 0;
    if (o.key.startsWith('re|')) {
      const s = slotOf(u, o.uid)!;
      score = s.kind === 'attack' ? (sit.ahead ? 2.6 : 3.4) : DEFS[o.uid] ? 2.2 : 0;
    } else {
      const [, uidS, xid, v] = o.key.split('|');
      const d = DEFS[Number(uidS)];
      const x = xid ? b.units.find((y) => y.id === xid) : undefined;
      score = d?.ai?.(b, u, x, v || undefined, sit) ?? 0;
    }
    if (score > threshold && (!best || score > best.score)) best = { o, score };
  }
  return best?.o ?? null;
}

/* ---------- efeitos no combate ---------- */

export interface FxCtx {
  att: Unit; def: Unit; kind: 'Melee' | 'Ranged'; weapon: string; primary: boolean; spell: boolean;
  areaKind?: string | null; defInAttFront?: boolean;
  units?: Unit[]; rangeOf?: (a: Unit, b: Unit) => number;
}
export interface FxMods {
  atkDice: number; defDice: number; rerollAtkBlanks: number; eyeToHit: number; eyeToCrit: number; blankToHit: number; hitToCrit: number;
  addDodge: number; defEyeToDodge: number; maxAtkDice?: number; maxDefDice?: number; element?: string; penetrate?: boolean; noPenetrate: boolean; notes: string[];
}
type NumKey = 'atkDice' | 'defDice' | 'rerollAtkBlanks' | 'eyeToHit' | 'eyeToCrit' | 'blankToHit' | 'hitToCrit' | 'addDodge' | 'defEyeToDodge';

/** Soma os efeitos de melhorias ativos no ataque. */
export function effectMods(c: FxCtx, m: FxMods) {
  const A = c.att, D = c.def;
  if (!A.effects?.length && !D.effects?.length && !c.units?.some((x) => x.effects?.length)) return;
  const add = (k: NumKey, n: number, why: string) => { m[k] += n; m.notes.push(why); };
  const fa = (uid: number) => effectOf(A, uid), fd = (uid: number) => effectOf(D, uid);
  const pm = c.primary && c.kind === 'Melee';
  const notArea = c.areaKind !== 'Cone' && c.areaKind !== 'Burst';
  const soldiers = (u: Unit) => left(u);
  // atacante
  if (fa(508)) add('atkDice', 1, tt("Prayer: +1 dado de ataque."));
  if (fa(3108)) add('atkDice', 1, tt("Potion of Heroism: +1 dado de ataque."));
  if (fa(114) && c.defInAttFront) { add('atkDice', 1, tt("Devotrix of Tiamat: +1 dado no arco frontal.")); add('rerollAtkBlanks', 99, tt("Devotrix of Tiamat: rola de novo os brancos.")); }
  if (fa(129) && c.primary && /Bite|Tail/i.test(c.weapon)) { add('eyeToCrit', 1, tt("Bushwhack: 1 olho vira crítico.")); add('eyeToHit', 99, tt("Bushwhack: os outros olhos viram acertos.")); }
  if (fa(307) && c.kind === 'Melee' && D.element !== 'Poison') { add('atkDice', 1, tt("Poison Blade: +1 dado.")); add('hitToCrit', 1, tt("Poison Blade: 1 acerto vira crítico.")); }
  if (fa(804) && c.primary) add('hitToCrit', 99, tt("Malevolent Will: os acertos viram críticos."));
  if (fa(1408) && pm) { add('atkDice', 1, tt("Searing Smite: +1 dado, ataque de Fogo.")); m.element = 'Fire'; }
  if (fa(3406) && pm) { add('atkDice', 1, tt("Branding Smite: +1 dado, ataque Positivo; no máximo 2 dados de defesa.")); m.element = 'Positive'; m.maxDefDice = Math.min(m.maxDefDice ?? 99, 2); }
  if (fa(2703) && c.kind === 'Melee') add('atkDice', 1, tt("Meditative Trance: +1 dado no corpo a corpo."));
  if (fa(1703) && pm) add('atkDice', 2, tt("Bear Form: +2 dados no corpo a corpo."));
  if (fa(4506)) add('defDice', -1, tt("Ambush: o alvo rola 1 dado de defesa a menos."));
  if (fa(3203) && pm) add('atkDice', 1, tt("Werecrocodile: +1 dado no corpo a corpo."));
  if (fa(4403) && pm) add('atkDice', 3, tt("Reckless Attack: +3 dados no corpo a corpo."));
  if (fa(4507)) { add('rerollAtkBlanks', 99, tt("True Strike: rola de novo os brancos.")); add('eyeToHit', 99, tt("True Strike: os olhos viram acertos.")); }
  if (fa(1507) && c.primary && /Bow/i.test(c.weapon)) { m.penetrate = true; m.notes.push(tt("Brilliant Energy Arrows: o arco penetra a Armadura.")); }
  if (fa(306) && c.primary) add('atkDice', 1, tt("Battle Cry: +1 dado com a arma primária."));
  if ((fa(4208) || fa(4209)) && soldiers(A) >= 2) add('atkDice', 1, tt("Commander: +1 dado de ataque."));
  const bard = fa(5307); if (bard && !bard.data?.used) add('eyeToCrit', 1, tt("Half-Elf Bard: 1 olho vira crítico no primeiro ataque."));
  const tele = fa(5404); if (tele && !tele.data?.used) add('blankToHit', 1, tt("Telepathic Commander: 1 branco vira acerto no primeiro ataque."));
  if (fa(5006)) add('eyeToHit', 1, tt("Intimidation: 1 olho vira acerto."));
  if (D.effects?.some((e) => e.uid === 1505 && e.data?.by === A.id)) add('atkDice', 1, tt("Favored Enemy: +1 dado contra o inimigo favorito."));
  if (fa(4704)) add('atkDice', -1, tt("Sulfurous Smoke: −1 dado de ataque."));
  if (fa(2004)) { m.maxAtkDice = Math.min(m.maxAtkDice ?? 99, 3); m.notes.push(tt("Wicked Tongue: no máximo 3 dados de ataque.")); }
  // auras que dependem da posição
  if (c.rangeOf && c.units) {
    const near = (x: Unit, y: Unit, max: number) => { const r = c.rangeOf!(x, y); return r >= 1 && r <= max; };
    for (const x of c.units) {
      if (!x.alive || !x.effects?.length) continue;
      if (effectOf(x, 5603) && x.side === A.side && x.id !== A.id && A.alignment === 'Evil' && near(x, A, 3)) {
        if (D.alignment === 'Good') add('atkDice', 2, tt("Fiendish Tyrant: +2 dados contra criatura Boa."));
        else if (D.alignment === 'Neutral') add('atkDice', 1, tt("Fiendish Tyrant: +1 dado contra criatura Neutra."));
      }
      if (effectOf(x, 2408)) {
        if (x.id !== A.id && near(x, A, 4)) add('atkDice', -1, tt("Bag of Winds de {0}: −1 dado de ataque.", x.name));
        if (x.id !== D.id && near(x, D, 4)) add('defDice', -1, tt("Bag of Winds de {0}: −1 dado de defesa.", x.name));
      }
    }
  }
  // defensor
  if (fd(508)) add('defDice', 1, tt("Prayer: +1 dado de defesa."));
  if (fd(3108)) add('defDice', 1, tt("Potion of Heroism: +1 dado de defesa."));
  if (fd(409)) add('defDice', 2, tt("Invisibility: +2 dados de defesa."));
  if (fd(5608)) add('defDice', 1, tt("Cloak of Invisibility: +1 dado de defesa."));
  if (fd(118) && c.kind === 'Ranged') add('defDice', 2, tt("Shield: +2 dados de defesa contra ataque à distância."));
  if (fd(121) && notArea) add('defEyeToDodge', 1, tt("Blur: 1 olho da defesa vira esquiva."));
  if (fd(619) && notArea) { add('defDice', 1, tt("Displacement: +1 dado de defesa.")); add('defEyeToDodge', 2, tt("Displacement: até 2 olhos viram esquiva.")); }
  if (fd(3307) && c.primary) add('addDodge', 1, tt("Blade Ward: +1 esquiva contra arma primária."));
  if (fd(2508) && c.primary) add('atkDice', A.attack >= 5 ? -2 : -1, tt("Stoneskin: o atacante rola menos dados."));
  if (fd(2703) && c.kind === 'Melee') add('defDice', 1, tt("Meditative Trance: +1 dado de defesa no corpo a corpo."));
  if (fd(2207) && c.kind === 'Melee') add('defDice', 2, tt("Bigby's Hand: +2 dados de defesa no corpo a corpo."));
  if (fd(1208) && c.primary && c.kind === 'Ranged') add('defDice', 2, tt("Blade Barrier: +2 dados de defesa contra arma primária à distância."));
  if (fd(3407) && A.alignment === 'Evil') add('defDice', 1, tt("Protection from Evil: +1 dado de defesa contra criatura Má."));
  if (fd(3907)) add('defDice', 1, tt("Holy Aura: +1 dado de defesa."));
  if (fd(4403)) add('atkDice', 1, tt("Reckless Attack: quem a ataca rola +1 dado."));
  if (fd(4106) && soldiers(D) >= 2) add('defDice', soldiers(D) >= 4 ? 2 : 1, tt("Psionic Commander: dados de defesa a mais."));
  if ((fd(4208) || fd(4209)) && soldiers(D) >= 2) add('defDice', 1, tt("Commander: +1 dado de defesa."));
  if (fd(4820) && !notArea) add('defDice', 2, tt("Dust of Disappearance: +2 dados de defesa contra cone e estouro."));
  if (fd(2004)) { m.maxDefDice = Math.min(m.maxDefDice ?? 99, 3); m.notes.push(tt("Wicked Tongue: no máximo 3 dados de defesa.")); }
  if (fd(5604)) { m.maxDefDice = Math.min(m.maxDefDice ?? 99, 1); m.notes.push(tt("Foul Scheme: no máximo 1 dado de defesa.")); }
  if (fd(2405) && !D.air) { m.noPenetrate = true; m.notes.push(tt("Freeze: a Armadura não é penetrada.")); }
}

/** O ataque não pode nem ser declarado: efeito que impede atacar. */
export function attackBlock(b: Board, u: Unit): string | null {
  const e = u.effects?.find((x) => x.data?.noAttack);
  if (e) return tt("{0} impede o ataque nesta rodada.", e.name);
  if (!u.unique) for (const x of b.units) if (x.alive && x.id !== u.id && effectOf(x, 4107) && within(b, x, u, 4)) return tt("Ego Whip de {0} impede o ataque.", x.name);
  return null;
}

/** O defensor é imune a este ataque? */
export function immuneTo(att: Unit, def: Unit, o: { label: string; area: string | null; spell: boolean }): boolean {
  if (effectOf(def, 4706)) return true;
  if (effectOf(def, 4820) && o.area !== 'Cone' && o.area !== 'Burst') return true;
  if (effectOf(def, 4109) && o.spell) return true;
  if (effectOf(def, 118) && /Magic Missile/i.test(o.label)) return true;
  if (def.effects?.some((e) => e.uid === 1805 && e.data?.pair === att.id) || att.effects?.some((e) => e.uid === 1805 && e.data?.pair === def.id)) return true;
  return false;
}

/** Bear Form: o corpo a corpo da arma primária alcança uma faixa a mais. */
export const meleeBonusRange = (u: Unit) => (effectOf(u, 1703) ? 1 : 0);
/** Monocle of the Twitching Tail: sem ataque de Cauda. */
export const noTail = (u: Unit) => !!effectOf(u, 2109);
/** Invisibility e Cloak of Invisibility: ninguém gasta Alvo contra ela. */
export const invisible = (u: Unit) => !!effectOf(u, 409) || !!effectOf(u, 5608);

/** Counterspell: um inimigo a Alcance 1-3, com quem lança no arco frontal, descarta a carta e anula a magia. */
export function counterspell(b: Board, caster: Unit): string | null {
  for (const x of b.units) {
    if (!onTable(b, x) || x.side === caster.side) continue;
    const s = slotOf(x, 2307);
    if (!s || s.spent || s.disabled || (x.disabledUids ?? []).includes(2307)) continue;
    if (!within(b, x, caster, 3) || !inFront(b, x, caster)) continue;
    s.spent = true; x.noAttack = true;
    return tt("{0} usou Counterspell: a magia de {1} não teve efeito e o custo foi gasto. {0} não ataca mais nesta rodada.", x.name, caster.name);
  }
  return null;
}

/** Hellish Rebuke: depois de sofrer dano de um inimigo a Alcance 1-2 no arco frontal, ataque imediato de 3 dados que penetra Armadura. */
export function hellishRebuke(b: Board, att: Unit, t: Unit, dealt: number, rng: Rng): { normal: number; crit: number; note: string } | null {
  if (dealt <= 0 || att.side === t.side || !t.tokens.target) return null;
  const s = slotOf(t, 1308);
  if (!s || s.spent || s.disabled || (t.disabledUids ?? []).includes(1308) || !canCastSpell(t)) return null;
  const r = rangeOn(b, t, att);
  if (!r || r > 2 || !inFront(b, t, att)) return null;
  s.disabled = true; t.tokens.target = false;
  const f = aiAttackRoll(3, {}, rng).final;
  const dodges = aiDefenseRoll(effAgility(att), r as 1 | 2, {}, rng).roll.filter((x) => x === 'dodge').length;
  const res = resolveDamage(f.filter((x) => x === 'hit').length, f.filter((x) => x === 'crit').length, dodges, 0);
  return { ...res, note: tt("Hellish Rebuke: {0} revidou com 3 dados contra {1} ({2} de dano, {3} crítico(s)).", t.name, att.name, res.normal, res.crit) };
}

/** Antes dos dados: Blade Barrier e Fire Shield ferem quem declara corpo a corpo. Devolve o dano no atacante e as notas. */
export function onMeleeDeclared(att: Unit, def: Unit, kind: 'Melee' | 'Ranged', rng: Rng): { normal: number; crit: number; notes: string[] } {
  const r = { normal: 0, crit: 0, notes: [] as string[] };
  if (kind !== 'Melee') return r;
  if (effectOf(def, 1208)) {
    const f = Array.from({ length: 2 }, () => ['hit', 'hit', 'hit', 'crit', 'eye', 'eye', 'blank', 'blank'][Math.floor(rng() * 8)]);
    const h = f.filter((x) => x === 'hit').length, c = f.filter((x) => x === 'crit').length;
    r.normal += h; r.crit += c;
    r.notes.push(tt("Blade Barrier: {0} sofreu um ataque de 2 dados ({1} acerto(s), {2} crítico(s)), sem defesa.", att.name, h, c));
  }
  if (effectOf(def, 4408) && att.element !== 'Fire') { r.normal += 1; r.notes.push(tt("Fire Shield: {0} sofreu 1 de dano ao declarar o ataque corpo a corpo.", att.name)); }
  return r;
}

/** Depois de comparar os dados: Mirror Image, proteção de energia e False Life reduzem o dano. */
export function reduceDamage(b: Board, def: Unit, res: { normal: number; crit: number }, element: string | null | undefined, notes: string[]) {
  const mi = effectOf(def, 1608);
  if (mi && res.normal + res.crit > 0) {
    let k = 2;
    const c = Math.min(k, res.crit); res.crit -= c; k -= c;
    const n = Math.min(k, res.normal); res.normal -= n;
    endEffect(b, def, mi);
    const s = slotOf(def, 1608); if (s) s.spent = true;
    notes.push(tt("Mirror Image: {0} cancelou {1} resultado(s) e a carta foi descartada.", def.name, c + n));
  }
  const cancelOne = (why: string) => { if (res.crit) res.crit -= 1; else if (res.normal) res.normal -= 1; else return; notes.push(why); };
  const pe = effectOf(def, 406);
  if (pe && element && pe.data?.energy === element) cancelOne(tt("Protection from Energy: cancelou 1 ponto de dano de {0}.", element));
  if (effectOf(def, 4408) && element === 'Cold') cancelOne(tt("Fire Shield: cancelou 1 ponto de dano de Frio."));
  const fl = effectOf(def, 122);
  if (fl && res.normal + res.crit > 0) {
    let cap = Number(fl.data?.absorb ?? 2);
    const c = Math.min(cap, res.crit); res.crit -= c; cap -= c;
    const n = Math.min(cap, res.normal); res.normal -= n; cap -= n;
    notes.push(tt("False Life: {0} carta(s) de dano foram para baixo da melhoria.", c + n));
    fl.data = { ...fl.data, absorb: cap };
    if (cap <= 0) { endEffect(b, def, fl); const s = slotOf(def, 122); if (s) s.spent = true; }
  }
}

/** Death Ward: se o dano derrotaria a criatura, ela fica com 1 de Vida e a carta é descartada. */
export function deathWard(b: Board, def: Unit, notes: string[]) {
  const dw = effectOf(def, 3508);
  if (!dw || left(def) > 0) return;
  let over = 1 - left(def);
  const a = Math.min(over, def.dmg); def.dmg -= a; over -= a;
  while (over > 0 && removeUp(def)) over -= 1;
  endEffect(b, def, dw);
  const s = slotOf(def, 3508); if (s) s.spent = true;
  notes.push(tt("Death Ward: {0} ficou com 1 de Vida, ignorou o resto do ataque e descartou a carta.", def.name));
}

/** Depois do ataque: efeitos que acabam ao atacar e reações ao dano. */
export function afterAttackFx(b: Board, att: Unit, hits: { def: Unit; dealt: number }[], notes: string[]) {
  for (const { def, dealt } of hits) {
    if (dealt > 0 && effectOf(def, 3907) && att.alignment === 'Evil' && !att.tokens.exhausted) { att.tokens.exhausted = true; notes.push(tt("Holy Aura: {0} é Má e recebeu Exaustão.", att.name)); }
  }
  const ts = effectOf(att, 4507); if (ts) endEffect(b, att, ts);
  const fz = effectOf(att, 2405); if (fz) endEffect(b, att, fz);
  const inv = effectOf(att, 409); if (inv) inv.data = { ...inv.data, attacked: true };
  for (const uid of [5307, 5404]) { const e = effectOf(att, uid); if (e) e.data = { ...e.data, used: true }; }
}

/** Efeitos que valem só enquanto a criatura está no solo (Freeze) acabam quando ela voa. */
export function onAltitude(b: Board, u: Unit) {
  const fz = effectOf(u, 2405);
  if (fz && u.air) endEffect(b, u, fz);
}

/** Lista curta dos efeitos ao lado da criatura, para a tela. */
export const effectTags = (u: Unit) => (u.effects ?? []).map((e) => ({ name: e.name, bad: !!e.bad, left: e.perm ? null : e.left }));
