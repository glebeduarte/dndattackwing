// Resumo dos dados que a página inicial mostra. Fica num JSON pequeno para a capa
// abrir sem baixar o catálogo inteiro. Gere de novo com: npm run gen:home
import creaturesJson from './creatures.json';
import upgradesJson from './upgrades.json';
import { buildCatalog } from '../engine/engine';
import type { CreatureData, UpgradeData } from '../engine/types';
import { ADVENTURES, CAMPAIGNS } from './adventures';

export interface WaveSummary {
  wave: string;
  creatures: number;
  upgrades: number;
  names: string[];
  minis: { name: string; cost: number; alignment: string }[];
}

export function computeHomeStats() {
  const catalog = buildCatalog(creaturesJson as unknown as CreatureData[], upgradesJson as unknown as UpgradeData[]);
  const order = (w: string) => {
    if (w === 'Starter') return 0;
    if (w === 'Wave 0') return 0.5;
    const m = /^Wave (\d+)/.exec(w);
    return m ? Number(m[1]) : 999;
  };
  const map = new Map<string, WaveSummary>();
  const get = (w: string) => {
    let e = map.get(w);
    if (!e) { e = { wave: w, creatures: 0, upgrades: 0, names: [], minis: [] }; map.set(w, e); }
    return e;
  };
  for (const c of catalog.creatures) {
    const e = get(c.wave);
    if (!e.names.includes(c.name)) {
      e.names.push(c.name);
      if (e.minis.length < 3) e.minis.push({ name: c.name, cost: c.cost, alignment: c.alignment });
    }
  }
  for (const w of map.values()) w.creatures = w.names.length;
  for (const u of catalog.upgrades) get(u.wave).upgrades++;
  const waves = [...map.values()]
    .filter((w) => order(w.wave) < 999 && w.wave !== 'Wave 0')
    .sort((a, b) => order(a.wave) - order(b.wave))
    .map((w) => ({ ...w, names: w.names.slice(0, 4), more: w.names.length > 4 }));
  const op = [...map.keys()].filter((w) => w.startsWith('OP')).length;

  return {
    creatures: catalog.creatures.length,
    upgrades: catalog.upgrades.length,
    adventures: ADVENTURES.length,
    campaignChapters: ADVENTURES.filter((a) => a.campaign).length,
    portalAdventures: ADVENTURES.filter((a) => a.origin === 'portal').length,
    terrainSheets: ADVENTURES.filter((a) => a.tokenSheet).length,
    campaignTitles: CAMPAIGNS.map((c) => c.title),
    heroTiles: ADVENTURES.filter((a) => a.hero).slice(0, 4).map((a) => ({
      slug: a.slug, title: a.title, hero: a.hero!, heroPosition: a.heroPosition ?? null,
      players: a.players, points: a.sides.map((s) => s.points), playArea: a.playArea,
    })),
    waves,
    op,
  };
}
