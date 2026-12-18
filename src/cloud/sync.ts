/* Regras de sincronização entre o navegador e a conta. Funções puras, sem Supabase,
   para poderem ser testadas: o que sobe no primeiro login, como juntar e como converter as linhas. */

import type { SavedLegion } from '../store';

/** Linha da tabela legions (user_id é preenchido pelo banco). */
export interface LegionRow {
  local_id: string;
  name: string;
  code: string;
  cost: number;
  cards: number;
  creatures: string[];
  updated_at: string;
}

export type MatchResult = 'vitoria' | 'derrota' | 'empate' | 'abandonada';

/** Partida pronta para o histórico. O id fica só no navegador, para não gravar a mesma duas vezes. */
export interface MatchRecord {
  id: string;
  played_at: string;
  mode: 'livre' | 'aventura';
  difficulty: string;
  result: MatchResult;
  summary: string;
  my_legion_name: string;
  my_legion_code: string;
  ai_legion_code: string;
  rounds: number;
  stats: Record<string, unknown>;
}

/** O que este navegador já mandou para cada conta. Evita duplicar e evita trazer de volta o que foi apagado em outro aparelho. */
export interface UploadState {
  legions: string[];
  matches: string[];
  settings: boolean;
  collection: boolean;
}
export const emptyUpload = (): UploadState => ({ legions: [], matches: [], settings: false, collection: false });

export function legionToRow(s: SavedLegion): LegionRow {
  return { local_id: s.id, name: s.name, code: s.code, cost: s.cost, cards: s.cards, creatures: s.creatures, updated_at: s.updated };
}

export function rowToLegion(r: LegionRow): SavedLegion {
  return {
    id: r.local_id, name: r.name, code: r.code, cost: Number(r.cost) || 0, cards: Number(r.cards) || 0,
    creatures: Array.isArray(r.creatures) ? r.creatures : [], updated: r.updated_at,
  };
}

const newest = (list: SavedLegion[]) => [...list].sort((a, b) => (b.updated ?? '').localeCompare(a.updated ?? ''));

/**
 * Legiões do navegador que sobem para a conta. Sobe a que nunca foi enviada por este navegador
 * e que a conta ainda não tem (nem pelo id, nem pelo mesmo código de legião).
 * Devolve também a lista final da conta, já com as que vão subir.
 */
export function planLegions(local: SavedLegion[], remote: SavedLegion[], sent: string[]) {
  const ids = new Set(remote.map((r) => r.id));
  const codes = new Set(remote.map((r) => r.code));
  const already = new Set(sent);
  const upload: SavedLegion[] = [];
  for (const l of local) {
    if (already.has(l.id) || ids.has(l.id) || codes.has(l.code)) continue;
    upload.push(l);
    ids.add(l.id);
    codes.add(l.code);
  }
  return { upload, merged: newest([...remote, ...upload]), sent: [...new Set([...sent, ...local.map((l) => l.id)])] };
}

/** Partidas do navegador que ainda não foram para a conta. */
export function planMatches(local: MatchRecord[], sent: string[]) {
  const already = new Set(sent);
  return local.filter((m) => !already.has(m.id));
}

/**
 * Configurações no primeiro login: o que a conta já tem vale; o navegador preenche o que falta.
 * Sem linha na conta, sobe a do navegador inteira.
 */
export function mergeSettings<T extends object>(local: T, remote: Partial<T> | null): { merged: T; upload: boolean } {
  if (!remote || !Object.keys(remote).length) return { merged: local, upload: true };
  const merged = { ...local, ...remote } as T & { sets?: Record<string, boolean> };
  const ls = (local as { sets?: Record<string, boolean> }).sets;
  const rs = (remote as { sets?: Record<string, boolean> }).sets;
  if (ls || rs) merged.sets = { ...(ls ?? {}), ...(rs ?? {}) };
  const upload = JSON.stringify(merged) !== JSON.stringify({ ...remote });
  return { merged, upload };
}

/** Coleção no primeiro login: uma carta marcada como separada em qualquer um dos lados continua marcada. */
export function mergeCollection(local: Record<string, boolean>, remote: Record<string, boolean> | null) {
  const merged: Record<string, boolean> = { ...(remote ?? {}) };
  let upload = !remote;
  for (const [k, v] of Object.entries(local)) {
    if (v && !merged[k]) { merged[k] = true; upload = true; }
  }
  return { merged, upload };
}

/** Converte a linha da tabela matches para o histórico. */
export function rowToMatch(r: Record<string, unknown>): MatchRecord {
  return {
    id: String(r.id ?? ''),
    played_at: String(r.played_at ?? ''),
    mode: r.mode === 'aventura' ? 'aventura' : 'livre',
    difficulty: String(r.difficulty ?? 'normal'),
    result: (['vitoria', 'derrota', 'empate', 'abandonada'].includes(String(r.result)) ? r.result : 'empate') as MatchResult,
    summary: String(r.summary ?? ''),
    my_legion_name: String(r.my_legion_name ?? ''),
    my_legion_code: String(r.my_legion_code ?? ''),
    ai_legion_code: String(r.ai_legion_code ?? ''),
    rounds: Number(r.rounds) || 0,
    stats: (r.stats && typeof r.stats === 'object' ? r.stats : {}) as Record<string, unknown>,
  };
}

/** Linha para gravar em matches (sem o id local, que o banco não conhece). */
export function matchToRow(m: MatchRecord) {
  const { id: _id, ...row } = m;
  void _id;
  return row;
}
