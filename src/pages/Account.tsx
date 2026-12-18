import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Shell } from '../ui/Shell';
import { PageHead } from '../ui/PageHead';
import { Link, useNavigate } from '../ui/router';
import { KEY_MATCHES, useStore } from '../store';
import * as api from '../cloud/api';
import type { MatchRecord, MatchResult } from '../cloud/sync';
import { DIFFICULTY, type Difficulty } from '../engine/match';
import { LANG, tt } from '../i18n/t';

/* Conta (entrar, criar, esqueci a senha), nova senha pelo link do e-mail e histórico de partidas.
   Jogar não pede login: a conta serve para guardar legiões, coleção, configurações e partidas. */

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Mensagens do Supabase Auth em português. */
function authError(e: unknown) {
  const m = errText(e);
  if (/invalid login credentials/i.test(m)) return tt("E-mail ou senha incorretos.");
  if (/email not confirmed/i.test(m)) return tt("Confirme o seu e-mail pelo link que enviamos antes de entrar.");
  if (/already registered|already been registered/i.test(m)) return tt("Já existe uma conta com este e-mail. Entre ou use \"Esqueci minha senha\".");
  if (/password should be at least|weak password/i.test(m)) return tt("A senha precisa ter pelo menos 6 caracteres.");
  if (/rate limit|too many/i.test(m)) return tt("Muitas tentativas seguidas. Espere alguns minutos e tente de novo.");
  if (/invalid email|unable to validate email/i.test(m)) return tt("Confira o endereço de e-mail.");
  if (/failed to fetch|network/i.test(m)) return tt("Sem conexão com o servidor. Tente de novo em instantes.");
  return m;
}

function Unavailable() {
  return (
    <div className="empty-state">
      <p className="empty-title">{tt("Conta indisponível neste site")}</p>
      <p className="muted">{tt("O portal funciona sem conta: as legiões, a coleção e as configurações ficam neste navegador.")}</p>
    </div>
  );
}

type Mode = 'entrar' | 'criar' | 'esqueci';

export function AccountPage() {
  const { cloud, authReady, user, syncing, signOut, saved, collection } = useStore();
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  useEffect(() => { document.title = tt("Conta · Attack Wing"); }, []);
  useEffect(() => setMsg(null), [mode]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      if (mode === 'entrar') {
        await api.signIn(email.trim(), password);
      } else if (mode === 'criar') {
        const r = await api.signUp(email.trim(), password, displayName);
        setMsg({ kind: 'ok', text: r.needsConfirm ? tt("Conta criada. Enviamos um link para {0}: abra o e-mail e confirme para entrar.", email.trim()) : tt("Conta criada. Você já está dentro.") });
        setPassword('');
      } else {
        await api.sendReset(email.trim());
        setMsg({ kind: 'ok', text: tt("Se houver uma conta com {0}, chega um e-mail com o link para criar uma senha nova.", email.trim()) });
      }
    } catch (err) {
      setMsg({ kind: 'error', text: authError(err) });
    } finally {
      setBusy(false);
    }
  };

  const separated = Object.values(collection).filter(Boolean).length;

  return (
    <Shell>
      <div className="page acct-page">
        <PageHead group="Conta" title={user ? tt("Sua conta") : tt("Entrar na conta")}>
          {tt("Jogar não pede conta. Com ela, as legiões salvas, a coleção, as configurações e o histórico de partidas ficam guardados e abrem em qualquer aparelho.")}
        </PageHead>

        {!cloud ? <Unavailable /> : !authReady ? <p className="muted">{tt("Carregando…")}</p> : user ? (
          <section className="acct-card">
            <p className="acct-kicker">{tt("Conectado como")}</p>
            <p className="acct-name">{user.displayName}</p>
            <p className="muted">{user.email}</p>
            {syncing ? <p className="muted">{tt("Trazendo os dados da conta…")}</p> : (
              <ul className="acct-facts">
                <li><b className="num">{saved.length}</b> {saved.length === 1 ? tt("legião salva") : tt("legiões salvas")}</li>
                <li><b className="num">{separated}</b> {tt("cartas marcadas como separadas")}</li>
              </ul>
            )}
            <div className="acct-actions">
              <Link className="btn btn-primary" to="/historico">{tt("Meu histórico")}</Link>
              <Link className="btn btn-secondary" to="/legioes">{tt("Legiões salvas")}</Link>
              <button type="button" className="btn btn-ghost" onClick={() => void signOut()}>{tt("Sair")}</button>
            </div>
          </section>
        ) : (
          <section className="acct-card">
            <div className="acct-tabs" role="tablist" aria-label={tt("Conta")}>
              <button type="button" role="tab" aria-selected={mode === 'entrar'} className={mode === 'entrar' ? 'is-on' : ''} onClick={() => setMode('entrar')}>{tt("Entrar")}</button>
              <button type="button" role="tab" aria-selected={mode === 'criar'} className={mode === 'criar' ? 'is-on' : ''} onClick={() => setMode('criar')}>{tt("Criar conta")}</button>
            </div>
            {mode === 'esqueci' && <p className="acct-lead">{tt("Escreva o e-mail da conta. Enviamos um link para você criar uma senha nova.")}</p>}
            <form className="acct-form" onSubmit={submit}>
              {mode === 'criar' && (
                <label className="field">
                  <span>{tt("Nome para mostrar (opcional)")}</span>
                  <input type="text" autoComplete="nickname" maxLength={40} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
                </label>
              )}
              <label className="field">
                <span>{tt("E-mail")}</span>
                <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              {mode !== 'esqueci' && (
                <label className="field">
                  <span>{tt("Senha")}</span>
                  <input type="password" required minLength={6} autoComplete={mode === 'criar' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
                  {mode === 'criar' && <small className="muted">{tt("Pelo menos 6 caracteres.")}</small>}
                </label>
              )}
              {msg && <p className={`acct-msg is-${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}</p>}
              <button className="btn btn-primary" disabled={busy}>
                {busy ? tt("Aguarde…") : mode === 'entrar' ? tt("Entrar") : mode === 'criar' ? tt("Criar conta") : tt("Enviar o link")}
              </button>
            </form>
            <p className="acct-links">
              {mode === 'esqueci'
                ? <button type="button" className="text-link" onClick={() => setMode('entrar')}>{tt("Voltar para entrar")}</button>
                : <button type="button" className="text-link" onClick={() => setMode('esqueci')}>{tt("Esqueci minha senha")}</button>}
            </p>
            {saved.length > 0 && mode !== 'esqueci' && (
              <p className="muted acct-note">{tt("As {0} legiões salvas neste navegador vão para a sua conta no primeiro login. Nada é apagado daqui.", saved.length)}</p>
            )}
          </section>
        )}
      </div>
    </Shell>
  );
}

/** Página do link "Esqueci minha senha": o Supabase abre a sessão pelo endereço e a pessoa escolhe a senha nova. */
export function ResetPasswordPage() {
  const { cloud, authReady, user, notify } = useStore();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // O link chega com a sessão no fragmento do endereço; o erro também (link vencido ou já usado).
  const linkError = useMemo(() => {
    const h = new URLSearchParams(window.location.hash.slice(1));
    return h.get('error_description') || new URLSearchParams(window.location.search).get('error_description');
  }, []);
  useEffect(() => { document.title = tt("Nova senha · Attack Wing"); }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== again) { setErr(tt("As duas senhas não são iguais.")); return; }
    setBusy(true); setErr('');
    try {
      await api.updatePassword(password);
      notify('ok', tt("Senha alterada."));
      navigate('/conta');
    } catch (x) {
      setErr(authError(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell>
      <div className="page acct-page">
        <PageHead group="Conta" title={tt("Nova senha")} />
        {!cloud ? <Unavailable /> : !authReady ? <p className="muted">{tt("Abrindo o link…")}</p> : !user ? (
          <div className="empty-state">
            <p className="empty-title">{tt("Link inválido ou vencido")}</p>
            <p className="muted">{linkError ? `${linkError}. ` : ''}{tt("Peça outro link na página da conta, em \"Esqueci minha senha\". Cada link vale uma vez.")}</p>
            <div className="empty-actions"><Link className="btn btn-primary" to="/conta">{tt("Ir para a conta")}</Link></div>
          </div>
        ) : (
          <section className="acct-card">
            <p className="acct-lead">{tt("Escolha a senha nova para {0}.", user.email)}</p>
            <form className="acct-form" onSubmit={submit}>
              <label className="field">
                <span>{tt("Senha nova")}</span>
                <input type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </label>
              <label className="field">
                <span>{tt("Repita a senha nova")}</span>
                <input type="password" required minLength={6} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
              </label>
              {err && <p className="acct-msg is-error" role="alert">{err}</p>}
              <button className="btn btn-primary" disabled={busy}>{busy ? tt("Aguarde…") : tt("Salvar a senha nova")}</button>
            </form>
          </section>
        )}
      </div>
    </Shell>
  );
}

/* ---------- histórico ---------- */

const RESULT_LABEL: Record<MatchResult, string> = {
  vitoria: tt("Vitória"), derrota: tt("Derrota"), empate: tt("Empate"), abandonada: tt("Abandonada"),
};
const RESULT_PILL: Record<MatchResult, string> = {
  vitoria: 'pill-positive', derrota: 'pill-negative', empate: 'pill-neutral', abandonada: 'pill-warning',
};

const readLocalMatches = (): MatchRecord[] => {
  try { return JSON.parse(localStorage.getItem(KEY_MATCHES) || '[]'); } catch { return []; }
};

export function HistoryPage() {
  const { cloud, authReady, user, syncing } = useStore();
  const [list, setList] = useState<MatchRecord[] | null>(null);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState<'todas' | MatchResult>('todas');
  useEffect(() => { document.title = tt("Meu histórico · Attack Wing"); }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) { setList(readLocalMatches()); return; }
    if (syncing) return;
    let alive = true;
    setList(null); setErr('');
    api.fetchMatches().then((m) => { if (alive) setList(m); }, (e) => { if (alive) { setErr(errText(e)); setList([]); } });
    return () => { alive = false; };
  }, [authReady, user?.id, syncing]);

  const counts = useMemo(() => {
    const c: Record<MatchResult, number> = { vitoria: 0, derrota: 0, empate: 0, abandonada: 0 };
    for (const m of list ?? []) c[m.result] += 1;
    return c;
  }, [list]);
  const shown = (list ?? []).filter((m) => filter === 'todas' || m.result === filter);
  const fmt = new Intl.DateTimeFormat(LANG === 'en' ? 'en-US' : 'pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  const finished = counts.vitoria + counts.derrota + counts.empate;

  return (
    <Shell>
      <div className="page">
        <PageHead
          group="Jogar"
          title={tt("Meu histórico")}
          stats={list && list.length ? [[list.length, tt('partidas')], [counts.vitoria, tt('vitórias')], [finished ? `${Math.round((counts.vitoria / finished) * 100)}%` : '–', tt('aproveitamento')]] : undefined}
          actions={<Link className="btn btn-primary" to="/arena">{tt("Jogar agora")}</Link>}
        >
          {user ? tt("As partidas contra a IA que você terminou ou abandonou, guardadas na sua conta.") : tt("As partidas contra a IA jogadas neste navegador. Entre na conta para guardar o histórico e ver em outros aparelhos.")}
        </PageHead>

        {cloud && authReady && !user && (
          <p className="hist-login">{tt("Você está sem login.")} <Link className="text-link" to="/conta">{tt("Entrar ou criar conta")}</Link>{tt(": as partidas deste navegador vão junto para a conta.")}</p>
        )}

        {!authReady || list === null ? <p className="muted">{tt("Carregando…")}</p> : err ? (
          <p className="acct-msg is-error" role="alert">{tt("Não foi possível carregar o histórico: {0}", err)}</p>
        ) : !list.length ? (
          <div className="empty-state">
            <p className="empty-title">{tt("Nenhuma partida ainda")}</p>
            <p className="muted">{tt("Cada partida contra a IA entra aqui quando termina, com o resultado, a legião usada e os números do combate.")}</p>
            <div className="empty-actions"><Link className="btn btn-primary" to="/arena">{tt("Jogar contra a IA")}</Link></div>
          </div>
        ) : (
          <>
            <div className="card-view hist-filter" role="group" aria-label={tt("Filtrar por resultado")}>
              {(['todas', 'vitoria', 'derrota', 'empate', 'abandonada'] as const).map((f) => (
                <button key={f} type="button" className={filter === f ? 'is-on' : ''} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f === 'todas' ? tt("Todas") : RESULT_LABEL[f]} <span className="num">{f === 'todas' ? list.length : counts[f]}</span>
                </button>
              ))}
            </div>
            <ul className="hist-list">
              {shown.map((m) => <HistoryItem key={m.id} m={m} when={fmt.format(new Date(m.played_at))} />)}
            </ul>
          </>
        )}
      </div>
    </Shell>
  );
}

function HistoryItem({ m, when }: { m: MatchRecord; when: string }) {
  const st = m.stats as { destroyed?: { me: number; ai: number }; dealt?: { me: number; ai: number }; crits?: { me: number; ai: number } };
  const diff = DIFFICULTY[m.difficulty as Difficulty]?.label ?? m.difficulty;
  const again = m.my_legion_code ? `/arena?legiao=${encodeURIComponent(m.my_legion_code)}&nome=${encodeURIComponent(m.my_legion_name)}` : null;
  return (
    <li className="hist-item">
      <div className="hist-top">
        <span className={`pill ${RESULT_PILL[m.result]}`}>{RESULT_LABEL[m.result]}</span>
        <strong className="hist-name">{m.my_legion_name || tt("Sua legião")}</strong>
        <span className="hist-when num">{when}</span>
      </div>
      <p className="hist-sum">{m.summary}</p>
      <p className="hist-meta">
        <span>{m.mode === 'aventura' ? tt("Aventura") : tt("Partida livre")}</span>
        <span>{tt("IA:")} {diff}</span>
        <span>{tt("{0} rodada(s)", m.rounds)}</span>
        {st.destroyed && <span>{tt("Pontos destruídos: {0} a {1}", st.destroyed.me, st.destroyed.ai)}</span>}
        {st.dealt && <span>{tt("Dano: {0} a {1}", st.dealt.me, st.dealt.ai)}</span>}
        {again && m.mode === 'livre' && <Link className="text-link" to={again}>{tt("Jogar de novo com esta legião")}</Link>}
      </p>
    </li>
  );
}
