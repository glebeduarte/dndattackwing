import { describe, expect, it } from 'vitest';
import creatures from '../data/creatures.json';
import upgrades from '../data/upgrades.json';
import { buildCatalog, Legion } from './engine';
import type { CreatureData, UpgradeData } from './types';
import { altitudeOptions, attackOptions, changeAltitude, newGame, OntharrAsk, playerAction, recordRng, replayRng, resolveAttack, sivartFreeOptions, vultureCheck, type Game } from './match';
import { availableManeuvers, type Unit } from './opponent';

const catalog = buildCatalog(creatures as unknown as CreatureData[], upgrades as unknown as UpgradeData[]);
const upg = (uid: number) => (upgrades as unknown as UpgradeData[]).find((u) => (u as { uid: number }).uid === uid)!;
/** Legião com uma criatura e as melhorias dadas (equipadas à força, sem as regras do construtor). */
function legion(uid: number, ups: number[] = []) {
  const l = new Legion();
  l.addCreature(catalog.creatureByUid.get(uid)!);
  for (const u of ups) { const err = l.equip(l.creatures[0], upg(u)); if (err) throw new Error(`${u}: ${err}`); }
  return l;
}
function duel(me: Legion, ai: Legion, gap = 20): { g: Game; a: Unit; b: Unit } {
  const g = newGame(me, ai, () => 0.3);
  const a = g.units.find((u) => u.side === 'me')!, b = g.units.find((u) => u.side === 'ai')!;
  g.poses[a.id] = { x: 450, y: 600, a: 0 };
  g.poses[b.id] = { x: 450, y: 600 - 41 - gap, a: 180 };
  return { g, a, b };
}

describe('Giant Vulture', () => {
  it('a criatura de solo passa a voar, começa no ar e usa o disco do abutre', () => {
    const { g, a } = duel(legion(1401, [4003]), legion(301));
    expect(a.flyer).toBe(true);
    expect(a.air).toBe(true);
    const ms = availableManeuvers(a);
    expect(ms.every((m) => m.grid === 'flight')).toBe(true);
    expect(ms.some((m) => m.speed === 4)).toBe(true);
    g.phase = 'ativar';
    expect(altitudeOptions(g, a).map((o) => o.id)).toContain('land');
  });

  it('depois de pousar, pode decolar', () => {
    const { g, a } = duel(legion(1401, [4003]), legion(301));
    g.phase = 'ativar';
    changeAltitude(g, a, 'land');
    expect(a.air).toBe(false);
    g.round += 1;
    expect(altitudeOptions(g, a).map((o) => o.id)).toContain('takeoff');
    changeAltitude(g, a, 'takeoff');
    expect(a.air).toBe(true);
  });

  it('desativado no ar: pousa em segurança e não decola mais', () => {
    const { g, a } = duel(legion(1401, [4003]), legion(301));
    a.disabledUids = [4003];
    expect(vultureCheck(g).length).toBe(1);
    expect(a.air).toBe(false);
    expect(a.flyer).toBe(false);
    g.phase = 'ativar'; g.round += 1;
    expect(altitudeOptions(g, a)).toEqual([]);
  });
});

describe('Aerobat Amulet equipado', () => {
  it('as manobras vermelhas de voo de Sivart viram brancas e não dão Exaustão', () => {
    const { a } = duel(legion(1801, [126]), legion(301));
    expect(a.upgradeUids).toContain(126);
    expect(availableManeuvers(a).some((m) => m.color === 'r' && m.grid === 'flight')).toBe(false);
    a.disabledUids = [126];
    expect(availableManeuvers(a).some((m) => m.color === 'r' && m.grid === 'flight')).toBe(true);
  });
});

describe('Sivart: ação grátis', () => {
  it('depois da ação comum, faz outra ação dele e recebe Exaustão', () => {
    const { g, a } = duel(legion(1801), legion(301), 200);
    g.phase = 'ativar'; g.awaitingAction = a.id;
    expect(sivartFreeOptions(g, a, 'Target')).toEqual(['Dodge', 'Concentrate', 'Charge']);
    playerAction(g, { kind: 'bar', action: 'Target', sivart: 'Concentrate' });
    expect(a.tokens.target).toBe(true);
    expect(a.tokens.concentrate).toBe(true);
    expect(a.tokens.exhausted).toBe(true);
    expect(g.log.at(-1)).toMatch(/Sivart/);
  });

  it('não repete a mesma ação e só uma vez por rodada', () => {
    const { g, a } = duel(legion(1801), legion(301), 200);
    g.phase = 'ativar'; g.awaitingAction = a.id;
    playerAction(g, { kind: 'bar', action: 'Dodge', sivart: 'Dodge' });
    expect(a.tokens.exhausted).toBeFalsy();
    a.freeActRound = g.round;
    expect(sivartFreeOptions(g, a)).toEqual([]);
  });

  it('outras criaturas não têm a ação grátis', () => {
    const { g, b } = duel(legion(1801), legion(301), 200);
    expect(sivartFreeOptions(g, b)).toEqual([]);
  });
});

describe('Ontharr Frume: rolar o ataque de novo', () => {
  function fight() {
    const { g, a, b } = duel(legion(1401), legion(301), 10);
    g.phase = 'combate';
    a.air = false; b.air = false; b.health = 30;
    const o = attackOptions(g, a).find((x) => x.label === 'Sword')!;
    return { g, a, b, o };
  }
  it('pergunta ao jogador depois da rolagem, com os dados que saíram', () => {
    const { g, a, o } = fight();
    const rec: number[] = [];
    let ask: OntharrAsk | null = null;
    try { resolveAttack(JSON.parse(JSON.stringify(g)), a.id, o, recordRng(rec, () => 0.9), { ontharr: 'ask' }); } catch (e) { if (e instanceof OntharrAsk) ask = e; }
    expect(ask?.faces.length).toBe(o.dice);
    expect(ask?.faces.every((f) => f === 'blank')).toBe(true);
    // manter: o ataque é o mesmo e ele não fica exausto
    const keep = JSON.parse(JSON.stringify(g)) as Game;
    const rk = resolveAttack(keep, a.id, o, replayRng(rec, () => 0.1), { ontharr: 'keep' });
    expect(rk.hits[0].first.every((f) => f === 'blank')).toBe(true);
    expect(keep.units.find((u) => u.id === a.id)!.tokens.exhausted).toBeFalsy();
    // rolar de novo: nova rolagem e Exaustão
    const rr = resolveAttack(g, a.id, o, replayRng(rec, () => 0.1), { ontharr: 'reroll' });
    expect(rr.hits[0].first.every((f) => f === 'hit')).toBe(true);
    expect(a.tokens.exhausted).toBe(true);
    expect(rr.hits[0].notes.join(' ')).toMatch(/Ontharr/);
  });
  it('exausto, não pergunta', () => {
    const { g, a, o } = fight();
    a.tokens.exhausted = true;
    expect(() => resolveAttack(g, a.id, o, () => 0.9, { ontharr: 'ask' })).not.toThrow();
  });
});
