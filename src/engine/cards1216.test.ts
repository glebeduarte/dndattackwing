import { describe, expect, it } from 'vitest';
import creatures from '../data/creatures.json';
import upgrades from '../data/upgrades.json';
import { buildCatalog, Legion } from './engine';
import type { CreatureData, UpgradeData } from './types';
import { activateNext, activationOrder, attackOptions, chargeSpeeds, doCharge, endRound, newGame, pickPivot, playerAction, resolveAttack, type Game } from './match';
import { moveOnTable, overlaps, baseDistance, sizeOf } from './table';
import type { Unit } from './opponent';

const catalog = buildCatalog(creatures as unknown as CreatureData[], upgrades as unknown as UpgradeData[]);
const upg = (uid: number) => (upgrades as unknown as UpgradeData[]).find((u) => (u as { uid: number }).uid === uid)!;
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
  g.poses[b.id] = { x: 450, y: 600 - sizeOf(a) / 2 - sizeOf(b) / 2 - gap, a: 180 };
  return { g, a, b };
}

describe('Twinkle and Icingdeath', () => {
  it('fica disponível em toda rodada, conta como arma primária e dá +1 dado de defesa até o fim da rodada', () => {
    const { g, a, b } = duel(legion(3401, [2705]), legion(301), 10);
    g.phase = 'combate'; b.air = true;
    const o = attackOptions(g, a).find((x) => x.special?.uid === 2705)!;
    expect(o.primary).toBe(true);
    expect(o.penetrates).toBe(true);
    expect(o.element).toBe('Cold');
    const rep = resolveAttack(g, a.id, o, () => 0.9);
    expect(rep.hits[0].notes.join(' ')).toMatch(/Twinkle/);
    expect(a.twinkleRound).toBe(g.round);
    // defesa: +1 dado quando é atacada nesta rodada
    const ob = attackOptions(g, b).find((x) => x.kind === 'Melee');
    if (ob) { const r2 = resolveAttack(g, b.id, ob, () => 0.9); expect(r2.hits[0].notes.join(' ')).toMatch(/Twinkle and Icingdeath: .* \+1 dado de defesa/); }
    endRound(g, () => 0.5);
    g.phase = 'combate';
    expect(attackOptions(g, a).some((x) => x.special?.uid === 2705)).toBe(true);
  });
  it('corpo a corpo: não ataca quem está em outro nível', () => {
    const { g, a, b } = duel(legion(3401, [2705]), legion(301), 10);
    g.phase = 'combate'; a.air = true; b.air = false;
    expect(attackOptions(g, a).some((x) => x.special?.uid === 2705)).toBe(false);
  });
  it('aparece depois de gastar a Investida, com +1 dado', () => {
    const { g, a, b } = duel(legion(3401, [2705]), legion(301), 50);
    g.phase = 'combate'; b.air = true; a.tokens.charge = true;
    expect(chargeSpeeds(g, a)).toEqual([1]);
    doCharge(g, a, 1);
    const labels = attackOptions(g, a).map((o) => `${o.label}:${o.charge ?? 0}`);
    expect(labels).toContain('Twinkle and Icingdeath:1');
    expect(labels).toContain('Greatsword:1');
  });
});

describe('Pivô', () => {
  it('o jogador escolhe a nova frente, fica sem ação e quem a ataca rola +1 dado', () => {
    const { g, a, b } = duel(legion(3101), legion(301), 200);
    b.air = false;
    g.phase = 'ativar';
    g.myPlans[a.id] = { speed: 0, col: 2, color: 'w', grid: 'ground' };
    g.step = activationOrder(g).findIndex((u) => u.id === a.id);
    activateNext(g, () => 0.3);
    expect(g.awaitingAction).toBe(a.id);
    expect(g.pivot?.opts.map((o) => o.id)).toEqual(['stay', 'left', 'right', 'back']);
    pickPivot(g, 'right');
    expect(g.poses[a.id].a).toBe(90);
    playerAction(g, { kind: 'bar', action: 'Dodge' });
    expect(a.tokens.dodge).toBeFalsy();
    expect(g.pivot).toBeNull();
    expect(g.log.join(' ')).toMatch(/girou 90° para a direita/);
    // atacante ganha +1 dado
    g.phase = 'combate'; g.poses[b.id] = { x: 450 + 41 / 2 + 76 / 2 + 10, y: 600, a: -90 };
    const o = attackOptions(g, b)[0];
    const rep = resolveAttack(g, b.id, o, () => 0.9);
    expect(rep.hits[0].notes.join(' ')).toMatch(/Pivô/);
    expect(rep.hits[0].atk.length).toBe(o.dice + 1);
  });
  it('não gira para onde a base ficaria sobre outra criatura', () => {
    const { g, a, b } = duel(legion(3101), legion(301), 2);
    g.poses[b.id] = { x: 450 + 30, y: 600, a: 0 };
    g.phase = 'ativar';
    g.myPlans[a.id] = { speed: 0, col: 2, color: 'w', grid: 'ground' };
    g.step = activationOrder(g).findIndex((u) => u.id === a.id);
    activateNext(g, () => 0.3);
    expect(g.pivot ?? null).toBeNull();
  });
});

describe('Parar antes da criatura no solo', () => {
  it('a voadora para encostada (menos de 1 mm)', () => {
    const u = { id: 'a', base: 'Small', flyer: true, air: true, alive: true, side: 'me' } as never;
    const v = { id: 'b', base: 'Large', flyer: false, air: false, alive: true, side: 'ai' } as never;
    const poses = { a: { x: 450, y: 600, a: 0 }, b: { x: 450, y: 480, a: 0 } };
    const r = moveOnTable(u, { speed: 3, col: 2, color: 'w', grid: 'flight' }, poses, [u, v]);
    expect(r.choice).toBeTruthy();
    expect(overlaps(r.choice!.front, 41, [{ p: poses.b, s: 76 }])).toBe(false);
    expect(baseDistance(r.choice!.front, 41, poses.b, 76)).toBeLessThan(1);
  });
});

describe('Dwarven Precision', () => {
  function shot(ups: number[]) {
    const { g, a, b } = duel(legion(3101, ups), legion(301), 150);
    g.phase = 'combate'; a.air = false; b.air = false; a.tokens.concentrate = true;
    const o = attackOptions(g, a).find((x) => x.label === 'Crossbow')!;
    return { g, a, b, o };
  }
  it('com Concentração no ataque à distância, os olhos viram críticos e a carta é desativada', () => {
    const { g, a, o } = shot([208]);
    expect(o).toBeTruthy();
    const rep = resolveAttack(g, a.id, o, () => 0.6); // 0.6 cai em olho no dado de ataque
    const h = rep.hits[0];
    expect(h.first.some((f) => f === 'eye')).toBe(true);
    expect(h.atk.filter((f) => f === 'crit').length).toBeGreaterThanOrEqual(h.first.filter((f) => f === 'eye').length);
    expect(h.notes.join(' ')).toMatch(/Dwarven Precision/);
    expect(a.disabledUids).toContain(208);
  });
  it('sem a carta, os olhos viram acertos normais', () => {
    const { g, a, o } = shot([]);
    const rep = resolveAttack(g, a.id, o, () => 0.6);
    expect(rep.hits[0].notes.join(' ')).not.toMatch(/Dwarven Precision/);
  });
});

describe('Investida do Solar Angel (Auroniel)', () => {
  it('no ar: faz a ação, avança na fase de combate e ataca corpo a corpo com +1 dado', () => {
    const { g, a, b } = duel(legion(3401), legion(301), 50);
    b.air = true;
    expect(a.air).toBe(true);
    g.phase = 'ativar'; g.awaitingAction = a.id;
    playerAction(g, { kind: 'bar', action: 'Charge' });
    expect(a.tokens.charge).toBe(true);
    g.phase = 'combate';
    expect(chargeSpeeds(g, a)).toEqual([1]);
    const y0 = g.poses[a.id].y;
    doCharge(g, a, 1);
    expect(g.poses[a.id].y).toBeLessThan(y0);
    expect(attackOptions(g, a).find((o) => o.label === 'Greatsword')?.charge).toBe(1);
  });
});
