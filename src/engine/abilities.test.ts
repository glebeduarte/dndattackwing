import { describe, expect, it } from 'vitest';
import { afterManeuver, applyCritToHit, attackMods, creatureActions, doCreatureAction, modifyAttack, modifyDefense, staticBonus, type AttackCtx } from './abilities';
import { applyCrit } from './damage';
import type { Unit } from './opponent';

const unit = (over: Partial<Unit> = {}): Unit => ({
  id: 'x', side: 'ai', uid: 0, name: 'X', level: 5, attack: 3, agility: 2, health: 6, armor: 1, flyer: true, movement: {} as never,
  attacks: [], actions: [], upgrades: [], dmg: 0, crit: 0, alive: true, air: true, tokens: {}, alignment: 'Good', identifiers: [], ...over,
});
const ctx = (att: Unit, def: Unit, over: Partial<AttackCtx> = {}): AttackCtx => ({ att, def, range: 2, kind: 'Melee', weapon: 'Bite', primary: true, spell: false, breath: false, area: false, ...over });
const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };

describe('habilidades das criaturas', () => {
  it('Balagos: +1 dado contra quem tem menos cartas de dano', () => {
    expect(attackMods(ctx(unit({ uid: 101, dmg: 2 }), unit({ dmg: 1 }))).atkDice).toBe(1);
    expect(attackMods(ctx(unit({ uid: 101 }), unit({ dmg: 1 }))).atkDice).toBe(0);
  });
  it('Eshaedra: ataque e defesa a Alcance 3 ou 4', () => {
    expect(attackMods(ctx(unit({ uid: 103 }), unit(), { range: 3 })).atkDice).toBe(1);
    expect(attackMods(ctx(unit(), unit({ uid: 103 }), { range: 4 })).defDice).toBe(1);
  });
  it('Vuthala soma 1 acerto contra Dragão', () => {
    const m = attackMods(ctx(unit({ uid: 4501 }), unit({ identifiers: ['Dragon'] })));
    expect(modifyAttack(['blank'], m, () => 0)).toEqual(['blank', 'hit']);
  });
  it('Malebolge no solo e Zephrylos contra quem voa', () => {
    expect(attackMods(ctx(unit({ uid: 2401, air: false }), unit())).atkDice).toBe(2);
    expect(attackMods(ctx(unit({ uid: 5101 }), unit({ air: true }))).atkDice).toBe(2);
  });
  it('re-rolagem de branco e conversão de olho', () => {
    const m = attackMods(ctx(unit({ uid: 501 }), unit()));
    expect(modifyAttack(['blank', 'eye'], m, seq(0))).toEqual(['hit', 'eye']);
    const n = attackMods(ctx(unit({ uid: 3301 }), unit()));
    expect(modifyAttack(['eye', 'eye'], n, seq(0))).toEqual(['hit', 'eye']);
  });
  it('Dragonfly rola de novo 1 branco na defesa; Morblatt soma esquiva uma vez', () => {
    const m = attackMods(ctx(unit(), unit({ uid: 1701 })));
    expect(modifyDefense(['blank', 'blank'], m, seq(0)).faces).toEqual(['dodge', 'blank']);
    const mb = attackMods(ctx(unit({ alignment: 'Good' }), unit({ uid: 5401 })));
    expect(mb.addDodge).toBe(1);
    expect(mb.usesOnce).toBe(true);
    expect(attackMods(ctx(unit({ alignment: 'Good' }), unit({ uid: 5401, usedOnce: true }))).addDodge).toBe(0);
  });
  it('Claugiyliamatar só com o atacante no arco frontal', () => {
    expect(attackMods(ctx(unit(), unit({ uid: 401 }), { attInDefFront: true })).atkDice).toBe(-1);
    expect(attackMods(ctx(unit(), unit({ uid: 401 }))).atkDice).toBe(0);
  });
  it('Calamity: a Armadura não é atravessada', () => {
    expect(attackMods(ctx(unit(), unit({ uid: 201 }))).noPenetrate).toBe(true);
  });
  it('Rezmir tira exaustão com manobra branca; Irthosjach não ganha outra', () => {
    const r = unit({ uid: 1301, tokens: { exhausted: true } }); afterManeuver(r, 'w'); expect(r.tokens.exhausted).toBe(false);
    const i = unit({ uid: 5701, tokens: { exhausted: true } }); afterManeuver(i, 'r'); expect(i.tokens.exhausted).toBe(true);
  });
  it('Pacatus vira uma carta para cima e não ataca', () => {
    const p = unit({ uid: 2301 });
    applyCrit(p, { deck: ['stunned'] }, () => 0.9);
    expect(creatureActions(p).map((a) => a.id)).toEqual(['flip']);
    doCreatureAction(p, 'flip');
    expect(p.cards).toHaveLength(0);
    expect(p.noAttack).toBe(true);
  });
});

describe('melhorias passivas', () => {
  it('armas somam dados e armaduras convertem crítico', () => {
    expect(attackMods(ctx(unit({ upgradeUids: [303] }), unit())).atkDice).toBe(1);
    const m = attackMods(ctx(unit(), unit({ upgradeUids: [304] })));
    expect(applyCritToHit(1, 2, m)).toEqual({ hits: 2, crits: 1 });
  });
  it('defesa contra magia, sopro e área', () => {
    expect(attackMods(ctx(unit(), unit({ upgradeUids: [3309] }), { spell: true })).defDice).toBe(2);
    expect(attackMods(ctx(unit(), unit({ upgradeUids: [4110] }), { breath: true })).defDice).toBe(2);
  });
  it('Agilidade e Vida fixas', () => {
    expect(staticBonus([3509, 4508])).toEqual({ agility: 1, health: 1 });
  });
});

describe('habilidades das criaturas: segunda leva', () => {
  it('tropas numeradas usam a habilidade da carta 1', () => {
    expect(attackMods(ctx(unit({ uid: 505 }), unit())).rerollAtkBlanks).toBe(1);
    expect(attackMods(ctx(unit({ uid: 604 }), unit())).eyeToHit).toBe(1);
    expect(attackMods(ctx(unit({ uid: 1003, lastSpeed: 4 }), unit())).atkDice).toBe(1);
  });
  it("Grixom's Raiders: +1 dado só depois da Finta", () => {
    expect(attackMods(ctx(unit({ uid: 4803 }), unit())).atkDice).toBe(0);
    expect(attackMods(ctx(unit({ uid: 4803, feinted: true }), unit())).atkDice).toBe(1);
  });
  it('Othroden limita a 3 dados quem não é Negativo', () => {
    expect(attackMods(ctx(unit(), unit(), { nearOthroden: true })).maxAtkDice).toBe(3);
    expect(attackMods(ctx(unit({ element: 'Negative' }), unit(), { nearOthroden: true })).maxAtkDice).toBeUndefined();
  });
  it('Bastian e Barsh: +1 dado uma vez por combate', () => {
    expect(attackMods(ctx(unit({ uid: 4401 }), unit())).onceCombat).toBe('bastian');
    expect(attackMods(ctx(unit({ uid: 4401, onceCombat: true }), unit())).atkDice).toBe(0);
    expect(attackMods(ctx(unit({ uid: 4901 }), unit(), { spell: true })).atkDice).toBe(1);
    expect(attackMods(ctx(unit({ uid: 4901 }), unit())).atkDice).toBe(0);
  });
});
