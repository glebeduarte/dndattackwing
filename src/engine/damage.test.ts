import { describe, expect, it } from 'vitest';
import { adjustManeuvers, applyCrit, canAct, canAttack, deepWoundCheck, doCardAction, effAgility, effArmor, effAttack, endPhaseCards } from './damage';
import { availableManeuvers, chooseAction, type Maneuver, type Unit } from './opponent';

const unit = (over: Partial<Unit> = {}): Unit => ({
  id: 'u', side: 'ai', uid: 1, name: 'Teste', level: 5, attack: 4, agility: 2, health: 8, armor: 2, flyer: true,
  movement: { flight: { 1: ['w', 'w', 'g', 'w', 'w'], 2: ['w', 'w', 'g', 'w', 'w'], 3: [null, null, 'w', null, null] } } as never,
  attacks: [], actions: ['Dodge', 'Target'], upgrades: [], dmg: 0, crit: 0, alive: true, air: true, tokens: {}, ...over,
});
const deckOf = (...ids: string[]) => ({ deck: [...ids] });
const fixed = (v: number) => () => v; // 0 = acerto, 0.4 = crítico, 0.9 = branco

describe('cartas de dano', () => {
  it('crítico compra a carta e conta como crítico enquanto virada para cima', () => {
    const u = unit();
    applyCrit(u, deckOf('stunned'), fixed(0.9));
    expect(u.crit).toBe(1);
    expect(u.cards?.[0].tokens).toBe(2);
    expect(canAttack(u)).toBe(false);
  });
  it('Dano dobrado: 1 dano normal a mais e a carta vira', () => {
    const u = unit();
    applyCrit(u, deckOf('double-damage'), fixed(0.9));
    expect(u.dmg + u.crit).toBe(2);
    expect(u.cards).toHaveLength(0);
  });
  it('Despedaçado reduz a Armadura; Fatigado dá exaustão', () => {
    const u = unit();
    applyCrit(u, deckOf('shattered', 'fatigued'), fixed(0.9));
    applyCrit(u, { deck: ['fatigued'] }, fixed(0.9));
    expect(effArmor(u)).toBe(1);
    expect(u.tokens.exhausted).toBe(true);
  });
  it('Esmagado com crítico compra outra carta', () => {
    const u = unit();
    const h = deckOf('crushed', 'dazed');
    applyCrit(u, h, fixed(0.4));
    expect(u.dmg + u.crit).toBe(2);
    expect(canAct(u)).toBe(false);
    expect(chooseAction(u, true)).toBeNull();
  });
  it('Debilitado, Jarretado e Em pânico reduzem ataque e agilidade', () => {
    const u = unit();
    applyCrit(u, deckOf('debilitated', 'hamstrung', 'panicked'), fixed(0.9));
    applyCrit(u, { deck: ['hamstrung'] }, fixed(0.9));
    applyCrit(u, { deck: ['panicked'] }, fixed(0.9));
    expect(effAttack(u)).toBe(2);
    expect(effAgility(u)).toBe(0);
  });
  it('Cambaleante limita a velocidade e Aleijado deixa as curvas vermelhas', () => {
    const u = unit();
    applyCrit(u, deckOf('staggered'), fixed(0.9));
    expect(availableManeuvers(u).every((m) => m.speed <= 1)).toBe(true);
    const m: Maneuver[] = [{ speed: 2, col: 0, color: 'w', grid: 'flight' }, { speed: 2, col: 2, color: 'g', grid: 'flight' }];
    const v = unit(); applyCrit(v, deckOf('crippled'), fixed(0.9));
    expect(adjustManeuvers(v, m).map((x) => x.color)).toEqual(['r', 'g']);
  });
  it('ação da carta: rolar para virar e Em pânico impede o ataque', () => {
    const u = unit();
    applyCrit(u, deckOf('subdued'), fixed(0.9));
    expect(chooseAction(u, true)).toBeNull();
    expect(doCardAction(u, u.cards![0].key, fixed(0))).toMatch(/virou/);
    expect(u.cards).toHaveLength(0);
    expect(u.dmg).toBe(1);
    applyCrit(u, deckOf('panicked'), fixed(0.9));
    doCardAction(u, u.cards![0].key, fixed(0.9));
    expect(canAttack(u)).toBe(false);
    endPhaseCards(u);
    expect(canAttack(u)).toBe(true);
  });
  it('ampulhetas saem na fase final e a carta vira sem a última', () => {
    const u = unit();
    applyCrit(u, deckOf('stunned'), fixed(0.9));
    endPhaseCards(u);
    expect(canAttack(u)).toBe(false);
    endPhaseCards(u);
    expect(canAttack(u)).toBe(true);
    expect(u.crit).toBe(0);
    expect(u.dmg).toBe(1);
  });
  it('Ferida profunda causa dano com acerto no início do combate', () => {
    const u = unit();
    applyCrit(u, deckOf('deep-wound'), fixed(0.9));
    deepWoundCheck(u, fixed(0));
    expect(u.dmg).toBe(1);
  });
  it('baralho vazio é embaralhado de novo', () => {
    const u = unit();
    const h: { deck?: string[] } = { deck: [] };
    applyCrit(u, h, Math.random);
    expect(h.deck!.length).toBe(32);
  });
});
