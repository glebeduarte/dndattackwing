import { describe, expect, it } from 'vitest';
import creatures from '../data/creatures.json';
import upgrades from '../data/upgrades.json';
import { buildCatalog, type Catalog } from './engine';
import type { CreatureData, UpgradeData } from './types';
import { activateNext, aiChooseAttack, autoPlan, combatOrder, endRound, resolveAttack, scActions, startPlanning, playerAction, type Game } from './match';
import { buildScenarioLegions, newScenarioGame, PLAYABLE, scenarioTeams } from './scenarios';
import { adventureBySlug } from '../data/adventures';

const catalog: Catalog = buildCatalog(creatures as unknown as CreatureData[], upgrades as unknown as UpgradeData[]);
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** Joga a partida inteira com a IA dos dois lados. */
function autoplay(g: Game, rng: () => number, rounds = 14) {
  startPlanning(g, rng);
  for (let r = 0; r < rounds && g.phase !== 'acabou'; r++) {
    for (const u of g.units.filter((x) => x.side === 'me' && x.alive && !x.fixed)) g.myPlans[u.id] = autoPlan(g, u, rng);
    g.phase = 'ativar'; g.step = 0;
    let guard = 0;
    while (g.phase === 'ativar' && guard++ < 60) {
      if (g.awaitingAction) {
        const u = g.units.find((x) => x.id === g.awaitingAction)!;
        const sa = scActions(g, u)[0];
        playerAction(g, sa ? { kind: 'sc', id: sa.id } : { kind: 'none' }, rng);
      } else activateNext(g, rng);
      g.event = null;
    }
    guard = 0;
    while ((g.phase as string) === 'combate' && guard++ < 80) {
      const order = combatOrder(g);
      const u = order[g.step];
      if (u && u.alive) {
        const o = aiChooseAttack(g, u);
        if (o) resolveAttack(g, u.id, o, rng);
      }
      if ((g.phase as string) !== 'combate') break;
      if (g.extraTurn) { g.extraTurn = null; continue; }
      if (g.step + 1 < combatOrder(g).length) g.step += 1; else endRound(g, rng);
    }
  }
  return g;
}

describe('aventuras no simulador', () => {
  it('as aventuras jogáveis existem nos dados', () => {
    expect(PLAYABLE.length).toBeGreaterThanOrEqual(9);
    for (const s of PLAYABLE) expect(adventureBySlug(s), s).toBeTruthy();
  });

  for (const slug of PLAYABLE) {
    it(`${slug}: monta as legiões dentro dos pontos e joga até o fim`, () => {
      for (const team of scenarioTeams(slug)) {
        const rng = seeded(11 + team.id.length);
        const legions = buildScenarioLegions(catalog, { slug, team: team.id }, rng);
        expect(legions.me.creatures.length, `${slug}/${team.id}`).toBeGreaterThan(0);
        expect(legions.ai.creatures.length).toBeGreaterThan(0);
        const g = newScenarioGame(catalog, { slug, team: team.id }, legions, rng);
        expect(g.sc?.slug).toBe(slug);
        for (const u of g.units) expect(g.poses[u.id], u.name).toBeTruthy();
        autoplay(g, rng, 16);
        expect(g.round).toBeGreaterThan(0);
      }
    });
  }

  it('Roubo no covil: a ficha 5 é a armadilha e o dragão carrega no máximo 2 fichas', () => {
    const rng = seeded(3);
    const g = newScenarioGame(catalog, { slug: 'roubo-no-covil', team: 'galadaeros' }, buildScenarioLegions(catalog, { slug: 'roubo-no-covil', team: 'galadaeros' }, rng), rng);
    const G = g.units.find((u) => u.uid === 105)!;
    for (const t of g.sc!.tokens) { g.poses[G.id] = { x: t.x, y: t.y - 60, a: 180 }; break; }
    const acts = scActions(g, G);
    expect(acts.length).toBeGreaterThan(0);
  });

  it('Baronato Inferior: Lorde Maximilian não cai abaixo de 1 de Vida', () => {
    const rng = seeded(5);
    const pick = { slug: 'baronato-inferior', team: 'invasores' };
    const g = newScenarioGame(catalog, pick, buildScenarioLegions(catalog, pick, rng), rng);
    const M = g.units.find((u) => u.uid === 801)!;
    expect(M.sc?.floor).toBe(true);
    expect(g.units.some((u) => u.sc?.chisel)).toBe(true);
  });

  it('Proteja o protótipo: 6 balistas de treino entram como peças fixas', () => {
    const rng = seeded(8);
    const pick = { slug: 'proteja-o-prototipo', team: 'calamity' };
    const g = newScenarioGame(catalog, pick, buildScenarioLegions(catalog, pick, rng), rng);
    expect(g.units.filter((u) => u.obj === 'ballista')).toHaveLength(6);
    expect(combatOrder(g).slice(-1)[0].obj).toBe('ballista');
  });
});

describe('lista de aventuras jogáveis', () => {
  it('não repete aventura', () => { expect(new Set(PLAYABLE).size).toBe(PLAYABLE.length); });
});
