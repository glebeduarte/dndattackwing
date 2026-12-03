import { writeFileSync } from 'node:fs';
import { computeHomeStats } from '../src/data/homeStatsCompute';

writeFileSync(new URL('../src/data/homeStats.json', import.meta.url), JSON.stringify(computeHomeStats(), null, 1) + '\n');
console.log('src/data/homeStats.json atualizado');
