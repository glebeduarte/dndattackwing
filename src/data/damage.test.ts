import { describe, expect, it } from 'vitest';
import { DAMAGE_CARDS, deckSize, shuffledDeck } from './damage';

describe('baralho de dano', () => {
  it('tem 33 cartas de 15 tipos', () => {
    expect(DAMAGE_CARDS).toHaveLength(15);
    expect(deckSize()).toBe(33);
    expect(shuffledDeck()).toHaveLength(33);
  });
  it('ampulhetas têm marcadores', () => {
    for (const c of DAMAGE_CARDS) if (c.kind === 'ampulheta') expect(c.tokens).toBeGreaterThan(0);
  });
});
