import { describe, expect, it } from 'vitest';
import creatures from '../data/creatures.json';
import upgrades from '../data/upgrades.json';
import { buildCatalog, Legion } from './engine';
import type { CreatureData, UpgradeData } from './types';
import { aiFeint, attackOptions, canFeintAction, doFeint, dtSlot, feintOptions, freeFeintSource, newGame, playerAction, resolveAttack, type Game } from './match';
import type { Unit } from './opponent';

const catalog = buildCatalog(creatures as unknown as CreatureData[], upgrades as unknown as UpgradeData[]);
const legion = (...uids: number[]) => { const l = new Legion(); for (const u of uids) l.addCreature(catalog.creatureByUid.get(u)!); return l; };
const slot = (u: Unit, uid: number) => { const c = catalog.upgradeByUid.get(uid)!; const s = dtSlot(uid, c.name, c as never); u.specials = [...(u.specials ?? []), s]; u.upgradeUids = [...(u.upgradeUids ?? []), uid]; return s; };
/** Mortimer Flax (4001, Rogue, base pequena, Finta) no centro, virado para o norte; Jarl Hörn (301) longe ao norte. */
function setup(): { g: Game; me: Unit; foe: Unit } {
  const g = newGame(legion(4001), legion(301), () => 0.3);
  const me = g.units.find((u) => u.side === 'me')!, foe = g.units.find((u) => u.side === 'ai')!;
  g.phase = 'ativar';
  g.poses[me.id] = { x: 450, y: 600, a: 0 };
  g.poses[foe.id] = { x: 450, y: 200, a: 180 };
  return { g, me, foe };
}
const opt = (g: Game, u: Unit, id: string) => feintOptions(g, u).find((o) => o.id === id)!;

describe('Finta', () => {
  it('aparece para quem tem o ícone e não está exausta', () => {
    const { g, me } = setup();
    expect(canFeintAction(g, me)).toBe(true);
    me.tokens.exhausted = true;
    expect(canFeintAction(g, me)).toBe(false);
  });

  it('vai de lado uma Reta 1 mais a largura da base, com a mesma frente, e recebe Exaustão', () => {
    const { g, me } = setup();
    const line = doFeint(g, me, opt(g, me, 'Rc1'));
    expect(g.poses[me.id].x).toBeCloseTo(450 + 40 + 41, 0);
    expect(g.poses[me.id].y).toBeCloseTo(600, 0);
    expect(g.poses[me.id].a).toBe(0);
    expect(me.tokens.exhausted).toBe(true);
    expect(me.feinted).toBe(true);
    expect(line).toMatch(/Exaustão/);
  });

  it('desliza a base para a frente ou para trás', () => {
    const { g, me } = setup();
    doFeint(g, me, opt(g, me, 'Lf1'));
    expect(g.poses[me.id].x).toBeCloseTo(450 - 81, 0);
    expect(600 - g.poses[me.id].y).toBeCloseTo(21, 0);
  });

  it('falha se sobrepõe outra base, e recebe Exaustão do mesmo jeito', () => {
    const { g, me, foe } = setup();
    g.poses[foe.id] = { x: 450 + 81, y: 600, a: 180 };
    const line = doFeint(g, me, opt(g, me, 'Rc1'));
    expect(line).toMatch(/falhou/);
    expect(g.poses[me.id].x).toBe(450);
    expect(me.tokens.exhausted).toBe(true);
    expect(me.feinted).toBeFalsy();
  });

  it('pelo jogador, como ação da Ativação', () => {
    const { g, me } = setup();
    g.awaitingAction = me.id;
    playerAction(g, { kind: 'feint', id: 'Lc1' });
    expect(g.poses[me.id].x).toBeCloseTo(450 - 81, 0);
  });

  it('Sadistic Coward e Stealth evitam a Exaustão; Stealth dá ação grátis ao Rogue', () => {
    const { g, me } = setup();
    const st = slot(me, 4007);
    const line = doFeint(g, me, opt(g, me, 'Rc1'));
    expect(me.tokens.exhausted).toBeFalsy();
    expect(st.disabled).toBe(true);
    expect(line).toMatch(/Stealth: ação grátis/);
  });

  it('Sweep usa a Reta 2 e falha se o gabarito passa por outra criatura', () => {
    const { g, me, foe } = setup();
    slot(me, 5106);
    expect(feintOptions(g, me).some((o) => o.speed === 2)).toBe(true);
    g.poses[foe.id] = { x: 450 + 20 + 25, y: 600, a: 180 }; // no meio do caminho, fora da posição final
    const line = doFeint(g, me, opt(g, me, 'Rc2'));
    expect(line).toMatch(/falhou/);
  });

  it('Ambush tira 1 dado de defesa dos alvos na rodada', () => {
    const { g, me, foe } = setup();
    slot(me, 4506);
    doFeint(g, me, opt(g, me, 'Rc1'));
    expect(me.effects?.some((e) => e.uid === 4506)).toBe(true);
    g.phase = 'combate';
    g.poses[me.id] = { x: 450, y: 600, a: 0 };
    g.poses[foe.id] = { x: 450, y: 600 - 20 - 58, a: 180 };
    foe.agility = 3;
    const o = attackOptions(g, me).find((x) => x.kind === 'Melee');
    if (o) {
      const r = resolveAttack(g, me.id, o, () => 0.5);
      expect(r.hits[0].def.length).toBe(2);
    }
  });

  it('Exploit Weakness atravessa a Armadura uma vez', () => {
    const { g, me, foe } = setup();
    slot(me, 5505);
    doFeint(g, me, opt(g, me, 'Rc1'));
    g.phase = 'combate';
    g.poses[me.id] = { x: 450, y: 600, a: 0 };
    g.poses[foe.id] = { x: 450, y: 600 - 20 - 58, a: 180 };
    foe.agility = 0; foe.armor = 2; foe.health = 20;
    const o = attackOptions(g, me).find((x) => x.primary)!;
    const r = resolveAttack(g, me.id, o, () => 0);
    expect(r.hits[0].notes.join(' ')).toMatch(/Exploit Weakness/);
    expect(me.effects?.some((e) => e.uid === 5505)).toBe(false);
  });

  it('Finta grátis com Invisibility ativa ou Skulk depois de Alvo', () => {
    const { g, me } = setup();
    expect(freeFeintSource(g, me, { kind: 'bar', action: 'Target' })).toBeNull();
    const sk = slot(me, 5504);
    expect(freeFeintSource(g, me, { kind: 'bar', action: 'Target' })?.uid).toBe(5504);
    g.awaitingAction = me.id;
    playerAction(g, { kind: 'bar', action: 'Target', freeFeint: 'Rc1' });
    expect(me.tokens.target).toBe(true);
    expect(g.poses[me.id].x).toBeCloseTo(450 + 81, 0);
    expect(sk.disabled).toBe(true);
  });

  it('a IA faz a Finta para sair do arco de um inimigo que a ameaça', () => {
    const { g, me, foe } = setup();
    g.poses[foe.id] = { x: 450 - 100, y: 600 - 100, a: 180 }; // ele a tem no arco frontal, um pouco de lado
    me.attacks = []; // sem ataque: só quer sair do arco
    expect(aiFeint(g, me)?.side).toBe(1);
    g.poses[foe.id] = { x: 450, y: 200, a: 180 }; // longe: não vale a Exaustão
    expect(aiFeint(g, me)).toBeNull();
  });
});
