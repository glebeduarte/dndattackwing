import { describe, expect, it } from 'vitest';
import creatures from '../data/creatures.json';
import upgrades from '../data/upgrades.json';
import { buildCatalog, Legion, type Catalog } from './engine';
import type { CreatureData, UpgradeData } from './types';
import { aiAltitude, altitudeOptions, attackOptions, changeAltitude, endRound, newGame, weaponStatus, type Game } from './match';
import { parseSpecial, swooping, type Unit } from './opponent';
import { aiUpgradeChoice, doUpgradeAction, reduceDamage, upgradeOptions } from './upgradeActions';
import { effArmor } from './damage';

const catalog: Catalog = buildCatalog(creatures as unknown as CreatureData[], upgrades as unknown as UpgradeData[]);
const byUid = (uid: number) => catalog.creatures.find((c) => c.uid === uid)!;
const legion = (...uids: number[]) => { const l = new Legion(); for (const u of uids) l.addCreature(byUid(u)); return l; };
const give = (u: Unit, uid: number) => {
  const d = (upgrades as unknown as UpgradeData[]).find((x) => x.uid === uid)!;
  const s = parseSpecial(d as never)!;
  u.specials = [...(u.specials ?? []), s];
  u.upgradeUids = [...(u.upgradeUids ?? []), uid];
  return s;
};
/** Balagos (ar, uid 101) contra Jarl Hörn (solo, uid 301), lado a lado no centro da mesa. */
function duel(): { g: Game; me: Unit; foe: Unit } {
  const g = newGame(legion(101), legion(301), () => 0.3);
  const me = g.units.find((u) => u.side === 'me')!, foe = g.units.find((u) => u.side === 'ai')!;
  g.phase = 'ativar';
  g.poses[me.id] = { x: 450, y: 450, a: 0 };
  return { g, me, foe };
}

describe('altitude', () => {
  it('no ar: continuar, rasante ou pousar; uma mudança por rodada', () => {
    const { g, me } = duel();
    expect(altitudeOptions(g, me).map((o) => o.id)).toEqual(['stay', 'swoop', 'land']);
    changeAltitude(g, me, 'swoop');
    expect(swooping(me) && me.air).toBe(true);
    expect(altitudeOptions(g, me)).toEqual([]);
    g.round += 1;
    expect(altitudeOptions(g, me).map((o) => o.id)).toEqual(['stay', 'unswoop', 'land']);
    changeAltitude(g, me, 'land');
    expect(me.air || swooping(me)).toBe(false);
    g.round += 1;
    expect(altitudeOptions(g, me).map((o) => o.id)).toEqual(['stay', 'takeoff']);
  });

  it('a Cauda pega quem está no arco traseiro, e o rasante libera o corpo a corpo contra o solo', () => {
    const { g, me, foe } = duel();
    g.phase = 'combate';
    g.poses[foe.id] = { x: 450, y: 450 + 76 / 2 + 41 / 2 + 20, a: 0 }; // logo atrás de Balagos
    expect(attackOptions(g, me).length).toBe(0);
    const tail = weaponStatus(g, me).find((w) => w.label === 'Tail')!;
    expect(tail.ok).toBe(false);
    expect(tail.why).toMatch(/solo/);
    me.swoop = true;
    const opts = attackOptions(g, me);
    expect(opts.map((o) => o.label)).toContain('Tail');
    expect(opts.find((o) => o.label === 'Tail')!.sub).toMatch(/traseiro/);
    expect(opts.map((o) => o.label)).not.toContain('Bite');
  });

  it('a IA dá rasante quando só há alvo no solo ao alcance do corpo a corpo', () => {
    const { g, me, foe } = duel();
    g.poses[foe.id] = { x: 450, y: 450 - 76 / 2 - 41 / 2 - 20, a: 180 }; // à frente de Balagos
    me.side = 'ai'; foe.side = 'me';
    expect(aiAltitude(g, me)).toBe('swoop');
  });
});

describe('ações das melhorias', () => {
  it('Mirror Image põe o efeito, cancela 2 resultados e é descartada', () => {
    const { g, me } = duel();
    const s = give(me, 1608);
    const opt = upgradeOptions(g, me).find((o) => o.uid === 1608 && o.ok)!;
    expect(opt).toBeTruthy();
    doUpgradeAction(g, me, opt.key, () => 0.5);
    expect(me.effects?.[0]).toMatchObject({ uid: 1608, left: 3 });
    expect(s.ready).toBe(3);
    const res = { normal: 2, crit: 1 };
    const notes: string[] = [];
    reduceDamage(g, me, res, null, notes);
    expect(res).toEqual({ normal: 1, crit: 0 });
    expect(me.effects).toEqual([]);
    expect(s.spent).toBe(true);
  });

  it('efeito de 2 fichas de duração dura duas rodadas e a carta desativada só volta com uma ação', () => {
    const { g, me } = duel();
    const s = give(me, 1708); // Barkskin: desativa e põe 2 DT, +1 de Armadura
    const base = effArmor(me);
    doUpgradeAction(g, me, upgradeOptions(g, me).find((o) => o.uid === 1708 && o.ok)!.key, () => 0.5);
    expect(effArmor(me)).toBe(base + 1);
    g.phase = 'combate';
    endRound(g, () => 0.5);
    expect(effArmor(me)).toBe(base + 1);
    g.phase = 'combate';
    endRound(g, () => 0.5);
    expect(effArmor(me)).toBe(base);
    expect(s.disabled).toBe(true);
    const re = upgradeOptions(g, me).find((o) => o.key === `re|1708`)!;
    doUpgradeAction(g, me, re.key, () => 0.5);
    expect(s.disabled).toBe(false);
  });

  it('cartas sem automação aparecem como indisponíveis, com o motivo', () => {
    const { g, me } = duel();
    give(me, 2107); // Dimension Door
    const o = upgradeOptions(g, me).find((x) => x.uid === 2107)!;
    expect(o.ok).toBe(false);
    expect(o.impl).toBe(false);
  });

  it('a IA usa magia de defesa quando está na frente de um inimigo', () => {
    const { g, me, foe } = duel();
    g.poses[foe.id] = { x: 450, y: 450 - 76 / 2 - 41 / 2 - 20, a: 180 };
    give(me, 118); // Shield
    expect(aiUpgradeChoice(g, me)?.uid).toBe(118);
  });

  it('Derision põe Exaustão em quem tem nível menor no arco frontal', () => {
    const { g, me, foe } = duel();
    g.poses[foe.id] = { x: 450, y: 450 - 76 / 2 - 41 / 2 - 20, a: 180 };
    give(me, 405);
    const o = upgradeOptions(g, me).find((x) => x.uid === 405 && x.ok);
    if (foe.level < me.level) {
      doUpgradeAction(g, me, o!.key, () => 0.5);
      expect(foe.tokens.exhausted).toBe(true);
    } else expect(o).toBeUndefined();
  });
});
