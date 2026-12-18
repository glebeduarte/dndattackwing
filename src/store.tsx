import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import creaturesJson from './data/creatures.json';
import upgradesJson from './data/upgrades.json';
import { buildCatalog, Creature, encodeLegion, Legion, loadLegionFromCode, type Catalog } from './engine/engine';
import type { CreatureData, UpgradeData } from './engine/types';
import { tt } from './i18n/t';
import { cloudEnabled, supa } from './cloud/client';
import * as api from './cloud/api';
import type { CloudUser } from './cloud/api';
import { emptyUpload, mergeCollection, mergeSettings, planLegions, planMatches, type MatchRecord, type UploadState } from './cloud/sync';

export const catalog: Catalog = buildCatalog(
  creaturesJson as unknown as CreatureData[],
  upgradesJson as unknown as UpgradeData[],
);

export const ALL_SETS = [...new Set([...catalog.creatures, ...catalog.upgrades].map((c) => c.set))];

/* ---------- persistência local ---------- */

const KEY_CURRENT = 'aw:current';
const KEY_SAVED = 'aw:saved';
const KEY_SETTINGS = 'aw:settings';
/** Cartas separadas na página Coleções. */
export const KEY_COLLECTION = 'aw:sorted';
/** Partidas jogadas sem login (ou que não chegaram à conta). */
export const KEY_MATCHES = 'aw:matches';
/** Partidas já gravadas, para não gravar a mesma duas vezes. */
const KEY_MATCH_SENT = 'aw:matches-sent';
const uploadKey = (uid: string) => `aw:cloud:${uid}`;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* armazenamento indisponível: a legião segue só na memória */
  }
}

export type SortKey = 'uid' | 'name' | 'cost';
export interface Settings {
  creatureSort: SortKey;
  upgradeSort: SortKey;
  equippableOnly: boolean;
  sets: Record<string, boolean>;
  target: number | null;
  lang?: 'en' | 'pt';
  /** Dados animados no jogo contra a IA (padrão: ligado). */
  diceAnim?: boolean;
  /** Efeitos sonoros no jogo contra a IA (padrão: ligado). */
  sound?: boolean;
  /** Músicas da Arena, na abertura e na partida (padrão: ligadas). */
  music?: boolean;
  /** Volume das músicas da Arena, de 0 a 100 (padrão: 30). */
  musicVol?: number;
}

export const defaultSettings: Settings = {
  creatureSort: 'uid',
  upgradeSort: 'uid',
  equippableOnly: false,
  sets: Object.fromEntries(ALL_SETS.map((s) => [s, true])),
  target: 120,
  lang: 'en',
};

export interface SavedLegion {
  id: string;
  name: string;
  code: string;
  cost: number;
  cards: number;
  creatures: string[];
  updated: string;
}

/* ---------- mensagens ---------- */

export interface Flash {
  id: number;
  kind: 'ok' | 'error' | 'info';
  text: string;
}

/* ---------- contexto ---------- */

interface Store {
  legion: Legion;
  version: number;
  name: string;
  savedId: string | null;
  setName(n: string): void;
  mutate(fn: (l: Legion) => string | null | void, success?: string): boolean;
  replace(l: Legion, name?: string, savedId?: string | null): void;
  reset(): void;
  code: string;
  saved: SavedLegion[];
  saveCurrent(): void;
  deleteSaved(id: string): void;
  importSaved(list: SavedLegion[]): number;
  loadSaved(s: SavedLegion): void;
  settings: Settings;
  setSettings(patch: Partial<Settings>): void;
  /** Volta as configurações ao padrão (na conta, se houver login). */
  resetSettings(): Promise<void>;
  flash: Flash | null;
  notify(kind: Flash['kind'], text: string): void;
  /** Há Supabase configurado neste site. */
  cloud: boolean;
  /** Já se sabe se há sessão aberta. */
  authReady: boolean;
  user: CloudUser | null;
  /** Primeira carga dos dados da conta em andamento. */
  syncing: boolean;
  signOut(): Promise<void>;
  /** Cartas separadas na página Coleções. */
  collection: Record<string, boolean>;
  setCollection(fn: (c: Record<string, boolean>) => Record<string, boolean>): void;
  /** Grava uma partida no histórico (na conta, ou no navegador sem login). */
  recordMatch(m: MatchRecord): Promise<void>;
}

const Ctx = createContext<Store | null>(null);

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error(tt("StoreProvider ausente"));
  return s;
}

const normalizeSettings = (s: Partial<Settings> | null | undefined): Settings => ({
  ...defaultSettings, ...(s ?? {}), sets: { ...defaultSettings.sets, ...(s?.sets ?? {}) },
});
const readUpload = (uid: string): UploadState => ({ ...emptyUpload(), ...read<Partial<UploadState>>(uploadKey(uid), {}) });

export function StoreProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(() => read<{ code: string; name: string; savedId: string | null }>(KEY_CURRENT, { code: '', name: tt("Nova legião"), savedId: null }), []);
  const legionRef = useRef<Legion>(initial.code ? loadLegionFromCode(initial.code, catalog).legion : new Legion());
  const [version, setVersion] = useState(0);
  const [name, setNameState] = useState(initial.name || tt("Nova legião"));
  const [savedId, setSavedId] = useState<string | null>(initial.savedId ?? null);
  const [saved, setSavedState] = useState<SavedLegion[]>(() => read(KEY_SAVED, []));
  const [settings, setSettingsState] = useState<Settings>(() => normalizeSettings(read<Partial<Settings>>(KEY_SETTINGS, {})));
  const [collection, setCollectionState] = useState<Record<string, boolean>>(() => read(KEY_COLLECTION, {}));
  const [flash, setFlash] = useState<Flash | null>(null);
  const flashTimer = useRef<number>(0);

  // Conta: sem login, tudo fica no localStorage como antes; com login, legiões, coleção e configurações vão para o banco.
  const [user, setUser] = useState<CloudUser | null>(null);
  const [authReady, setAuthReady] = useState(!cloudEnabled);
  const [syncing, setSyncing] = useState(false);
  const userRef = useRef<CloudUser | null>(null);
  // Resolve quando se sabe se há sessão: a partida terminada só é gravada depois disso.
  const authWait = useRef<{ p: Promise<void>; done(): void } | null>(null);
  if (!authWait.current) {
    let done = () => {};
    const p = new Promise<void>((r) => { done = r; });
    authWait.current = { p, done };
    if (!cloudEnabled) done();
  }
  const savedRef = useRef(saved);
  const settingsRef = useRef(settings);
  const collectionRef = useRef(collection);
  const setSaved = useCallback((next: SavedLegion[]) => { savedRef.current = next; setSavedState(next); }, []);

  const legion = legionRef.current;
  const code = useMemo(() => encodeLegion(legion), [legion, version]);

  useEffect(() => {
    write(KEY_CURRENT, { code, name, savedId });
  }, [code, name, savedId]);

  const notify = useCallback((kind: Flash['kind'], text: string) => {
    window.clearTimeout(flashTimer.current);
    setFlash({ id: Date.now(), kind, text });
    flashTimer.current = window.setTimeout(() => setFlash(null), kind === 'error' ? 5200 : 3200);
  }, []);
  const cloudFail = useCallback((e: unknown) => {
    notify('error', tt("Não foi possível salvar na sua conta: {0}", e instanceof Error ? e.message : String(e)));
  }, [notify]);

  /* ---------- login e saída ---------- */

  /** Dados do navegador, mostrados de novo depois de sair da conta. */
  const loadLocal = useCallback(() => {
    setSaved(read(KEY_SAVED, []));
    const st = normalizeSettings(read<Partial<Settings>>(KEY_SETTINGS, {}));
    settingsRef.current = st; setSettingsState(st);
    const col = read<Record<string, boolean>>(KEY_COLLECTION, {});
    collectionRef.current = col; setCollectionState(col);
  }, [setSaved]);

  /** Traz os dados da conta. Na primeira vez em cada navegador, envia o que estava guardado nele, sem apagar nem duplicar. */
  const pullAccount = useCallback(async (u: CloudUser) => {
    setSyncing(true);
    try {
      const [remoteLegions, remoteSettings, remoteCollection, displayName] = await Promise.all([
        api.fetchLegions(), api.fetchSettings<Settings>(), api.fetchCollection(), api.fetchProfile(u.id),
      ]);
      const up = readUpload(u.id);

      const legions = planLegions(read<SavedLegion[]>(KEY_SAVED, []), remoteLegions, up.legions);
      await api.upsertLegions(u.id, legions.upload);
      up.legions = legions.sent;

      const localSettings = normalizeSettings(read<Partial<Settings>>(KEY_SETTINGS, {}));
      let st: Settings;
      if (!up.settings) {
        const m = mergeSettings(localSettings, remoteSettings);
        st = normalizeSettings(m.merged);
        if (m.upload) await api.upsertSettings(u.id, st);
        up.settings = true;
      } else st = normalizeSettings(remoteSettings ?? localSettings);

      const localCollection = read<Record<string, boolean>>(KEY_COLLECTION, {});
      let col: Record<string, boolean>;
      if (!up.collection) {
        const m = mergeCollection(localCollection, remoteCollection);
        col = m.merged;
        if (m.upload) await api.upsertCollection(u.id, col);
        up.collection = true;
      } else col = remoteCollection ?? {};

      const pending = planMatches(read<MatchRecord[]>(KEY_MATCHES, []), up.matches);
      await api.insertMatches(u.id, pending);
      up.matches = [...up.matches, ...pending.map((m) => m.id)];
      write(uploadKey(u.id), up);

      if (userRef.current?.id !== u.id) return;
      setSaved(legions.merged);
      settingsRef.current = st; setSettingsState(st);
      collectionRef.current = col; setCollectionState(col);
      if (displayName) setUser((cur) => (cur && cur.id === u.id ? { ...cur, displayName } : cur));
      const sent = legions.upload.length + pending.length;
      if (sent) notify('ok', tt("Conta conectada. {0} legião(ões) e {1} partida(s) deste navegador foram para a sua conta.", legions.upload.length, pending.length));
    } catch (e) {
      notify('error', tt("Não foi possível carregar os dados da sua conta: {0}", e instanceof Error ? e.message : String(e)));
    } finally {
      setSyncing(false);
    }
  }, [notify, setSaved]);

  useEffect(() => {
    const c = supa();
    if (!c) return;
    const { data } = c.auth.onAuthStateChange((_event, session) => {
      const u = api.userFrom(session);
      const prev = userRef.current;
      setAuthReady(true);
      authWait.current?.done();
      if (prev?.id === u?.id) return;
      userRef.current = u;
      setUser(u);
      // Fora do callback: o Supabase não deixa chamar o banco de dentro dele.
      if (u) window.setTimeout(() => { void pullAccount(u); }, 0);
      else if (prev) loadLocal();
    });
    return () => data.subscription.unsubscribe();
  }, [pullAccount, loadLocal]);

  const signOut = useCallback(async () => {
    try { await api.signOut(); notify('info', tt("Você saiu da conta. As legiões deste navegador voltam a aparecer.")); }
    catch (e) { notify('error', e instanceof Error ? e.message : String(e)); }
  }, [notify]);

  /* ---------- legião aberta ---------- */

  const mutate = useCallback(
    (fn: (l: Legion) => string | null | void, success?: string) => {
      const err = fn(legionRef.current);
      setVersion((v) => v + 1);
      if (err) {
        notify('error', err);
        return false;
      }
      if (success) notify('ok', success);
      return true;
    },
    [notify],
  );

  const replace = useCallback((l: Legion, n?: string, id: string | null = null) => {
    legionRef.current = l;
    if (n) setNameState(n);
    setSavedId(id);
    setVersion((v) => v + 1);
  }, []);

  const reset = useCallback(() => {
    legionRef.current = new Legion();
    setNameState(tt("Nova legião"));
    setSavedId(null);
    setVersion((v) => v + 1);
  }, []);

  /* ---------- legiões salvas ---------- */

  const saveCurrent = useCallback(() => {
    const l = legionRef.current;
    const entry: SavedLegion = {
      id: savedId ?? `l${Date.now().toString(36)}`,
      name: name.trim() || tt("Legião sem nome"),
      code: encodeLegion(l),
      cost: l.totalCost(),
      cards: l.totalCards(),
      creatures: l.creatures.map((c) => c.name),
      updated: new Date().toISOString(),
    };
    const next = [entry, ...savedRef.current.filter((s) => s.id !== entry.id)];
    setSaved(next);
    setSavedId(entry.id);
    const u = userRef.current;
    if (u) {
      api.upsertLegions(u.id, [entry]).then(() => notify('ok', tt("{0} salva na sua conta.", entry.name)), cloudFail);
    } else {
      write(KEY_SAVED, next);
      notify('ok', tt("{0} salva neste navegador.", entry.name));
    }
  }, [name, savedId, notify, cloudFail, setSaved]);

  const deleteSaved = useCallback((id: string) => {
    const next = savedRef.current.filter((s) => s.id !== id);
    setSaved(next);
    const u = userRef.current;
    if (u) api.deleteLegion(id).catch(cloudFail);
    else write(KEY_SAVED, next);
    if (savedId === id) setSavedId(null);
  }, [savedId, cloudFail, setSaved]);

  const importSaved = useCallback((list: SavedLegion[]) => {
    const cur = savedRef.current;
    const codes = new Set(cur.map((x) => x.code));
    const ids = new Set(cur.map((x) => x.id));
    const add = list.filter((x) => !codes.has(x.code)).map((x) => (ids.has(x.id) ? { ...x, id: `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` } : x));
    const next = [...add, ...cur];
    setSaved(next);
    const u = userRef.current;
    if (u) api.upsertLegions(u.id, add).catch(cloudFail);
    else write(KEY_SAVED, next);
    return add.length;
  }, [cloudFail, setSaved]);

  const loadSaved = useCallback(
    (s: SavedLegion) => {
      const { legion: l, problems } = loadLegionFromCode(s.code, catalog);
      replace(l, s.name, s.id);
      if (problems.length) notify('error', problems.join(' '));
      else notify('info', `${s.name} aberta.`);
    },
    [replace, notify],
  );

  /* ---------- configurações e coleção ---------- */

  const settingsTimer = useRef(0);
  const persistSettings = useCallback((next: Settings) => {
    const u = userRef.current;
    if (!u) { write(KEY_SETTINGS, next); return; }
    // O volume da música muda muitas vezes seguidas: grava só quando para.
    window.clearTimeout(settingsTimer.current);
    settingsTimer.current = window.setTimeout(() => { api.upsertSettings(u.id, settingsRef.current).catch(cloudFail); }, 700);
  }, [cloudFail]);

  const setSettings = useCallback((patch: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettingsState(next);
    persistSettings(next);
  }, [persistSettings]);

  const resetSettings = useCallback(async () => {
    const next = normalizeSettings({});
    settingsRef.current = next;
    setSettingsState(next);
    const u = userRef.current;
    if (u) {
      window.clearTimeout(settingsTimer.current);
      await api.upsertSettings(u.id, next).catch(cloudFail);
    } else {
      try { localStorage.removeItem(KEY_SETTINGS); } catch { /* */ }
    }
  }, [cloudFail]);

  const collectionTimer = useRef(0);
  const setCollection = useCallback((fn: (c: Record<string, boolean>) => Record<string, boolean>) => {
    const next = fn(collectionRef.current);
    collectionRef.current = next;
    setCollectionState(next);
    const u = userRef.current;
    if (!u) { write(KEY_COLLECTION, next); return; }
    window.clearTimeout(collectionTimer.current);
    collectionTimer.current = window.setTimeout(() => { api.upsertCollection(u.id, collectionRef.current).catch(cloudFail); }, 700);
  }, [cloudFail]);

  /* ---------- histórico de partidas ---------- */

  const recordMatch = useCallback(async (m: MatchRecord) => {
    const done = read<string[]>(KEY_MATCH_SENT, []);
    if (done.includes(m.id)) return;
    write(KEY_MATCH_SENT, [...done, m.id].slice(-300));
    await Promise.race([authWait.current?.p, new Promise((r) => window.setTimeout(r, 5000))]);
    const u = userRef.current;
    if (u) {
      try {
        await api.insertMatches(u.id, [m]);
        const up = readUpload(u.id);
        up.matches = [...up.matches, m.id].slice(-500);
        write(uploadKey(u.id), up);
        return;
      } catch {
        notify('error', tt("Não foi possível gravar a partida na sua conta. Ela ficou neste navegador e sobe no próximo login."));
      }
    }
    write(KEY_MATCHES, [m, ...read<MatchRecord[]>(KEY_MATCHES, [])].slice(0, 200));
  }, [notify]);

  const value: Store = {
    legion,
    version,
    name,
    savedId,
    setName: setNameState,
    mutate,
    replace,
    reset,
    code,
    saved,
    saveCurrent,
    deleteSaved,
    importSaved,
    loadSaved,
    settings,
    setSettings,
    resetSettings,
    flash,
    notify,
    cloud: cloudEnabled,
    authReady,
    user,
    syncing,
    signOut,
    collection,
    setCollection,
    recordMatch,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function creatureIndex(legion: Legion, c: Creature) {
  return legion.creatures.indexOf(c) + 1;
}
