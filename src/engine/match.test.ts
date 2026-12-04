import { describe, expect, it } from 'vitest';
import creatures from '../data/creatures.json';
import upgrades from '../data/upgrades.json';
import { buildCatalog, Legion, type Catalog } from './engine';
import type { CreatureData, UpgradeData } from './types';
import { activationOrder, attackOptions, combatOrder, endRound, newGame, playerAction, resolveAttack, runActivation, startPlanning, type Game } from './match';

const catalog: Catalog = buildCatalog(creatures as unknown as CreatureData[], upgrades as unknown as UpgradeData[]);
const legionOf = (...names: string[]) => { const l = new Legion(); for (const n of names) l.addCreature(catalog.creatures.find((c) => c.name === n)!); return l; };
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

describe('partida digital', () => {
  it('a IA escolhe as manobras sem depender dos discos do jogador', () => {
    const base = newGame(legionOf('Balagos', 'Galadaeros'), legionOf('Eshaedra', 'Vuthala'), seeded(1));
    const a: Game = JSON.parse(JSON.stringify(base));
    const b: Game = JSON.parse(JSON.stringify(base));
    startPlanning(a, seeded(7));
    b.myPlans = { me0: { speed: 3, col: 2, color: 'w', grid: 'flight' } };
    startPlanning(b, seeded(7));
    const plans = (g: Game) => g.units.filter((u) => u.side === 'ai').map((u) => u.plan);
    expect(plans(a)).toEqual(plans(b));
    expect(b.myPlans).toEqual({}); // os discos do jogador são escolhidos depois
  });

  it('roda uma rodada inteira: planejar, ativar, atacar e encerrar', () => {
    const g = newGame(legionOf('Balagos'), legionOf('Eshaedra'), seeded(3));
    startPlanning(g, seeded(5));
    for (const u of g.units.filter((x) => x.side === 'me')) g.myPlans[u.id] = { speed: 3, col: 2, color: 'w', grid: u.air ? 'flight' : 'ground' };
    g.phase = 'ativar'; g.step = 0;
    runActivation(g, seeded(9));
    while (g.awaitingAction) { playerAction(g, { kind: 'none' }, seeded(11)); runActivation(g, seeded(10)); }
    expect(g.phase).toBe('combate');
    expect(activationOrder(g).length).toBe(2);
    for (let i = 0; i < combatOrder(g).length; i++) {
      g.step = i;
      const u = combatOrder(g)[i];
      const o = attackOptions(g, u)[0];
      if (o) { const r = resolveAttack(g, u.id, o, seeded(13 + i)); expect(r.hits.length).toBeGreaterThan(0); }
    }
    endRound(g, seeded(17));
    expect(['planejar', 'acabou']).toContain(g.phase);
  });

  it('iniciativa fica com a legião de menos pontos', () => {
    const g = newGame(legionOf('Vuthala'), legionOf('Balagos'));
    expect(g.initiative).toBe('me');
  });
});
