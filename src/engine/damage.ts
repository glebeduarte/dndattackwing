// Cartas de dano na partida: cada crítico compra uma carta do baralho de 33 e aplica o efeito.
// Uma carta virada para cima conta como crítico; quando vira para baixo, passa a contar como dano normal.

import { damageById, shuffledDeck } from '../data/damage';
import type { Maneuver, Rng, Unit } from './opponent';
import { tt } from '../i18n/t';

export interface DmgCard { key: number; id: string; tokens: number }
export interface DeckHolder { deck?: string[]; cardSeq?: number }
export interface DrawLog { unitId: string; unit: string; card: string; note: string }

const ATK_FACE = (rng: Rng) => ['hit', 'hit', 'hit', 'crit', 'eye', 'eye', 'blank', 'blank'][Math.floor(rng() * 8)];

export const hasCard = (u: Unit, id: string) => (u.cards ?? []).some((c) => c.id === id);

function draw(h: DeckHolder, rng: Rng): string {
  if (!h.deck?.length) h.deck = shuffledDeck(rng);
  return h.deck.shift()!;
}

/** A carta vira para baixo: deixa de ter efeito e passa a contar como dano normal. */
export function flipDown(u: Unit, key: number) {
  const i = (u.cards ?? []).findIndex((c) => c.key === key);
  if (i < 0) return;
  u.cards!.splice(i, 1);
  u.crit = Math.max(0, u.crit - 1);
  u.dmg += 1;
}

/** Um dano crítico: compra a carta e resolve o que for imediato. Devolve o que aconteceu. */
export function applyCrit(u: Unit, h: DeckHolder, rng: Rng, out: DrawLog[] = []): DrawLog[] {
  const id = draw(h, rng);
  const card = damageById(id);
  h.cardSeq = (h.cardSeq ?? 0) + 1;
  const key = h.cardSeq;
  u.cards = u.cards ?? [];
  u.cards.push({ key, id, tokens: card.tokens ?? 0 });
  u.crit += 1;
  let note = card.effect ? `Efeito: ${card.effect}` : '';
  switch (id) {
    case 'double-damage':
      u.dmg += 1; flipDown(u, key); note = tt("Sofreu 1 dano normal a mais."); break;
    case 'crushed': {
      const f = ATK_FACE(rng);
      flipDown(u, key);
      if (f === 'hit') { u.dmg += 1; note = tt("Rolou um acerto: sofreu 1 dano normal."); }
      else if (f === 'crit') { note = tt("Rolou um crítico: sofreu mais 1 dano crítico."); out.push({ unitId: u.id, unit: u.name, card: id, note }); return applyCrit(u, h, rng, out); }
      else note = tt("Rolou sem efeito.");
      break;
    }
    case 'shattered': {
      const had = effArmor(u);
      u.armorLost = Math.min((u.armorLost ?? 0) + 1, u.armor); flipDown(u, key);
      note = had ? tt("Uma ficha de Armadura virou para baixo (Armadura {0} → {1}).", had, effArmor(u)) : tt("Ela não tem mais Armadura para perder."); break;
    }
    case 'disarmed': {
      const s = (u.specials ?? []).find((x) => !x.spent && x.slot === 'Equipment');
      if (s) { s.spent = true; note = tt("Descartou {0}.", s.name); } else note = tt("Descarte 1 Artefato ou melhoria de Equipamento, se houver.");
      flipDown(u, key); break;
    }
    case 'fatigued':
      u.tokens.exhausted = true; flipDown(u, key); note = tt("Recebeu 1 ficha de Exaustão."); break;
    default:
      if (card.tokens) note = tt("{0} ampulheta(s). Enquanto durar: {1}", card.tokens, card.effect);
  }
  out.push({ unitId: u.id, unit: u.name, card: id, note });
  return out;
}

/* ---------- efeitos contínuos ---------- */

const fx = (u: Unit, uid: number) => !!u.effects?.some((e) => e.uid === uid);
/** Valor da Arma Primária, com cartas de dano e Confusion (no máximo 3). */
export const effAttack = (u: Unit) => {
  const n = Math.max(0, u.attack - (hasCard(u, 'debilitated') ? 1 : 0) - (hasCard(u, 'panicked') ? 1 : 0));
  return fx(u, 2906) ? Math.min(n, 3) : n;
};
export const effAgility = (u: Unit) => Math.max(0, u.agility - (hasCard(u, 'hamstrung') ? 1 : 0) - (hasCard(u, 'panicked') ? 1 : 0));
/** Armadura, com fichas perdidas e efeitos: Mage Armor (base 1), Werecrocodile (base 2) e Barkskin (+1). */
export const effArmor = (u: Unit) => {
  let base = u.armor;
  if (fx(u, 706)) base = Math.max(base, 1);
  if (fx(u, 3203)) base = Math.max(base, 2);
  if (fx(u, 1708)) base += 1;
  return Math.max(0, base - (u.armorLost ?? 0));
};
/** Atordoado: nenhuma ação. */
export const canAct = (u: Unit) => !hasCard(u, 'dazed');
/** Subjugado: nenhuma ação da barra de ações (as ações das cartas continuam valendo). */
export const canBarAct = (u: Unit) => canAct(u) && !hasCard(u, 'subdued');
export const canAttack = (u: Unit) => !hasCard(u, 'stunned') && !u.noAttack;
export const canCastSpell = (u: Unit) => !hasCard(u, 'confused') && !u.effects?.some((e) => e.uid === 908);

export function whyNoAttack(u: Unit) {
  if (hasCard(u, 'stunned')) return tt("Paralisado: ela não pode atacar enquanto a carta tiver ampulhetas.");
  if (u.noAttack) return tt("Ela usou nesta rodada uma ação que impede o ataque (Em pânico, Sarpiel, Pacatus ou Valen).");
  return '';
}

/** Restrições no disco: Cambaleante limita a velocidade a 1; Aleijado deixa as curvas vermelhas. */
export function adjustManeuvers(u: Unit, list: Maneuver[]): Maneuver[] {
  let out = list;
  if (hasCard(u, 'staggered')) out = out.filter((m) => m.speed <= 1);
  if (hasCard(u, 'crippled')) out = out.map((m) => (m.col === 0 || m.col === 4) && m.speed > 0 ? { ...m, color: 'r' } : m);
  return out;
}

/** Lembretes do que as cartas viradas para cima impedem, para mostrar em cada fase. */
export function restrictions(u: Unit): string[] {
  const r: string[] = [];
  if (hasCard(u, 'staggered')) r.push(tt("não escolhe manobra acima de 1"));
  if (hasCard(u, 'crippled')) r.push(tt("curvas contam como vermelhas"));
  if (hasCard(u, 'dazed')) r.push(tt("sem ações"));
  else if (hasCard(u, 'subdued')) r.push(tt("sem ações da barra"));
  if (hasCard(u, 'confused')) r.push(tt("sem ações de magia"));
  if (hasCard(u, 'stunned')) r.push(tt("não ataca"));
  if (hasCard(u, 'debilitated')) r.push(tt("arma −1"));
  if (hasCard(u, 'hamstrung')) r.push(tt("Agilidade −1"));
  if (hasCard(u, 'panicked')) r.push(tt("−1 dado de ataque e de defesa"));
  if (hasCard(u, 'deep-wound')) r.push(tt("rola 1 dado no início do combate"));
  return r;
}

/* ---------- ações das cartas ---------- */

export interface CardAction { key: number; id: string; label: string; roll: boolean }

export function cardActions(u: Unit): CardAction[] {
  if (!canAct(u)) return [];
  return (u.cards ?? []).flatMap((c) => {
    const d = damageById(c.id);
    if (!d.action) return [];
    const roll = /Role 1 dado/.test(d.action);
    return [{ key: c.key, id: c.id, label: `${d.pt}: ${roll ? tt("rolar para virar") : tt("virar para baixo")}`, roll }];
  });
}

/** Faz a ação da carta. Devolve o texto do resultado. */
export function doCardAction(u: Unit, key: number, rng: Rng): string {
  const c = (u.cards ?? []).find((x) => x.key === key);
  if (!c) return '';
  const d = damageById(c.id);
  if (/Role 1 dado/.test(d.action ?? '')) {
    const f = ATK_FACE(rng);
    if (f === 'hit' || f === 'crit') { flipDown(u, key); return tt("{0}: rolou {1} e a carta virou para baixo.", d.pt, f === 'crit' ? tt("um crítico") : tt("um acerto")); }
    return tt("{0}: rolou sem acerto, a carta continua.", d.pt);
  }
  flipDown(u, key);
  if (c.id === 'panicked') { u.noAttack = true; return tt("{0}: a carta virou para baixo e ela não ataca nesta rodada.", d.pt); }
  return tt("{0}: a carta virou para baixo.", d.pt);
}

/** Qual ação de carta a IA faz no lugar da ação normal, se alguma valer a pena. */
export function aiCardAction(u: Unit, enemyAhead: boolean): CardAction | null {
  const acts = cardActions(u);
  const pick = (id: string) => acts.find((a) => a.id === id) ?? null;
  return pick('subdued') ?? pick('debilitated') ?? pick('deep-wound') ?? pick('hamstrung') ?? (!enemyAhead ? pick('panicked') : null);
}

/** Início do combate: Ferida profunda rola 1 dado. */
export function deepWoundCheck(u: Unit, rng: Rng): string | null {
  if (!u.alive || !hasCard(u, 'deep-wound')) return null;
  const f = ATK_FACE(rng);
  if (f === 'hit') { u.dmg += 1; return tt("{0} (Ferida profunda): rolou um acerto e sofreu 1 dano.", u.name); }
  return tt("{0} (Ferida profunda): rolou sem acerto.", u.name);
}

/** Fase final: sai 1 ampulheta de cada carta; sem ampulhetas, a carta vira para baixo. */
export function endPhaseCards(u: Unit): string[] {
  const notes: string[] = [];
  u.noAttack = false;
  for (const c of [...(u.cards ?? [])]) {
    if (c.tokens <= 0) continue;
    c.tokens -= 1;
    if (c.tokens === 0) { flipDown(u, c.key); notes.push(tt("{0}: {1} perdeu a última ampulheta e virou para baixo.", u.name, damageById(c.id).pt)); }
  }
  return notes;
}
