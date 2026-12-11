// Efeitos das magias de ataque: o que acontece depois do dano (Ray of Enfeeblement, Sleep, Witch Bolt...),
// as magias que só dão efeito (Command, Bestow Curse, Shatter...) e as que deixam a ficha de estouro na mesa
// (Ice Storm, Cloudkill, Entangle, Web, Slow, Control Weather, Sleet Storm, Hunger of Hadar).
// Os efeitos ficam em Unit.effects (como os das ações das melhorias) e as áreas em Game.zones.

import type { Effect, Rng, Special, Unit } from './opponent';
import { aiAttackRoll } from './opponent';
import { band, baseDistance, sizeOf, type Pose } from './table';
import { tt } from '../i18n/t';

/** Ficha de estouro com efeito contínuo na mesa. */
export interface Zone {
  id: string;
  uid: number;
  name: string;
  /** Criatura que lançou a magia. */
  src: string;
  x: number;
  y: number;
  /** Alcance a partir da ficha que a magia pega. */
  reach: number;
  left: number;
}

interface Board { units: Unit[]; poses: Record<string, Pose>; round: number; zones?: Zone[] | null }
type DamageFn = (x: Unit, normal: number, crit: number) => void;

const TOKEN = 41; // a ficha de estouro mede como uma base pequena
const left = (u: Unit) => Math.max(0, u.health - u.dmg - u.crit);
export const fxOf = (u: Unit, ...uids: number[]) => u.effects?.find((e) => uids.includes(e.uid));
const onTable = (b: Board, u: Unit) => u.alive && !u.escaped && left(u) > 0 && !!b.poses[u.id];

/* ---------- quais cartas ---------- */

/** O dano vira efeito: se causar 1 ou mais, o alvo não sofre o dano e recebe o efeito. */
const REPLACE: Record<number, string> = {
  120: 'enfeeble', 908: 'feeblemind', 3957: 'charm', 2603: 'charm', 5007: 'sleep', 1804: 'sleep', 3954: 'sleep', 5304: 'sleep',
};
/** Dano e efeito: se causar 1 ou mais, põe 2 DT na carta e o alvo recebe o efeito também. */
const ALSO: Record<number, string> = { 1607: 'fear', 2807: 'noaction', 3308: 'witchbolt', 3707: 'sickness' };
/** Magias que fazem efeito sem rolar dano. */
const DIRECT = new Set([125, 309, 1808, 2907, 707]);
/** Magias que deixam a ficha de estouro na mesa: alcance a partir da ficha. */
export const ZONES: Record<number, number> = { 2708: 1, 407: 1, 2208: 1, 5605: 1, 1707: 2, 5507: 2, 1706: 3, 5308: 2, 4608: 1 };
/** Ao acabar, a carta é descartada. */
export const SPELL_END_DISCARD = new Set([2503, 125, 908, 1808, 1607, 3957, 2603, 5007, 1804, 3954, 5304, 1706, 5308]);

const SLEEP = [5007, 1804, 3954, 5304];
const CHARM = [3957, 2603];
const COMMAND = [125, ...CHARM];

/** A magia causa efeito depois do dano ou no lugar dele? Para a tela. */
export const spellNote = (uid: number) =>
  REPLACE[uid] ? tt("se acertar, o alvo não sofre o dano e recebe o efeito da carta")
    : ALSO[uid] ? tt("se causar dano, o alvo também recebe o efeito da carta")
      : ZONES[uid] !== undefined ? tt("deixa a ficha de estouro na mesa")
        : DIRECT.has(uid) ? tt("efeito aplicado pelo app") : '';
export const isZoneSpell = (s?: Special) => !!s && ZONES[s.uid] !== undefined;

/* ---------- imunidades ---------- */

function immune(att: Unit, t: Unit, kind: string): string | null {
  const ups = t.upgradeUids ?? [];
  if (att.side !== t.side && fxOf(t, 3207)) return tt("{0} tem Freedom of Movement: nenhum inimigo põe ficha de efeito nela.", t.name);
  if ((kind === 'sleep') && (ups.includes(1807) || ups.includes(3956))) return tt("{0} tem Draconic Nature: não dorme.", t.name);
  if ((kind === 'charm' || kind === 'fear') && ups.includes(1203)) return tt("{0} tem Angelic Resistance: imune a Encanto e Medo.", t.name);
  if ((kind === 'charm' || kind === 'fear') && fxOf(t, 3407) && att.alignment === 'Evil') return tt("Protection from Evil protege {0}.", t.name);
  if (kind === 'witchbolt' && t.element === 'Lightning') return tt("{0} é de Raio: Witch Bolt não faz efeito.", t.name);
  return null;
}

function give(att: Unit, t: Unit, s: Special, left: number, data?: Effect['data']) {
  t.effects = (t.effects ?? []).filter((e) => !(e.uid === s.uid && e.src === att.id));
  (t.effects ??= []).push({ uid: s.uid, name: s.name, src: att.id, left, spell: true, bad: true, data });
}

function fallAsleep(t: Unit) {
  t.tokens.exhausted = false;
  if (t.air) { t.air = false; t.swoop = false; if (t.sc?.swoop) t.sc = { ...t.sc, swoop: false }; }
}

/** Aplica o efeito de uma magia de ataque num alvo. Devolve a frase, ou null se o alvo é imune. */
function applyKind(att: Unit, t: Unit, s: Special, kind: string, dur: number): string {
  const why = immune(att, t, kind);
  if (why) return why;
  switch (kind) {
    case 'enfeeble': give(att, t, s, dur); return tt("{0} fica enfraquecida: −3 dados nos ataques corpo a corpo (mínimo 1).", t.name);
    case 'feeblemind': give(att, t, s, dur); return tt("{0} não pode usar magias enquanto durar o efeito.", t.name);
    case 'charm': give(att, t, s, dur, { noAttack: true, noAction: true }); return tt("{0} está encantada: quem a encantou escolhe a manobra dela; no simulador ela não faz ação nem ataca. Se quem a encantou causar dano a ela, o encanto acaba.", t.name);
    case 'sleep': give(att, t, s, dur, { noAttack: true }); fallAsleep(t); return tt("{0} dorme: não move, não faz ação, não ataca e não rola defesa até sofrer dano.", t.name);
    case 'fear': give(att, t, s, 2, { noAttack: true }); return tt("{0} recebe uma ficha de Medo: não ataca enquanto durar o efeito.", t.name);
    case 'noaction': give(att, t, s, 2, { noAction: true }); return tt("{0} não pode fazer ações enquanto durar o efeito.", t.name);
    case 'witchbolt': give(att, t, s, 2); return tt("{0} sofre 1 de dano no começo de cada Fase Final enquanto durar o efeito.", t.name);
    case 'sickness': give(att, t, s, 2); return tt("{0} rola 1 dado a menos no ataque e na defesa enquanto durar o efeito.", t.name);
  }
  return '';
}

/* ---------- no combate ---------- */

/** Efeitos depois de comparar os dados. Pode zerar o dano (REPLACE). Devolve as notas. */
export function afterSpellHit(att: Unit, t: Unit, s: Special | undefined, res: { normal: number; crit: number }): string[] {
  if (!s) return [];
  const dealt = res.normal + res.crit;
  if (REPLACE[s.uid] && dealt > 0) {
    res.normal = 0; res.crit = 0;
    return [tt("{0} acertou: no lugar do dano, vale o efeito da carta.", s.name), applyKind(att, t, s, REPLACE[s.uid], s.dts || 2)];
  }
  if (ALSO[s.uid] && dealt > 0) {
    const live = att.specials?.find((q) => q.uid === s.uid);
    if (live) live.ready = Math.max(live.ready, 2);
    return [applyKind(att, t, s, ALSO[s.uid], 2)];
  }
  return [];
}

/** Dano sofrido: o sono acaba no primeiro dano; o encanto acaba se quem encantou causar dano. */
export function onDamaged(b: Board, att: Unit, t: Unit, dealt: number): string[] {
  if (dealt <= 0 || !t.effects?.length) return [];
  const out: string[] = [];
  const drop = (e: Effect) => {
    t.effects = (t.effects ?? []).filter((q) => q !== e);
    const s = b.units.find((x) => x.id === e.src)?.specials?.find((q) => q.uid === e.uid);
    if (s && SPELL_END_DISCARD.has(e.uid)) s.spent = true;
  };
  const sl = fxOf(t, ...SLEEP);
  if (sl) { drop(sl); out.push(tt("{0} acordou com o dano.", t.name)); }
  const ch = t.effects?.find((e) => CHARM.includes(e.uid) && e.src === att.id);
  if (ch) { drop(ch); out.push(tt("O encanto de {0} acabou: quem encantou causou dano.", t.name)); }
  return out;
}

/** Magias de efeito sem rolagem de dano (Command, Bestow Curse, Suggestion, Shatter, Dispel Magic). */
export function directSpell(att: Unit, t: Unit, s: Special): string | null {
  if (!DIRECT.has(s.uid)) return null;
  if (s.uid !== 2907 && s.uid !== 707) { const why = immune(att, t, 'direct'); if (why) return why; }
  switch (s.uid) {
    case 125: give(att, t, s, s.dts || 2); return tt("{0} recebe Command: quem lançou escolhe a manobra dela no Planejamento.", t.name);
    case 309: give(att, t, s, s.dts || 3); return tt("{0} está amaldiçoada: −1 dado de ataque e −1 de defesa enquanto durar o efeito.", t.name);
    case 1808: give(att, t, s, s.dts || 2, { noAttack: true, noAction: true }); return tt("{0} recebe Suggestion: quem lançou escolhe as ações e ataques dela; no simulador ela não faz ação nem ataca enquanto durar o efeito.", t.name);
    case 2907: {
      if ((t.armorLost ?? 0) >= t.armor) return tt("{0} não tem ficha de Armadura para quebrar.", t.name);
      t.armorLost = (t.armorLost ?? 0) + 1; return tt("{0} teve 1 ficha de Armadura quebrada.", t.name);
    }
    case 707: {
      const e = t.effects?.find((q) => q.spell && !q.bad);
      if (!e) return tt("{0} não tem efeito de magia para tirar.", t.name);
      t.effects = t.effects!.filter((q) => q !== e); return tt("tirou {0} de {1}.", e.name, t.name);
    }
  }
  return null;
}

/** A criatura é alvo válido de uma magia de efeito direto? (Dispel Magic precisa de magia boa no alvo.) */
export const directTargetOk = (s: Special, t: Unit) => (s.uid !== 707 || !!t.effects?.some((q) => q.spell && !q.bad)) && (s.uid !== 2907 || (t.armorLost ?? 0) < t.armor);

/* ---------- fichas de estouro ---------- */

const zonePose = (z: Zone): Pose => ({ x: z.x, y: z.y, a: 0 });
/** A criatura está a Alcance 1 a `max` da ficha (ou encostando nela)? */
export function inZone(b: Board, z: Zone, u: Unit, max = z.reach) {
  const p = b.poses[u.id];
  if (!p) return false;
  const r = band(baseDistance(zonePose(z), TOKEN, p, sizeOf(u)));
  return !!r && r <= max;
}
const zonesAt = (b: Board, u: Unit, ...uids: number[]) => (b.zones ?? []).filter((z) => uids.includes(z.uid) && inZone(b, z, u));

/** Põe a ficha de estouro sobre o alvo escolhido e aplica o que acontece na hora. */
export function placeZone(b: Board & { zones?: Zone[] | null }, att: Unit, s: Special, center: Unit): string[] {
  const p = b.poses[center.id];
  if (!p) return [];
  const z: Zone = { id: `z${s.uid}-${att.id}-${b.round}`, uid: s.uid, name: s.name, src: att.id, x: p.x, y: p.y, reach: ZONES[s.uid], left: s.dts || 2 };
  const out = [tt("{0}: ficha de estouro posta sobre {1} (Alcance {2} a partir dela).", s.name, center.name, z.reach)];
  const caught = b.units.filter((u) => onTable(b, u) && !u.obj && inZone(b, z, u));
  if (s.uid === 4608) {
    // Slow: quem está a Alcance 1 recebe o efeito agora; a ficha sai
    for (const u of caught) if (!immune(att, u, 'slow')) give(att, u, s, s.dts || 3);
    out.push(caught.length ? tt("Slow pegou {0}: −1 dado de defesa e manobras até velocidade 2.", caught.map((u) => u.name).join(', ')) : tt("Slow não pegou ninguém."));
    return out;
  }
  if (s.uid === 1706) {
    const landed = caught.filter((u) => u.air);
    for (const u of landed) { u.air = false; u.swoop = false; if (u.sc?.swoop) u.sc = { ...u.sc, swoop: false }; }
    if (landed.length) out.push(tt("Control Weather derrubou para o solo: {0}.", landed.map((u) => u.name).join(', ')));
  }
  if (s.uid === 5507) {
    const sw = caught.filter((u) => u.air && !u.swoop);
    for (const u of sw) u.swoop = true;
    if (sw.length) out.push(tt("Web: {0} passa(m) a voar em rasante.", sw.map((u) => u.name).join(', ')));
  }
  b.zones = [...(b.zones ?? []), z];
  return out;
}

const ZONE_TEXT: Record<number, string> = {
  2708: tt("a Alcance 1: −1 dado de defesa"),
  407: tt("na Fase Final, ataque de 2 dados, sem defesa, que penetra Armadura, contra quem estiver a Alcance 1 (solo e ar)"),
  2208: tt("na Fase Final, ataque de 3 dados, sem defesa, que penetra Armadura, contra quem estiver no solo a Alcance 1"),
  5605: tt("a Alcance 1: −1 dado de ataque e sem gastar Alvo; na Fase Final, 1 de dano de Ácido"),
  1707: tt("no solo a Alcance 1-2: manobras até velocidade 1, −1 dado de ataque e de defesa"),
  5507: tt("a Alcance 1-2: sem ações, sem mudar de altitude, manobras até velocidade 1"),
  1706: tt("a Alcance 1-3: ninguém muda de altitude"),
  5308: tt("a Alcance 1-2, quem tem Agilidade 0 não move, não muda de altitude, não faz ação e não ataca"),
  4608: tt("quem estiver a Alcance 1 da ficha recebe Slow: −1 dado de defesa e manobras até velocidade 2"),
};
export const zoneText = (uid: number) => ZONE_TEXT[uid] ?? '';

/* ---------- restrições da rodada ---------- */

const isSpiderKind = (u: Unit) => (u.identifiers ?? []).some((i) => /Spider|Drider/i.test(i));

/** Velocidade máxima da manobra nesta rodada (Slow, Entangle, Web). */
export function maxSpeedFor(b: Board, u: Unit): number | undefined {
  let m: number | undefined;
  const cap = (n: number) => { m = m === undefined ? n : Math.min(m, n); };
  if (fxOf(u, 4608)) cap(2);
  if (!u.air && zonesAt(b, u, 1707).some((z) => z.src !== u.id)) cap(1);
  if (!isSpiderKind(u) && zonesAt(b, u, 5507).length) cap(1);
  return m;
}

/** Está parada por magia: dormindo, ou presa no Sleet Storm com Agilidade 0. */
export function spellFrozen(b: Board, u: Unit): boolean {
  if (fxOf(u, ...SLEEP)) return true;
  return u.agility === 0 && zonesAt(b, u, 5308).length > 0;
}

/** Motivo de não poder fazer ação nesta rodada por magia. */
export function spellNoAction(b: Board, u: Unit): string | null {
  const e = u.effects?.find((x) => x.data?.noAction);
  if (e) return tt("{0} impede ações.", e.name);
  if (!isSpiderKind(u) && zonesAt(b, u, 5507).length) return tt("Web impede ações.");
  return null;
}

/** Magia impede a mudança de altitude. */
export const spellNoAltitude = (b: Board, u: Unit) =>
  (!isSpiderKind(u) && zonesAt(b, u, 5507).length > 0) || zonesAt(b, u, 1706).length > 0 || (u.agility === 0 && zonesAt(b, u, 5308).length > 0);

/** Quem controla a manobra dela (Command, Charm): o lado de quem lançou. */
export function commandedBy(b: Board, u: Unit): 'me' | 'ai' | null {
  const e = fxOf(u, ...COMMAND);
  if (!e) return null;
  const src = b.units.find((x) => x.id === e.src);
  return src && src.side !== u.side ? src.side : null;
}

/** Modificadores de magia no ataque: efeitos no atacante e no defensor, áreas na mesa e bônus impressos nas cartas. */
export function spellCombat(b: Board, att: Unit, def: Unit, o: { kind: 'Melee' | 'Ranged'; special?: Special }) {
  const r = { atk: 0, def: 0, eyeToHit: 0, hitToCrit: 0, minAtk: 0, noDef: false, noTarget: false, notes: [] as string[] };
  if (fxOf(att, 120) && o.kind === 'Melee') { r.atk -= 3; r.minAtk = 1; r.notes.push(tt("Ray of Enfeeblement: −3 dados no corpo a corpo (mínimo 1).")); }
  if (fxOf(att, 309)) { r.atk -= 1; r.notes.push(tt("Bestow Curse: −1 dado de ataque.")); }
  if (fxOf(att, 3707)) { r.atk -= 1; r.notes.push(tt("Ray of Sickness: −1 dado de ataque.")); }
  if (fxOf(def, 309)) { r.def -= 1; r.notes.push(tt("Bestow Curse: −1 dado de defesa.")); }
  if (fxOf(def, 3707)) { r.def -= 1; r.notes.push(tt("Ray of Sickness: −1 dado de defesa.")); }
  if (fxOf(def, 4608)) { r.def -= 1; r.notes.push(tt("Slow: −1 dado de defesa.")); }
  if (fxOf(def, ...SLEEP)) { r.noDef = true; r.notes.push(tt("{0} dorme: não rola defesa.", def.name)); }
  if (!att.air && zonesAt(b, att, 1707).some((z) => z.src !== att.id)) { r.atk -= 1; r.notes.push(tt("Entangle: −1 dado de ataque.")); }
  if (!def.air && zonesAt(b, def, 1707).some((z) => z.src !== def.id)) { r.def -= 1; r.notes.push(tt("Entangle: −1 dado de defesa.")); }
  if (zonesAt(b, def, 2708).length) { r.def -= 1; r.notes.push(tt("Faerie Fire: −1 dado de defesa.")); }
  if (zonesAt(b, att, 5605).length) { r.atk -= 1; r.noTarget = true; r.notes.push(tt("Hunger of Hadar: −1 dado de ataque e sem gastar Alvo.")); }
  const s = o.special;
  if (s?.uid === 4207) { r.hitToCrit += 1; r.notes.push(tt("Magic Stone: 1 acerto vira crítico.")); }
  if (s?.uid === 708) { r.eyeToHit += 1; r.notes.push(tt("Disintegrate: 1 olho vira acerto.")); }
  if (s?.uid === 4607 && (def.identifiers ?? []).includes('Undead')) { r.atk += 3; r.notes.push(tt("Sunburst: +3 dados contra Morto-vivo.")); }
  if (s?.uid === 1705 && (b.zones ?? []).some((z) => z.uid === 1706 && inZone(b, z, def))) { r.atk += 1; r.notes.push(tt("Call Lightning dentro do Control Weather: +1 dado.")); }
  return r;
}

/* ---------- Fase Final ---------- */

/** Witch Bolt, Ice Storm, Cloudkill e Hunger of Hadar causam dano; depois sai 1 ficha de duração de cada estouro. */
export function spellEndPhase(b: Board, dmg: DamageFn, rng: Rng): string[] {
  const out: string[] = [];
  for (const u of b.units) {
    const wb = u.alive && fxOf(u, 3308);
    if (wb && u.element !== 'Lightning') { dmg(u, 1, 0); out.push(tt("Witch Bolt: {0} sofre 1 de dano.", u.name)); }
  }
  for (const z of b.zones ?? []) {
    if (z.uid === 407 || z.uid === 2208) {
      const n = z.uid === 407 ? 2 : 3;
      for (const u of b.units.filter((x) => onTable(b, x) && !x.obj && inZone(b, z, x) && (z.uid === 407 || !x.air))) {
        const f = aiAttackRoll(n, {}, rng).final;
        const h = f.filter((x) => x === 'hit').length, c = f.filter((x) => x === 'crit').length;
        dmg(u, h, c);
        out.push(tt("{0}: {1} sofre {2} de dano e {3} crítico(s).", z.name, u.name, h, c));
      }
    }
    if (z.uid === 5605) for (const u of b.units.filter((x) => onTable(b, x) && !x.obj && inZone(b, z, x))) {
      dmg(u, u.element === 'Acid' ? 0 : 1, 0);
      out.push(u.element === 'Acid' ? tt("Hunger of Hadar: {0} é de Ácido e resiste.", u.name) : tt("Hunger of Hadar: {0} sofre 1 de dano de Ácido.", u.name));
    }
  }
  const keep: Zone[] = [];
  for (const z of b.zones ?? []) {
    z.left -= 1;
    if (z.left > 0) { keep.push(z); continue; }
    out.push(tt("A ficha de {0} saiu da mesa.", z.name));
    if (SPELL_END_DISCARD.has(z.uid)) { const s = b.units.find((x) => x.id === z.src)?.specials?.find((q) => q.uid === z.uid); if (s) s.spent = true; }
  }
  b.zones = keep;
  return out;
}
