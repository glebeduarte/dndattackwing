import { describe, expect, it } from 'vitest';
import { legionToRow, mergeCollection, mergeSettings, planLegions, planMatches, rowToLegion, rowToMatch, matchToRow, type MatchRecord } from './sync';
import { buildMatchRecord, matchResult } from './matchRecord';
import { newGame, type Game } from '../engine/match';
import { catalog } from '../store';
import { Legion, encodeLegion } from '../engine/engine';
import type { SavedLegion } from '../store';

const leg = (id: string, code: string, updated = '2026-12-01T00:00:00.000Z'): SavedLegion => ({ id, name: `L ${id}`, code, cost: 100, cards: 3, creatures: ['Red Dragon'], updated });

describe('legiões no primeiro login', () => {
  it('sobe só o que a conta não tem e não duplica pelo código', () => {
    const local = [leg('a', 'X1'), leg('b', 'X2'), leg('c', 'X3')];
    const remote = [leg('b', 'X2'), leg('z', 'X3')];
    const p = planLegions(local, remote, []);
    expect(p.upload.map((l) => l.id)).toEqual(['a']);
    expect(p.merged.map((l) => l.id).sort()).toEqual(['a', 'b', 'z']);
    expect(p.sent.sort()).toEqual(['a', 'b', 'c']);
  });

  it('não traz de volta o que este navegador já tinha enviado (apagada em outro aparelho)', () => {
    const p = planLegions([leg('a', 'X1'), leg('d', 'X4')], [], ['a']);
    expect(p.upload.map((l) => l.id)).toEqual(['d']);
  });

  it('não duplica duas legiões iguais do próprio navegador', () => {
    const p = planLegions([leg('a', 'X1'), leg('b', 'X1')], [], []);
    expect(p.upload.map((l) => l.id)).toEqual(['a']);
  });

  it('linha do banco ida e volta', () => {
    const l = leg('a', 'X1');
    expect(rowToLegion(legionToRow(l))).toEqual(l);
  });
});

describe('configurações e coleção no primeiro login', () => {
  it('sem linha na conta, sobe a do navegador', () => {
    const r = mergeSettings({ target: 90, sets: { A: false } }, null);
    expect(r).toEqual({ merged: { target: 90, sets: { A: false } }, upload: true });
  });

  it('a conta vale e o navegador preenche o que falta', () => {
    const local: { target: number; lang?: string; sets: Record<string, boolean> } = { target: 90, lang: 'pt', sets: { A: false, B: true } };
    const r = mergeSettings(local, { target: 150, sets: { B: false } });
    expect(r.merged).toEqual({ target: 150, lang: 'pt', sets: { A: false, B: false } });
    expect(r.upload).toBe(true);
  });

  it('coleção: carta separada em qualquer lado continua separada', () => {
    expect(mergeCollection({ c1: true, c2: false }, { u5: true })).toEqual({ merged: { u5: true, c1: true }, upload: true });
    expect(mergeCollection({ c1: true }, { c1: true })).toEqual({ merged: { c1: true }, upload: false });
    expect(mergeCollection({}, null)).toEqual({ merged: {}, upload: true });
  });
});

describe('histórico de partidas', () => {
  const rec = (id: string): MatchRecord => ({ id, played_at: '2026-12-17T00:00:00.000Z', mode: 'livre', difficulty: 'normal', result: 'vitoria', summary: '', my_legion_name: '', my_legion_code: '', ai_legion_code: '', rounds: 3, stats: {} });

  it('sobe só as partidas que ainda não foram', () => {
    expect(planMatches([rec('a'), rec('b')], ['a']).map((m) => m.id)).toEqual(['b']);
  });

  it('a linha do banco não leva o id local', () => {
    expect('id' in matchToRow(rec('a'))).toBe(false);
    expect(rowToMatch({ ...matchToRow(rec('a')), id: 42, result: 'xyz' }).result).toBe('empate');
  });

  const twoLegions = () => {
    const me = new Legion();
    const ai = new Legion();
    me.addCreature(catalog.creatures[0]);
    ai.addCreature(catalog.creatures[1]);
    return { me, ai };
  };

  it('monta o registro de uma partida terminada', () => {
    const { me, ai } = twoLegions();
    const g: Game = newGame(me, ai, () => 0.1);
    g.meta = { id: 'm1', mode: 'livre', myName: 'Minha', myCode: encodeLegion(me), aiCode: encodeLegion(ai), startedAt: '2026-12-17T10:00:00.000Z' };
    g.units.filter((u) => u.side === 'ai').forEach((u) => { u.alive = false; });
    g.phase = 'acabou';
    g.round = 4;
    g.diff = 'dificil';
    const costs = { me0: 30, ai0: 40 };
    const r = buildMatchRecord(g, costs, false, new Date('2026-12-17T11:00:00.000Z'));
    expect(matchResult(g)).toBe('vitoria');
    expect(r).toMatchObject({ id: 'm1', result: 'vitoria', mode: 'livre', difficulty: 'dificil', rounds: 4, my_legion_name: 'Minha', my_legion_code: encodeLegion(me), ai_legion_code: encodeLegion(ai), played_at: '2026-12-17T11:00:00.000Z' });
    expect(r.stats).toMatchObject({ destroyed: { me: 40, ai: 0 }, started_at: '2026-12-17T10:00:00.000Z' });
  });

  it('partida encerrada no meio fica como abandonada', () => {
    const { me, ai } = twoLegions();
    const g = newGame(me, ai, () => 0.1);
    g.round = 2;
    const r = buildMatchRecord(g, {}, true);
    expect(r.result).toBe('abandonada');
    expect(r.summary).toContain('2');
  });

  it('derrota quando só a IA sobra', () => {
    const { me, ai } = twoLegions();
    const g = newGame(me, ai, () => 0.1);
    g.units.filter((u) => u.side === 'me').forEach((u) => { u.alive = false; });
    expect(matchResult(g)).toBe('derrota');
  });
});
