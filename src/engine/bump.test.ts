import { describe, expect, it } from 'vitest';
import creatures from '../data/creatures.json';
import upgrades from '../data/upgrades.json';
import { buildCatalog, Legion } from './engine';
import type { CreatureData, UpgradeData } from './types';
import { activateNext, activationOrder, newGame, pickBump, playerAction, type Game } from './match';
import type { Maneuver, Unit } from './opponent';
import { moveOnTable, overlaps, sizeOf } from './table';

const catalog = buildCatalog(creatures as unknown as CreatureData[], upgrades as unknown as UpgradeData[]);
const legion = (...uids: number[]) => { const l = new Legion(); for (const u of uids) l.addCreature(catalog.creatureByUid.get(u)!); return l; };
const reta2: Maneuver = { speed: 2, col: 2, color: 'w', grid: 'flight' };
const volta2: Maneuver = { speed: 2, col: 5, color: 'r', grid: 'flight' };

/** flyerSide voa (Balagos, 101) rumo a Jarl Hörn (301) no solo, logo à frente. */
function setup(flyerSide: 'me' | 'ai', foeFacing = 180): { g: Game; fly: Unit; grd: Unit } {
  const g = flyerSide === 'me' ? newGame(legion(101), legion(301), () => 0.3) : newGame(legion(301), legion(101), () => 0.3);
  const fly = g.units.find((u) => u.uid === 101)!, grd = g.units.find((u) => u.uid === 301)!;
  fly.air = true; grd.air = false;
  g.poses[fly.id] = { x: 450, y: 600, a: 0 };
  g.poses[grd.id] = { x: 450, y: 600 - 160, a: foeFacing };
  return { g, fly, grd };
}

describe('voadora sobre criatura no solo (p. 27)', () => {
  it('oferece parar na frente ou passar', () => {
    const { g, fly } = setup('me');
    const r = moveOnTable(fly, reta2, g.poses, g.units);
    expect(r.choice?.past).toBeTruthy();
    expect(r.choice?.front).toBeTruthy();
    expect(r.choice!.front.y).toBeGreaterThan(r.choice!.past!.y);
    expect(r.choice!.kturn).toBe(false);
  });

  it('na Volta que bate, vale como Reta e ela pode girar ou não', () => {
    const { g, fly } = setup('me');
    const r = moveOnTable(fly, volta2, g.poses, g.units);
    expect(r.choice?.kturn).toBe(true);
    expect(r.choice!.front.a).toBe(0);
  });

  it('no solo, a Volta que bate vira Reta (sem girar)', () => {
    const { g, fly } = setup('me');
    fly.air = false;
    const r = moveOnTable(fly, volta2, g.poses, g.units);
    expect(r.choice).toBeUndefined();
    expect(r.pose.a).toBe(0);
  });

  it('o jogador escolhe, a base muda na hora e o registro conta a escolha', () => {
    const { g, fly, grd } = setup('me');
    g.phase = 'ativar'; g.step = activationOrder(g).findIndex((u) => u.id === fly.id);
    g.myPlans[fly.id] = reta2;
    activateNext(g, () => 0.5);
    expect(g.bump?.unitId).toBe(fly.id);
    expect(g.awaitingAction).toBe(fly.id);
    expect(g.bump!.opts.map((o) => o.id)).toEqual(['past', 'front']);
    pickBump(g, 'front');
    expect(overlaps(g.poses[fly.id], sizeOf(fly), [{ p: g.poses[grd.id], s: sizeOf(grd) }])).toBe(false);
    expect(g.poses[fly.id].y).toBeGreaterThan(g.poses[grd.id].y);
    playerAction(g, { kind: 'none' });
    expect(g.bump).toBeNull();
    expect(g.log.join(' ')).toMatch(/parou na frente de Jarl Horn/);
  });

  it('a IA para na frente quando isso deixa o alvo no arco sem entrar no arco dele', () => {
    const { g, fly, grd } = setup('ai', 0); // Jarl Hörn de costas para Balagos
    g.phase = 'ativar'; g.step = activationOrder(g).findIndex((u) => u.id === fly.id);
    g.myPlans[fly.id] = reta2; fly.plan = reta2;
    activateNext(g, () => 0.5);
    expect(g.poses[fly.id].y).toBeGreaterThan(g.poses[grd.id].y);
    expect(g.log.join(' ')).toMatch(/parou na frente/);
  });
});
