import type { Session } from '@supabase/supabase-js';
import { supa } from './client';
import { legionToRow, matchToRow, rowToLegion, rowToMatch, type LegionRow, type MatchRecord } from './sync';
import type { SavedLegion } from '../store';
import { isEn, routePath, tt } from '../i18n/t';

/* Chamadas ao Supabase. Cada tabela tem RLS: o usuário só lê e grava o que é dele. */

export interface CloudUser {
  id: string;
  email: string;
  displayName: string;
}

const client = () => {
  const c = supa();
  if (!c) throw new Error(tt("Conta indisponível neste site."));
  return c;
};

const fail = (e: { message?: string } | null) => {
  if (e) throw new Error(e.message || tt("Erro ao falar com o servidor."));
};

/** Endereço absoluto de uma página do site, no idioma atual (para os links dos e-mails). */
export function absUrl(path: string) {
  return `${window.location.origin}${isEn ? '/en' : ''}${routePath(path)}`;
}

export function userFrom(s: Session | null, displayName?: string | null): CloudUser | null {
  const u = s?.user;
  if (!u) return null;
  const meta = (u.user_metadata ?? {}) as { display_name?: string };
  return { id: u.id, email: u.email ?? '', displayName: displayName || meta.display_name || (u.email ?? '').split('@')[0] };
}

/* ---------- conta ---------- */

export async function signUp(email: string, password: string, displayName: string) {
  const { data, error } = await client().auth.signUp({
    email, password,
    options: { emailRedirectTo: absUrl('/conta'), data: displayName.trim() ? { display_name: displayName.trim() } : undefined },
  });
  fail(error);
  // Com a confirmação por e-mail ligada, o Supabase não abre sessão no cadastro.
  return { needsConfirm: !data.session };
}

export async function signIn(email: string, password: string) {
  const { error } = await client().auth.signInWithPassword({ email, password });
  fail(error);
}

export async function signOut() {
  const { error } = await client().auth.signOut();
  fail(error);
}

export async function sendReset(email: string) {
  const { error } = await client().auth.resetPasswordForEmail(email, { redirectTo: absUrl('/redefinir-senha') });
  fail(error);
}

export async function updatePassword(password: string) {
  const { error } = await client().auth.updateUser({ password });
  fail(error);
}

export async function fetchProfile(id: string): Promise<string | null> {
  const { data, error } = await client().from('profiles').select('display_name').eq('id', id).maybeSingle();
  if (error) return null;
  return (data?.display_name as string | null) ?? null;
}

/* ---------- legiões ---------- */

export async function fetchLegions(): Promise<SavedLegion[]> {
  const { data, error } = await client().from('legions').select('local_id,name,code,cost,cards,creatures,updated_at').order('updated_at', { ascending: false });
  fail(error);
  return (data as LegionRow[] ?? []).map(rowToLegion);
}

export async function upsertLegions(userId: string, list: SavedLegion[]) {
  if (!list.length) return;
  const rows = list.map((l) => ({ ...legionToRow(l), user_id: userId }));
  const { error } = await client().from('legions').upsert(rows, { onConflict: 'user_id,local_id' });
  fail(error);
}

export async function deleteLegion(localId: string) {
  const { error } = await client().from('legions').delete().eq('local_id', localId);
  fail(error);
}

/* ---------- coleção e configurações (uma linha por usuário) ---------- */

export async function fetchCollection(): Promise<Record<string, boolean> | null> {
  const { data, error } = await client().from('collections').select('items').maybeSingle();
  fail(error);
  if (!data) return null;
  const items = data.items;
  return items && typeof items === 'object' && !Array.isArray(items) ? (items as Record<string, boolean>) : {};
}

export async function upsertCollection(userId: string, items: Record<string, boolean>) {
  const { error } = await client().from('collections').upsert({ user_id: userId, items }, { onConflict: 'user_id' });
  fail(error);
}

export async function fetchSettings<T>(): Promise<Partial<T> | null> {
  const { data, error } = await client().from('user_settings').select('settings').maybeSingle();
  fail(error);
  if (!data) return null;
  return (data.settings && typeof data.settings === 'object' ? data.settings : {}) as Partial<T>;
}

export async function upsertSettings(userId: string, settings: object) {
  const { error } = await client().from('user_settings').upsert({ user_id: userId, settings }, { onConflict: 'user_id' });
  fail(error);
}

/* ---------- partidas ---------- */

export async function insertMatches(userId: string, list: MatchRecord[]) {
  if (!list.length) return;
  const { error } = await client().from('matches').insert(list.map((m) => ({ ...matchToRow(m), user_id: userId })));
  fail(error);
}

export async function fetchMatches(limit = 200): Promise<MatchRecord[]> {
  const { data, error } = await client().from('matches')
    .select('id,played_at,mode,difficulty,result,summary,my_legion_name,my_legion_code,ai_legion_code,rounds,stats')
    .order('played_at', { ascending: false }).limit(limit);
  fail(error);
  return (data ?? []).map((r) => rowToMatch(r as Record<string, unknown>));
}
