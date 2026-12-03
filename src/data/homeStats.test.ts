import { describe, expect, it } from 'vitest';
import stats from './homeStats.json';
import { computeHomeStats } from './homeStatsCompute';

describe('resumo da página inicial', () => {
  it('está em dia com o catálogo e as aventuras (rode npm run gen:home se falhar)', () => {
    expect(stats).toEqual(JSON.parse(JSON.stringify(computeHomeStats())));
  });
});
