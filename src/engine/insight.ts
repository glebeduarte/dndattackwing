// Leitura tática das cartas: o que cada habilidade pede, quando ela rende e como as cartas da legião
// se ajudam ou se atrapalham. Tudo sai do texto das cartas (em inglês) e dos números delas.

import type { Creature, Legion, Upgrade } from './engine';
import creaturesRaw from '../data/creatures.json';
import { tt } from '../i18n/t';

export interface CardInsight {
  key: string;
  uid: number;
  name: string;
  role: string;
  share: number; // % dos pontos da legião
  efficiency: string;
  uses: string[]; // como e quando usar cada habilidade
  warnings: string[];
}
export interface Insight {
  cards: CardInsight[];
  combos: string[]; // cartas que se ajudam
  conflicts: string[]; // cartas que se atrapalham ou não têm com quem funcionar
  opportunities: string[]; // momentos da partida em que a legião rende mais
  synergyScore: number;
  efficiencyScore: number;
}

const TOKEN_PT: Record<string, string> = { Target: tt("Alvo"), Concentrate: tt("Concentração"), Charge: tt("Investida"), Dodge: tt("Esquiva"), Feint: tt("Finta") };

interface Read {
  needs: string[];
  dts: number;
  disables: boolean;
  discards: boolean;
  once: boolean;
  attack: boolean;
  action: boolean;
  area: string | null;
  areaRange: number | null;
  penetrates: boolean;
  ranges: number[]; // alcances em que a habilidade liga (condição)
  flank: boolean; // precisa estar fora do arco frontal do alvo
  faceToFace: boolean;
  friendly: { what: string; range: number | null; lower: boolean } | null;
  heal: boolean;
  defense: boolean;
  attackBoost: boolean;
  maneuver: string | null;
  needsSoldiers: boolean;
  refs: string[]; // nomes de outras cartas citadas ("your Acid Breath")
  wounded: boolean; // liga contra quem está ferido ou com menos cartas de dano
  melee: boolean;
  ranged: boolean;
  ignoresCover: boolean;
  requires: string | null; // outra melhoria exigida para usar
}

const READ_CACHE = new Map<string, Read>();
export function readText(raw: string): Read {
  const hit = READ_CACHE.get(raw ?? '');
  if (hit) return hit;
  const out = readTextRaw(raw);
  READ_CACHE.set(raw ?? '', out);
  return out;
}
function readTextRaw(raw: string): Read {
  const t = (raw ?? '').replace(/\s+/g, ' ');
  const needs = [...t.matchAll(/spend (?:your|a|1) (Target|Concentrate|Charge|Dodge|Feint) Token/gi)].map((m) => cap(m[1]));
  if (/after (?:you )?perform(?:ing)? a Feint/i.test(t)) needs.push('Feint');
  const ranges: number[] = [];
  for (const m of t.matchAll(/(?:whenever|while|when|if)[^.]*?at Range (\d)(?:\s*(?:-|or|to)\s*(\d))?/gi)) {
    const a = Number(m[1]), b = Number(m[2] ?? m[1]);
    for (let r = a; r <= b; r++) ranges.push(r);
  }
  const fr = /friendly (Troops?|Creatures?|Dragons?|Good Creatures?|Evil Creatures?|[A-Z][a-z]+ Creatures?)[^.]*?(?:within |at )?Range (?:1 ?- ?)?(\d)/i.exec(t)
    ?? /(?:target|choose) 1 friendly (Creature|Troop|Dragon)/i.exec(t);
  const area = /Range (\d) (Line|Cone|Burst)/i.exec(t);
  const dtsM = /place (\d) \[DT\]/i.exec(t);
  const maneuver = /"(\d)"(?: or "(\d)")? Maneuver/i.exec(t)?.[0] ?? (/Red (?:Flight )?Maneuvers?/i.test(t) ? 'vermelhas' : /Charge Token|\[Straight\] Template/i.test(t) ? 'investida' : null);
  return {
    needs: [...new Set(needs)],
    dts: dtsM ? Number(dtsM[1]) : 0,
    disables: /disable this Upgrade/i.test(t),
    discards: /discard this (?:Upgrade|card)/i.test(t),
    once: /once per game/i.test(t),
    attack: /\*Attack:\*/i.test(t),
    action: /\*Action:\*/i.test(t),
    area: area ? area[2] : null,
    areaRange: area ? Number(area[1]) : null,
    penetrates: /penetrates Armor/i.test(t),
    ranges: [...new Set(ranges)],
    flank: /does not have you in its forward arc|in (?:its|their) rear arc/i.test(t),
    faceToFace: /(?<!not )has you in its forward arc/i.test(t),
    friendly: fr ? { what: fr[1], range: fr[2] ? Number(fr[2]) : null, lower: /lower Level/i.test(t) } : null,
    heal: /remove (?:up to )?\d* ?(?:of your )?(?:face (?:down|up) )?Damage Cards?|flip 1 of your face up Damage/i.test(t),
    defense: /(?:roll|rolls) \+\d defense di(?:e|ce)|when(?:ever)? you are defending|cancel 1 point of|cannot be penetrated/i.test(t),
    ignoresCover: /do not roll bonus defense dice|nor do they receive the Defensive Combat Bonus/i.test(t),
    requires: /You must have an? ([A-Z][\w']*(?: [A-Z][\w']*)*) Upgrade/.exec(t)?.[1] ?? null,
    attackBoost: /\+\d attack di(?:e|ce)|re-roll|convert/i.test(t),
    maneuver,
    needsSoldiers: /Soldiers?/.test(t),
    refs: [...t.matchAll(/your ([A-Z][a-z]+ (?:Breath|Touch|Shield|Mount))/g)].map((m) => m[1]),
    wounded: /fewer Damage Cards|damaged|face up Damage Card/i.test(t) && /attack/i.test(t),
    melee: /Melee/i.test(t),
    ranged: /Ranged/i.test(t),
  };
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1).toLowerCase();
const AREA_PT: Record<string, string> = { Line: tt("numa linha"), Cone: tt("num cone"), Burst: tt("numa explosão") };

/** Uma frase de uso: o que a carta pede, quanto custa usar e quando vale. */
function howTo(name: string, r: Read, c: Creature): string | null {
  const parts: string[] = [];
  if (r.area) parts.push(tt("atinge todos {0} de alcance {1}: espere o turno em que pegar 2 ou mais inimigos", AREA_PT[r.area] ?? r.area, r.areaRange));
  else if (r.attack) parts.push(tt("ataque especial no lugar do ataque normal"));
  else if (r.action) parts.push(tt("gasta a ação da criatura"));
  if (r.needs.length) parts.push(tt("exige ficha de {0}, então faça essa ação no turno anterior", r.needs.map((n) => TOKEN_PT[n] ?? n).join(tt(' e '))));
  if (r.ranges.length) {
    const lo = Math.min(...r.ranges), hi = Math.max(...r.ranges);
    parts.push(lo >= 3 ? tt("liga a alcance {0}: mantenha distância e não entre no corpo a corpo", lo === hi ? lo : `${lo} a ${hi}`) : hi <= 1 ? tt("liga a alcance 1: entre colado no alvo") : tt("liga a alcance {0} a {1}", lo, hi));
  }
  if (r.flank) parts.push(tt("pede que você esteja fora do arco frontal do alvo: use manobras de curva e ative depois dele"));
  if (r.faceToFace) parts.push(tt("só funciona com você no arco frontal do alvo"));
  if (r.ignoresCover) parts.push(tt("anula o bônus de defesa do alvo a alcance 4 e atrás de obstáculos ou criaturas: atire de longe e por trás da cobertura"));
  if (r.penetrates) parts.push(tt("penetra armadura, então guarde para alvos de Armadura 2 ou mais"));
  if (r.wounded) parts.push(tt("rende mais contra alvos já feridos: use para terminar quem apanhou na rodada"));
  if (r.heal) parts.push(tt("cura: use quando a criatura tiver 2 ou mais cartas de dano e não houver alvo bom"));
  if (r.maneuver === 'vermelhas') parts.push(tt("mexe nas manobras vermelhas: planeje curvas fechadas sem medo de Exaustão"));
  else if (r.maneuver === 'investida') parts.push(tt("depende da Investida: alinhe a criatura com o alvo um turno antes"));
  else if (r.maneuver) parts.push(tt("liga depois de manobra {0}: planeje a velocidade certa no disco", r.maneuver.replace(/ Maneuver/i, '')));
  if (r.friendly) parts.push(tt("apoia aliados{0}{1}: mantenha a formação fechada", r.friendly.lower ? tt(" de nível menor") : '', r.friendly.range ? tt(" até alcance {0}", r.friendly.range) : ''));
  if (r.discards || r.once) parts.push(tt("uso único: guarde para o momento que decide a partida"));
  else if (r.dts) parts.push(tt("depois fica {0} rodada(s) recarregando", r.dts));
  else if (r.disables) parts.push(tt("desativa depois de usar; precisa de uma ação para voltar"));
  if (r.defense && !r.attack) parts.push(tt("reforça a defesa: coloque esta criatura na linha de frente"));
  else if (r.attackBoost && !r.attack && !parts.length) parts.push(tt("melhora os dados de ataque{0}", r.melee ? tt(" no corpo a corpo") : r.ranged ? tt(" à distância") : ''));
  if (!parts.length) return null;
  return `${name}: ${parts.join('; ')}.`;
}

// Base de comparação: quanto cada criatura do catálogo entrega por ponto, sem melhorias.
const ATK = 0.5, DEF = 0.375;
const rawValue = (a: number, ag: number, h: number, ar: number) => a * ATK * 3 + h * (1 + ag * DEF) + ar * 1.5;
const MEDIAN = (() => {
  const list = (Array.isArray(creaturesRaw) ? creaturesRaw : Object.values(creaturesRaw)) as any[];
  const r = list.filter((x) => x.cost > 0).map((x) => rawValue(x.attack, x.agility, x.health, x.armor) / x.cost).sort((a, b) => a - b);
  return r[Math.floor(r.length / 2)] || 1;
})();

function role(c: Creature): string {
  const r = c.data.primary_attacks ?? [];
  const ranged = r.some((a: any) => a.type === 'Ranged');
  const maxR = Math.max(0, ...r.map((a: any) => Number(a.range) || 0));
  if (c.identifiers.includes('Troop')) return tt("Tropa: segura terreno e bloqueia");
  if (c.agility + c.baseArmorWithUpgrades() >= 4 && c.attack <= 3) return tt("Defensor: aguenta pancada na frente");
  if (ranged && maxR >= 3) return tt("Atirador: castiga de longe");
  if (c.attack >= 5) return tt("Golpe pesado: elimina alvos grandes");
  if (c.level >= 10) return tt("Peça central da legião");
  return tt("Apoio e flanco");
}

export function buildInsight(l: Legion): Insight {
  const cs = l.creatures;
  const total = l.totalCost() || 1;
  const combos: string[] = [];
  const conflicts: string[] = [];
  const opportunities: string[] = [];
  const cards: CardInsight[] = [];
  let syn = 50;
  let effSum = 0;

  const all = cs.flatMap((c) => [
    ...(c.data.special ? [{ c, u: null as Upgrade | null, name: c.name, r: readText(c.data.special) }] : []),
    ...c.equippedUpgrades().map((u) => ({ c, u, name: u.name, r: readText(u.data.text) })),
  ]);
  const prefClose = new Set<string>(), prefFar = new Set<string>();

  for (const c of cs) {
    const mine = all.filter((x) => x.c === c);
    const uses = mine.map((x) => howTo(x.name, x.r, c)).filter(Boolean) as string[];
    const warnings: string[] = [];
    const ratio = rawValue(c.attack, c.agility, c.health, c.baseArmorWithUpgrades()) / Math.max(1, c.cost) / MEDIAN;
    effSum += Math.min(1.6, ratio) * c.totalCost(l);
    const pct = Math.round((ratio - 1) * 100);
    const upCost = c.upgradesCost(l);
    const efficiency = `${pct >= 8 ? tt("Entrega {0}% acima da média por ponto", pct) : pct <= -8 ? tt("Entrega {0}% abaixo da média por ponto; o valor dela está na habilidade", -pct) : tt("Rende o esperado para o custo")}${upCost ? tt("; {0} pts em melhorias ({1}% do custo dela)", upCost, Math.round((upCost / c.totalCost(l)) * 100)) : ''}.`;

    // Fichas de ação disputadas na mesma criatura
    const byToken = new Map<string, string[]>();
    for (const x of mine) for (const n of x.r.needs) byToken.set(n, [...(byToken.get(n) ?? []), x.name]);
    for (const [tk, names] of byToken) {
      if (!c.actions.includes(tk) && tk !== 'Charge') { warnings.push(tt("{0} pede ficha de {1}, e {2} não tem essa ação.", names.join(tt(' e ')), TOKEN_PT[tk] ?? tk, c.name)); syn -= 10; }
      else if (names.length > 1) { warnings.push(tt("{0} disputam a mesma ficha de {1}: só dá para usar um por rodada.", names.join(tt(' e ')), TOKEN_PT[tk] ?? tk)); syn -= 4; }
    }
    // Vários ataques especiais na mesma criatura
    const atks = mine.filter((x) => x.r.attack);
    if (atks.length >= 2) {
      const ar = atks.filter((x) => x.r.area).map((x) => x.name), single = atks.filter((x) => !x.r.area).map((x) => x.name);
      const free = atks.filter((x) => !x.r.dts && !x.r.disables && !x.r.discards).map((x) => x.name);
      const timed = atks.filter((x) => !free.includes(x.name)).map((x) => x.name);
      warnings.push(tt("{0} ocupam o mesmo ataque da rodada.{1}", atks.map((x) => x.name).join(', '), free.length && timed.length ? tt(" {0} serve como ataque de todo turno; {1} entra quando a situação pedir e depois recarrega.", free.join(tt(' e ')), timed.join(tt(' e '))) : ar.length && single.length ? tt(" Alterne: {0} contra grupos, {1} contra um alvo só, enquanto o outro recarrega.", ar.join('/'), single.join('/')) : tt(" Alterne um enquanto o outro recarrega.")));
      if (atks.every((x) => x.r.dts || x.r.disables)) { syn += 4; combos.push(tt("{0} revezando {1}: sempre há um ataque especial pronto.", c.name, atks.map((x) => x.name).join(tt(' e ')))); }
    }
    // Melhoria que exige outra
    for (const x of mine) if (x.r.requires && !c.equippedUpgrades().some((u) => u !== x.u && (u.name.includes(x.r.requires!) || u.classtype?.includes(x.r.requires!)))) {
      warnings.push(tt("{0} só funciona com uma melhoria {1}, que {2} não tem: hoje são pontos parados.", x.name, x.r.requires, c.name)); syn -= 10;
    }
    // Referências a cartas que não estão equipadas
    for (const x of mine) for (const ref of x.r.refs) {
      const ok = c.equippedUpgrades().some((u) => u.name.includes(ref)) || c.data.primary_attacks?.some((a: any) => ref.includes(a.description));
      if (!ok) { warnings.push(tt("{0} depende de {1}, que {2} não tem.", x.name, ref, c.name)); syn -= 8; }
      else if (x.u) { combos.push(tt("{0} completa {1} em {2}: use os dois na mesma rodada.", x.name, ref, c.name)); syn += 6; }
    }
    // Faixa de alcance preferida
    const rs = mine.flatMap((x) => x.r.ranges);
    const maxR = Math.max(0, ...(c.data.primary_attacks ?? []).map((a: any) => Number(a.range) || 0));
    if (rs.some((r) => r >= 3) || (maxR >= 3 && c.data.primary_attacks?.every((a: any) => a.type === 'Ranged'))) prefFar.add(c.name);
    else if (rs.some((r) => r <= 1) || mine.some((x) => x.r.flank) || maxR <= 1) prefClose.add(c.name);
    // Ficha exigida e penetração contra armadura: oportunidade

    if (mine.some((x) => x.r.flank) && c.agility >= 2) combos.push(tt("{0} tem Agilidade {1} e habilidade de flanco: ela aguenta ficar exposta enquanto contorna o alvo.", c.name, c.agility));

    cards.push({ key: String(c.key), uid: c.uid, name: c.name, role: role(c), share: Math.round((c.totalCost(l) / total) * 100), efficiency, uses, warnings });
  }

  // Auras e efeitos em aliados: quem recebe
  for (const x of all) {
    const f = x.r.friendly;
    if (!f) continue;
    const w = f.what.toLowerCase();
    const others = cs.filter((o) => o !== x.c && (!f.lower || o.level < x.c.level) &&
      (w.startsWith('troop') ? o.identifiers.includes('Troop') : w.startsWith('dragon') ? o.identifiers.includes('Dragon') : w.startsWith('good') ? o.alignment === 'Good' : w.startsWith('evil') ? o.alignment === 'Evil' : true));
    if (!others.length) { conflicts.push(tt("{0} ({1}) ajuda aliados{2}{3}, e a legião não tem nenhum.", x.name, x.c.name, f.lower ? tt(" de nível menor") : '', w.startsWith('creature') ? '' : tt(" do tipo {0}", f.what))); syn -= 10; }
    else { combos.push(`${x.name} (${x.c.name}) fortalece ${others.slice(0, 4).map((o) => o.name).join(', ')}${f.range ? tt(": mantenha-os a alcance {0}", f.range) : ''}.`); syn += 6 + Math.min(6, others.length * 2); }
  }
  // Soldados, nomes e identificadores exigidos
  for (const x of all) if (x.r.needsSoldiers && !x.c.identifiers.includes('Troop')) { conflicts.push(tt("{0} pede Soldados em formação, e {1} não é tropa.", x.name, x.c.name)); syn -= 8; }

  // Plano de distância da legião
  if (prefFar.size && prefClose.size) {
    combos.push(tt("Dois planos de distância: {0} rendem de longe e {1} de perto. Avance em escada, com os de perto na frente servindo de escudo.", [...prefFar].join(', '), [...prefClose].join(', ')));
    syn += 2;
  } else if (prefFar.size >= 2) { combos.push(tt("{0} querem distância: andem juntos e recuem quando o adversário fechar.", [...prefFar].join(', '))); syn += 5; }
  else if (prefClose.size >= 2) { combos.push(tt("{0} querem combate de perto: entrem no mesmo alvo na mesma rodada.", [...prefClose].join(', '))); syn += 5; }

  // Alinhamento e elemento comuns
  const el = cs.map((c) => c.element).filter(Boolean);
  const top = el.sort((a, b) => el.filter((v) => v === b).length - el.filter((v) => v === a).length)[0];
  if (top && el.filter((v) => v === top).length >= 2) combos.push(tt("{0} criaturas de {1}: o adversário que tiver resistência a {2} anula parte da legião; tenha um ataque de outro elemento de reserva.", el.filter((v) => v === top).length, top, top));

  // Concentração de pontos
  const big = cards.slice().sort((a, b) => b.share - a.share)[0];
  if (big && cs.length > 1 && big.share >= 55) opportunities.push(tt("{0} concentra {1}% dos pontos. O adversário vai mirar nela: entre com as outras antes e só exponha a peça central quando ela puder atacar primeiro.", big.name, big.share));
  const pen = cs.filter((c) => all.some((x) => x.c === c && x.r.penetrates));
  if (pen.length) opportunities.push(tt("{0} {1} ataque que penetra armadura: concentre esses ataques na criatura de Armadura mais alta do adversário e use o ataque normal nas outras.", pen.map((c) => c.name).join(', '), pen.length > 1 ? tt("têm") : tt('tem')));
  const heals = all.filter((x) => x.r.heal);
  if (heals.length) opportunities.push(tt("Com {0}, a legião ganha partidas longas: troque dano no começo e cure nas rodadas em que não houver alvo bom.", heals.map((x) => x.name).join(', ')));
  const areas = all.filter((x) => x.r.area);
  if (areas.length) opportunities.push(tt("Ataques em área ({0}) rendem contra enxames e tropas: se o adversário vier em formação fechada, guarde-os para o turno do contato.", areas.map((x) => x.name).join(', ')));
  const cheap = cs.filter((c) => c.level <= 4);
  if (cheap.length && cs.some((c) => c.level >= 10)) opportunities.push(tt("{0} movem cedo: use-as para bloquear o caminho e forçar o adversário a revelar a manobra antes das suas peças grandes.", cheap.map((c) => c.name).join(', ')));
  if (cs.every((c) => c.flyer)) opportunities.push(tt("Todas voam: em cenários com obstáculos e objetivos no solo você passa por cima, mas não segura objetivos que exigem estar no solo."));

  const effScore = Math.max(0, Math.min(100, Math.round((effSum / total) * 70)));
  return { cards, combos: [...new Set(combos)], conflicts: [...new Set([...conflicts, ...cards.flatMap((c) => c.warnings)])], opportunities: [...new Set(opportunities)], synergyScore: Math.max(0, Math.min(100, Math.round(syn))), efficiencyScore: effScore };
}
