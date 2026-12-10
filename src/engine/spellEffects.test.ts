import { describe, expect, it } from 'vitest';
import creatures from '../data/creatures.json';
import upgrades from '../data/upgrades.json';
import { buildCatalog, Legion } from './engine';
import type { CreatureData, UpgradeData } from './types';
import { attackOptions, dtSlot, endRound, isFrozen, newGame, plannable, resolveAttack, startPlanning, type Game } from './match';
import { availableManeuvers, parseSpecial, type Unit } from './opponent';
import { effArmor } from './damage';

const catalog = buildCatalog(creatures as unknown as CreatureData[], upgrades as unknown as UpgradeData[]);
const legion = (...uids: number[]) => { const l = new Legion(); for (const u of uids) l.addCreature(catalog.creatureByUid.get(u)!); return l; };
const spell = (u: Unit, uid: number) => {
  const s = parseSpecial(catalog.upgradeByUid.get(uid) as never)!;
  u.specials = [...(u.specials ?? []), s];
  u.upgradeUids = [...(u.upgradeUids ?? []), uid];
  u.tokens = { target: true, concentrate: true };
  return s;
};
/** Balagos (101) contra Jarl Hörn (301) à frente, a Alcance 1. Dados sempre acertam; o alvo não tem Agilidade. */
function duel(): { g: Game; me: Unit; foe: Unit } {
  const g = newGame(legion(101), legion(301), () => 0.3);
  const me = g.units.find((u) => u.side === 'me')!, foe = g.units.find((u) => u.side === 'ai')!;
  g.phase = 'combate';
  me.air = false;
  g.poses[me.id] = { x: 450, y: 450, a: 0 };
  g.poses[foe.id] = { x: 450, y: 450 - 38 - 20 - 20, a: 180 };
  foe.agility = 0; foe.health = 20;
  return { g, me, foe };
}
const opt = (g: Game, u: Unit, label: string) => attackOptions(g, u).find((o) => o.label === label)!;

describe('efeitos das magias de ataque', () => {
  it('Ray of Enfeeblement: no lugar do dano, −3 dados no corpo a corpo (mínimo 1)', () => {
    const { g, me, foe } = duel();
    spell(me, 120);
    const rep = resolveAttack(g, me.id, opt(g, me, 'Ray of Enfeeblement'), () => 0);
    expect(rep.hits[0].normal + rep.hits[0].crit).toBe(0);
    expect(foe.dmg + foe.crit).toBe(0);
    expect(foe.effects?.some((e) => e.uid === 120)).toBe(true);
    const bite = attackOptions(g, foe).find((o) => o.kind === 'Melee');
    if (bite) {
      const r2 = resolveAttack(g, foe.id, bite, () => 0.99);
      expect(r2.hits[0].atk.length).toBe(Math.max(1, foe.attack - 3));
    }
  });

  it('Sleep: dorme, não planeja nem rola defesa, e acorda com o primeiro dano (a carta é descartada)', () => {
    const { g, me, foe } = duel();
    const s = spell(me, 5007);
    resolveAttack(g, me.id, opt(g, me, 'Sleep'), () => 0);
    expect(isFrozen(g, foe)).toBe(true);
    const bite = opt(g, me, 'Bite');
    const r = resolveAttack(g, me.id, bite, () => 0);
    expect(r.hits[0].def.length).toBe(0);
    expect(isFrozen(g, foe)).toBe(false);
    expect(me.specials!.find((q) => q.uid === s.uid)!.spent).toBe(true);
  });

  it('Shatter quebra uma ficha de Armadura', () => {
    const { g, me, foe } = duel();
    spell(me, 2907);
    const before = effArmor(foe);
    resolveAttack(g, me.id, opt(g, me, 'Shatter'), () => 0.5);
    expect(effArmor(foe)).toBe(Math.max(0, before - 1));
  });

  it('Ice Storm deixa a ficha na mesa e ataca na Fase Final por 2 rodadas', () => {
    const { g, me, foe } = duel();
    spell(me, 407);
    resolveAttack(g, me.id, opt(g, me, 'Ice Storm'), () => 0);
    expect(g.zones?.length).toBe(1);
    endRound(g, () => 0);
    const after1 = foe.dmg + foe.crit;
    expect(after1).toBeGreaterThan(0);
    expect(g.zones?.length).toBe(1);
    g.phase = 'combate';
    endRound(g, () => 0);
    expect(foe.dmg + foe.crit).toBeGreaterThan(after1);
    expect(g.zones?.length ?? 0).toBe(0);
  });

  it('Entangle limita a manobra a velocidade 1 para quem está no solo', () => {
    const { g, me, foe } = duel();
    spell(me, 1707);
    resolveAttack(g, me.id, opt(g, me, 'Entangle'), () => 0.5);
    startPlanning(g, () => 0.5);
    expect(availableManeuvers(foe).every((m) => Math.abs(m.speed) <= 1)).toBe(true);
  });

  it('Command: o jogador escolhe a manobra da criatura da IA', () => {
    const { g, me, foe } = duel();
    spell(me, 125);
    resolveAttack(g, me.id, opt(g, me, 'Command'), () => 0.5);
    startPlanning(g, () => 0.5);
    expect(plannable(g).map((u) => u.id)).toContain(foe.id);
  });
});

describe('magias reativas e passivas', () => {
  const slot = (u: Unit, uid: number) => { const c = catalog.upgradeByUid.get(uid)!; const s = dtSlot(uid, c.name, c as never); u.specials = [...(u.specials ?? []), s]; u.upgradeUids = [...(u.upgradeUids ?? []), uid]; return s; };

  it('Counterspell anula a magia do inimigo, gasta o custo e descarta a carta', () => {
    const { g, me, foe } = duel();
    const s = spell(me, 1605);
    const cs = slot(foe, 2307);
    const rep = resolveAttack(g, me.id, opt(g, me, 'Eldritch Blast'), () => 0);
    expect(foe.dmg + foe.crit).toBe(0);
    expect(rep.hits[0].effect).toMatch(/Counterspell/);
    expect(cs.spent).toBe(true);
    expect(me.tokens.target).toBe(false);
    expect(me.specials!.find((q) => q.uid === s.uid)).toBeTruthy();
  });

  it('Hellish Rebuke revida com 3 dados depois de sofrer dano', () => {
    const { g, me, foe } = duel();
    foe.tokens = { target: true };
    const hr = slot(foe, 1308);
    const before = me.dmg + me.crit;
    const rep = resolveAttack(g, me.id, opt(g, me, 'Bite'), () => 0);
    expect(rep.hits[0].notes.join(' ')).toMatch(/Hellish Rebuke/);
    expect(hr.disabled).toBe(true);
    expect(foe.tokens.target).toBe(false);
    expect(me.dmg + me.crit).toBeGreaterThanOrEqual(before);
  });

  it('War Caster: +1 dado na magia e a carta fica desativada', () => {
    const { g, me } = duel();
    spell(me, 1605);
    const wc = slot(me, 5108);
    const o = opt(g, me, 'Eldritch Blast');
    const rep = resolveAttack(g, me.id, o, () => 0.99, { warCaster: true });
    expect(rep.hits[0].atk.length).toBe(o.dice + 1);
    expect(wc.disabled).toBe(true);
  });

  it('War Caster deixa lançar sem a ficha de Alvo', () => {
    const { g, me } = duel();
    spell(me, 1605);
    me.tokens = {};
    expect(attackOptions(g, me).some((o) => o.label === 'Eldritch Blast')).toBe(false);
    const wc = slot(me, 5108);
    const o = opt(g, me, 'Eldritch Blast');
    resolveAttack(g, me.id, o, () => 0.5);
    expect(wc.disabled).toBe(true);
  });

  it('Finger of Death rola dados iguais à Vida inicial do alvo e ignora Armadura', () => {
    const { g, me, foe } = duel();
    spell(me, 5408);
    const o = opt(g, me, 'Finger of Death');
    expect(o.dice).toBe(foe.health);
    expect(o.penetrates).toBe(true);
  });

  it('Power Word Kill tira da mesa quem recebe dano letal', () => {
    const { g, me, foe } = duel();
    spell(me, 3810);
    foe.health = 2;
    resolveAttack(g, me.id, opt(g, me, 'Power Word Kill'), () => 0.5);
    expect(foe.alive).toBe(false);
  });

  it('Magic Stone só aparece no solo', () => {
    const { g, me } = duel();
    spell(me, 4207);
    expect(attackOptions(g, me).some((o) => o.label === 'Magic Stone')).toBe(true);
    me.air = true;
    expect(attackOptions(g, me).some((o) => o.label === 'Magic Stone')).toBe(false);
  });

  it('Spell Sniper estende o alcance da magia e se desativa', () => {
    const { g, me, foe } = duel();
    spell(me, 3810); // Alcance 1-2
    g.poses[foe.id] = { x: 450, y: 450 - 38 - 20 - 20 - 170, a: 180 };
    expect(attackOptions(g, me).some((o) => o.label === 'Power Word Kill')).toBe(false);
    const sn = slot(me, 5110);
    const o = attackOptions(g, me).find((x) => x.label === 'Power Word Kill');
    expect(o?.sniper).toBe(true);
    resolveAttack(g, me.id, o!, () => 0.5);
    expect(sn.disabled).toBe(true);
  });

  it('Freedom of Movement impede efeitos de magia inimiga', () => {
    const { g, me, foe } = duel();
    spell(me, 120);
    foe.effects = [{ uid: 3207, name: 'Freedom of Movement', src: foe.id, left: 2 }];
    resolveAttack(g, me.id, opt(g, me, 'Ray of Enfeeblement'), () => 0);
    expect(foe.effects.some((e) => e.uid === 120)).toBe(false);
  });
});
