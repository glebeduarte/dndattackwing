import { describe, expect, it } from 'vitest';
import creatures from '../data/creatures.json';
import upgrades from '../data/upgrades.json';
import { buildCatalog, Legion } from './engine';
import type { CreatureData, UpgradeData } from './types';
import { aiCharge, attackOptions, canChargeAction, chargeSpeeds, doCharge, endRound, newGame, playerAction, resolveAttack, type Game } from './match';
import { applyAction, chooseAction, type Unit } from './opponent';

const catalog = buildCatalog(creatures as unknown as CreatureData[], upgrades as unknown as UpgradeData[]);
const legion = (...uids: number[]) => { const l = new Legion(); for (const u of uids) l.addCreature(catalog.creatureByUid.get(u)!); return l; };
/** Balagos (101, Mordida a Alcance 2) no solo, virado para Jarl Hörn (301). gap = distância entre as bases, em mm. */
function duel(gap: number): { g: Game; me: Unit; foe: Unit } {
  const g = newGame(legion(101), legion(301), () => 0.3);
  const me = g.units.find((u) => u.side === 'me')!, foe = g.units.find((u) => u.side === 'ai')!;
  g.phase = 'combate';
  me.air = false;
  g.poses[me.id] = { x: 450, y: 600, a: 0 };
  g.poses[foe.id] = { x: 450, y: 600 - 76 - gap, a: 180 };
  foe.agility = 0; foe.health = 30;
  return { g, me, foe };
}

describe('Investida', () => {
  it('a ação põe a ficha de Investida', () => {
    const { me } = duel(170);
    applyAction(me, 'Charge');
    expect(me.tokens.charge).toBe(true);
  });

  it('sem a ficha, não há Investida no Combate', () => {
    const { g, me } = duel(170);
    expect(chargeSpeeds(g, me)).toEqual([]);
  });

  it('avança Reta 1, põe o inimigo ao alcance da Mordida e rola +1 dado no arco frontal', () => {
    const { g, me, foe } = duel(170);
    me.tokens.charge = true;
    expect(attackOptions(g, me).some((o) => o.targets[0] === foe && o.kind === 'Melee')).toBe(false);
    expect(chargeSpeeds(g, me)).toEqual([1]);
    const y0 = g.poses[me.id].y;
    doCharge(g, me, 1);
    expect(y0 - g.poses[me.id].y).toBeCloseTo(40 + 76, 0);
    expect(me.tokens.charge).toBe(false);
    const bite = attackOptions(g, me).find((o) => o.label === 'Bite')!;
    expect(bite.dice).toBe(me.attack + 1);
    expect(bite.charge).toBe(1);
    const rep = resolveAttack(g, me.id, bite, () => 0.99);
    expect(rep.hits[0].atk.length).toBe(me.attack + 1);
    expect(rep.hits[0].notes.join(' ')).toMatch(/Investida/);
  });

  it('pode parar sobre outra base', () => {
    const { g, me } = duel(10);
    me.tokens.charge = true;
    const y0 = g.poses[me.id].y;
    const line = doCharge(g, me, 1);
    expect(y0 - g.poses[me.id].y).toBeCloseTo(40 + 76, 0);
    expect(line).toMatch(/sobre a base/);
  });

  it('depois da Investida, só corpo a corpo (Jarl Hörn perde a Pedra)', () => {
    const { g, me, foe } = duel(170);
    // Jarl Hörn ataca Balagos
    g.poses[foe.id] = { x: 450, y: 600 - 76 - 160, a: 180 };
    foe.tokens.charge = true;
    expect(attackOptions(g, foe).some((o) => o.kind === 'Ranged')).toBe(true);
    doCharge(g, foe, 1);
    const opts = attackOptions(g, foe);
    expect(opts.some((o) => o.kind === 'Ranged')).toBe(false);
    expect(opts.some((o) => o.kind === 'Melee' && o.targets[0] === me)).toBe(true);
  });

  it('Momentum deixa usar a Reta 2', () => {
    const { g, me } = duel(170);
    me.upgradeUids = [...(me.upgradeUids ?? []), 2406];
    me.tokens.charge = true;
    expect(chargeSpeeds(g, me)).toEqual([1, 2]);
  });

  it('Soaring Assault: no ar, +2 dados no total', () => {
    const { g, me } = duel(170);
    me.air = true;
    g.units.find((u) => u.side === 'ai')!.air = true;
    me.upgradeUids = [...(me.upgradeUids ?? []), 1205];
    me.tokens.charge = true;
    doCharge(g, me, 1);
    const bite = attackOptions(g, me).find((o) => o.label === 'Bite');
    expect(bite?.charge).toBe(2);
  });

  it('a IA avança quando isso põe um alvo ao alcance, e a ficha some no fim da rodada', () => {
    const { g, me } = duel(170);
    me.tokens.charge = true;
    expect(aiCharge(g, me)).toBe(1);
    endRound(g, () => 0.5);
    expect(me.tokens.charge).toBeFalsy();
  });

  it('a IA escolhe a ação de Investida quando o avanço põe o inimigo no corpo a corpo', () => {
    expect(chooseAction({ actions: ['Charge', 'Target'], tokens: {}, effects: [], cards: [] } as unknown as Unit, true, true)).toBe('Charge');
  });

  it('Ancient Lore impede a ação de Investida de um Dragão Ancião no arco frontal', () => {
    const g = newGame(legion(902), legion(301), () => 0.3);
    const me = g.units.find((u) => u.side === 'me')!, foe = g.units.find((u) => u.side === 'ai')!;
    g.poses[me.id] = { x: 450, y: 600, a: 0 };
    g.poses[foe.id] = { x: 450, y: 400, a: 180 };
    expect(canChargeAction(g, me)).toBe(me.actions.includes('Charge'));
    foe.upgradeUids = [...(foe.upgradeUids ?? []), 5508];
    expect(canChargeAction(g, me)).toBe(false);
  });

  it('o jogador faz a ação de Investida na Ativação', () => {
    const { g, me } = duel(170);
    g.phase = 'ativar'; g.awaitingAction = me.id;
    playerAction(g, { kind: 'bar', action: 'Charge' });
    expect(me.tokens.charge).toBe(true);
  });
});
