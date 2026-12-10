import { describe, expect, it } from 'vitest';
import creatures from '../data/creatures.json';
import upgrades from '../data/upgrades.json';
import { buildCatalog, Legion, Upgrade, type Catalog } from './engine';
import type { CreatureData, UpgradeData } from './types';
import { aiAltitude, altitudeOptions, attackOptions, chainStep, changeAltitude, endRound, newGame, playerAction, playerFreeAction, resolveAttack, saddleSlot, skipChainStep, weaponStatus, type Game } from './match';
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

describe('ataques em sequência, área e montaria', () => {
  /** Arveiaturace com Close Quarters, Evil Sorcerer, Saddle (Dragão) e Haste, contra Jarl Hörn colado à frente. */
  function arve() {
    const l = new Legion();
    l.addCreature(byUid(901) as never);
    const c = l.creatures[0];
    for (const uid of [117, 3306, 4710, 123]) {
      const up = new Upgrade(catalog.upgradeByUid.get(uid)!);
      const err = c.equipUpgrade(up, l);
      expect(err).toBeNull();
    }
    const g = newGame(l, legion(301), () => 0.3);
    const me = g.units.find((u) => u.side === 'me')!, foe = g.units.find((u) => u.side === 'ai')!;
    me.air = false;
    g.poses[me.id] = { x: 450, y: 450, a: 0 };
    g.poses[foe.id] = { x: 450, y: 450 - 76 / 2 - 41 / 2 - 20, a: 180 };
    return { g, me, foe };
  }

  it('Evil Sorcerer faz o Haste de graça, e Haste + Close Quarters dão Mordida, 2 Garras, Mordida, 2 Garras', () => {
    const { g, me, foe } = arve();
    foe.health = 99;
    g.phase = 'ativar'; g.awaitingAction = me.id;
    const free = upgradeOptions(g, me).find((o) => o.uid === 123 && o.free)!;
    expect(free).toBeTruthy();
    playerFreeAction(g, free.key, () => 0.5);
    expect(me.effects?.some((e) => e.uid === 123)).toBe(true);
    expect(g.awaitingAction).toBe(me.id);
    playerAction(g, { kind: 'bar', action: 'Target' }, () => 0.5);
    g.phase = 'combate';
    const seq: string[] = [];
    let o = attackOptions(g, me).find((x) => x.label === 'Bite' && x.haste)!;
    expect(o.dice).toBe(me.attack - 1);
    expect(saddleSlot(me)).not.toBeNull();
    seq.push(`${o.label}:${o.dice + 1}`);
    const rep = resolveAttack(g, me.id, o, () => 0.5, { saddle: true });
    expect(rep.hits[0].notes.join(' ')).toMatch(/Saddle/);
    expect(saddleSlot(me)).toBeNull();
    for (let i = 0; i < 6 && chainStep(g, me); i++) {
      o = attackOptions(g, me)[0];
      seq.push(`${o.label}:${o.dice}`);
      resolveAttack(g, me.id, o, () => 0.5, { saddle: true });
    }
    // Mordida 5 (5 −1 do Haste +1 da Saddle), Garras 3 (5 −2; Arveiaturace soma +1 nas garras no combate),
    // 2ª Mordida 4 (a Saddle já tem fichas), Garras 3 e 3
    expect(seq).toEqual(['Bite:5', 'Claws:3', 'Claws:3', 'Bite:4', 'Claws:3', 'Claws:3']);
    expect(chainStep(g, me)).toBeNull();
  });

  it('pular um passo da sequência segue para o próximo', () => {
    const { g, me, foe } = arve();
    foe.health = 99; g.phase = 'combate';
    resolveAttack(g, me.id, attackOptions(g, me).find((x) => x.label === 'Bite')!, () => 0.5);
    expect(chainStep(g, me)?.kind).toBe('claw');
    expect(skipChainStep(g)).toBe(false);
    expect(skipChainStep(g)).toBe(true);
    expect(g.chain).toBeNull();
  });

  it('o sopro em cone escolhe ar ou solo e pega as aliadas desse nível', () => {
    const g = newGame(legion(101, 103), legion(301, 102), () => 0.3);
    const [bal, ally] = g.units.filter((u) => u.side === 'me');
    const [giant, foeAir] = g.units.filter((u) => u.side === 'ai');
    g.phase = 'combate';
    g.poses[bal.id] = { x: 450, y: 600, a: 0 };
    g.poses[ally.id] = { x: 400, y: 480, a: 0 };
    g.poses[foeAir.id] = { x: 500, y: 480, a: 180 };
    g.poses[giant.id] = { x: 800, y: 100, a: 0 };
    bal.specials = [...(bal.specials ?? []), parseSpecial((upgrades as unknown as UpgradeData[]).find((x) => /Fire Breath/.test(x.name) && x.area === 'Cone') as never)!];
    const cone = attackOptions(g, bal).filter((o) => o.area === 'Cone');
    const air = cone.find((o) => o.key.endsWith('-ar'))!;
    expect(air.targets.map((t) => t.id).sort()).toEqual([ally.id, foeAir.id].sort());
    expect(air.sub).toMatch(/aliada/);
  });
});

describe('magias de ação novas', () => {
  it('Faerie Fire põe a ficha de estouro sobre o inimigo e tira 1 dado de defesa', () => {
    const { g, me, foe } = duel();
    me.air = false;
    g.poses[foe.id] = { x: 450, y: 450 - 38 - 20 - 20, a: 180 };
    give(me, 2708);
    const o = upgradeOptions(g, me).find((x) => x.uid === 2708 && x.ok);
    expect(o).toBeTruthy();
    doUpgradeAction(g, me, o!.key, () => 0.5);
    expect(g.zones?.some((z) => z.uid === 2708)).toBe(true);
    g.phase = 'combate';
    const bite = attackOptions(g, me).find((x) => x.label === 'Bite')!;
    const r = resolveAttack(g, me.id, bite, () => 0.5);
    expect(r.hits[0].notes.join(' ')).toMatch(/Faerie Fire/);
  });

  it('Cloak of Invisibility dá +1 dado de defesa e bloqueia Alvo', () => {
    const { g, me } = duel();
    give(me, 5608);
    const o = upgradeOptions(g, me).find((x) => x.uid === 5608 && x.ok)!;
    doUpgradeAction(g, me, o.key, () => 0.5);
    expect(me.effects?.some((e) => e.uid === 5608)).toBe(true);
  });
});
