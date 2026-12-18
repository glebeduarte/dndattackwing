import { destroyedPoints, winner, type Game } from '../engine/match';
import { adventureBySlug } from '../data/adventures';
import { tt } from '../i18n/t';
import type { MatchRecord, MatchResult } from './sync';

/** Resultado do ponto de vista do jogador. */
export function matchResult(g: Game): Exclude<MatchResult, 'abandonada'> {
  const r = g.sc?.result;
  if (r) return r.win === 'me' ? 'vitoria' : r.win === 'ai' ? 'derrota' : 'empate';
  const me = g.units.some((u) => u.side === 'me' && u.alive);
  const ai = g.units.some((u) => u.side === 'ai' && u.alive);
  if (me && !ai) return 'vitoria';
  if (ai && !me) return 'derrota';
  return 'empate';
}

/** Monta o registro do histórico de uma partida terminada ou abandonada. */
export function buildMatchRecord(g: Game, costs: Record<string, number>, abandoned = false, now = new Date()): MatchRecord {
  const meta = g.meta;
  const pts = destroyedPoints(g, costs);
  const adv = g.sc ? adventureBySlug(g.sc.slug) : undefined;
  const result: MatchResult = abandoned ? 'abandonada' : matchResult(g);
  const end = abandoned ? tt("Partida abandonada na rodada {0}.", g.round) : winner(g);
  const summary = adv ? `${adv.title}: ${end}` : end;
  return {
    id: meta?.id ?? `m${now.getTime().toString(36)}`,
    played_at: now.toISOString(),
    mode: meta?.mode ?? (g.sc ? 'aventura' : 'livre'),
    difficulty: g.diff ?? 'normal',
    result,
    summary,
    my_legion_name: meta?.myName || (g.sc ? g.sc.names.me : tt("Sua legião")),
    my_legion_code: meta?.myCode ?? '',
    ai_legion_code: meta?.aiCode ?? '',
    rounds: g.round,
    stats: {
      destroyed: { me: pts.byMe, ai: pts.byAi },
      dealt: g.stats?.dealt ?? { me: 0, ai: 0 },
      crits: g.stats?.crits ?? { me: 0, ai: 0 },
      attacks: g.stats?.attacks ?? { me: 0, ai: 0 },
      creatures: {
        me: g.units.filter((u) => u.side === 'me').map((u) => ({ name: u.name, alive: u.alive })),
        ai: g.units.filter((u) => u.side === 'ai').map((u) => ({ name: u.name, alive: u.alive })),
      },
      ...(g.sc ? { adventure: { slug: g.sc.slug, side: g.sc.names.me, outcome: g.sc.result?.outcome ?? null } } : {}),
      ...(meta?.startedAt ? { started_at: meta.startedAt } : {}),
    },
  };
}
