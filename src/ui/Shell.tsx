import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from './router';
import { useStore } from '../store';
import { SettingsDialog } from './Settings';
import { Mark } from './Mark';
import { BackToTop } from './BackToTop';
import { SearchDialog, useSearchHotkey } from './Search';
import { LangSwitch } from './LangSwitch';
import { tt } from '../i18n/t';
export { Mark };

const navClass = ({ isActive }: { isActive: boolean }) => (isActive ? 'nav-item is-active' : 'nav-item');

/* O menu em três grupos, pelo que a pessoa quer fazer: jogar, montar a legião ou consultar.
   O PDF do livro fica na página de regras; Configurações vai para o rodapé do menu. */
const NAV_GROUPS: { title: string; items: { to: string; label: string; icon: string }[] }[] = [
  {
    title: tt('Jogar'),
    items: [
      { to: '/arena', label: tt("Jogar online"), icon: 'M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6m-3 3 4 4m-1 1 2-2M9.5 17.5 21 6V3h-3L6.5 14.5M11 19l-6-6m3 3-4 4m1 1-2-2' },
      { to: '/aprender', label: tt("Aprender a jogar"), icon: 'M2 9.5 12 4l10 5.5-10 5.5Zm4.5 2.5v4.5c0 1.6 2.5 3 5.5 3s5.5-1.4 5.5-3V12M22 9.5V15' },
      { to: '/aventuras', label: tt("Aventuras"), icon: 'M4 5l5-2 6 2 5-2v16l-5 2-6-2-5 2Zm5-2v16m6-14v16' },
      { to: '/dano', label: tt("Cartas de dano"), icon: 'M7 3h10v18H7Zm5 4.5 1.2 3.3h3.3l-2.7 2 1 3.2-2.8-2-2.8 2 1-3.2-2.7-2h3.3Z' },
      { to: '/historico', label: tt("Meu histórico"), icon: 'M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 2.5-6M3 4v4h4' },
    ],
  },
  {
    title: tt('Montar'),
    items: [
      { to: '/construtor', label: tt('Construtor'), icon: 'M12 3 5 6v6c0 4.4 3 7.4 7 9 4-1.6 7-4.6 7-9V6Zm0 6v6m-3-3h6' },
      { to: '/gerador', label: tt("Gerador de legião"), icon: 'M12 2 21 7v10l-9 5-9-5V7Zm0 0v20M3 7l9 5 9-5' },
      { to: '/legioes', label: tt("Legiões salvas"), icon: 'M5 4h14v16l-7-4-7 4Z' },
    ],
  },
  {
    title: tt('Consultar'),
    items: [
      { to: '/regras', label: tt("Regras do jogo"), icon: 'M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2Zm20 0h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8Z' },
      { to: '/colecoes', label: tt("Coleções"), icon: 'M3 7l9-4 9 4v10l-9 4-9-4Zm0 0 9 4 9-4m-9 4v10' },
    ],
  },
];

const TABS = [
  { ...NAV_GROUPS[0].items[0], label: tt('Jogar') },
  NAV_GROUPS[0].items[2],
  NAV_GROUPS[1].items[0],
  { ...NAV_GROUPS[0].items[1], label: tt('Aprender') },
];

export function Shell({ children, topbar }: { children: ReactNode; topbar?: ReactNode }) {
  const { saved, flash, legion, name, settings, version, cloud, user, authReady } = useStore();
  void version;
  const total = legion.totalCost();
  const n = legion.creatures.length;
  const target = settings.target;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem('aw:nav') === 'min'; } catch { return false; } });
  const toggleNav = () => setCollapsed((v) => { try { localStorage.setItem('aw:nav', v ? 'full' : 'min'); } catch { /* */ } return !v; });
  const loc = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  const openSearch = useCallback(() => setSearchOpen(true), []);
  useSearchHotkey(openSearch);
  const onBuilder = loc.pathname === '/construtor' || loc.pathname === '/creatures' || loc.pathname === '/upgrades';
  useEffect(() => setMenuOpen(false), [loc.pathname]);

  const nav = (
    <>
      <Link to="/" className="brand" aria-label={tt("Início")}>
        <Mark light />
        <div>
          <span className="brand-name"><span className="gold">Attack</span> Wing</span>
          <span className="brand-sub">{tt("Portal de D&D Attack Wing")}</span>
        </div>
      </Link>
      <Link to="/construtor" className={`nav-legion${target != null && total > target ? ' is-over' : ''}${n ? '' : ' is-empty'}`} title={tt("{0}: {1}{2} pontos", name, total, target != null ? tt(" de {0}", target) : '')}>
        <span className="nav-legion-ic" aria-hidden>{n || '+'}</span>
        <span className="nav-legion-txt">
          <b>{n ? name : tt("Nenhuma legião aberta")}</b>
          <small>{n ? tt("{0} criatura{1} · {2}{3} pts", n, n > 1 ? 's' : '', total, target != null ? tt(" de {0}", target) : '') : tt("Começar no construtor")}</small>
          {n > 0 && target != null && <i style={{ '--w': Math.min(1, total / target) } as React.CSSProperties} />}
        </span>
      </Link>
      <nav className="nav" aria-label={tt("Principal")}>
        <NavLink to="/" end className={navClass}>
          <span className="nav-ic" title={tt("Início")}><NavIcon d="M4 11 12 4l8 7v9h-5v-6H9v6H4Z" /></span> <span className="nav-label">{tt("Início")}</span>
        </NavLink>
        {NAV_GROUPS.map((g) => (
          <div key={g.title} className="nav-group" role="group" aria-labelledby={`nav-${g.title}`}>
            <span className="nav-group-title" id={`nav-${g.title}`}>{g.title}</span>
            {g.items.map((it) => (
              <NavLink key={it.to} to={it.to} className={navClass}>
                <span className="nav-ic" title={it.label}><NavIcon d={it.icon} /></span> <span className="nav-label">{it.label}</span>
                {it.to === '/legioes' && saved.length > 0 && <span className="nav-count num">{saved.length}</span>}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <p className="nav-note">
        
        {tt("Ferramenta de fã sem fins comerciais. D&D Attack Wing é da WizKids e da Wizards of the Coast. Textos e ícones das cartas pertencem aos seus donos.")}
      </p>
      <div className="nav-foot">
        {cloud && (
          <NavLink to="/conta" className={navClass}>
            <span className="nav-ic" title={user ? user.displayName : tt("Entrar")}><NavIcon d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5" /></span>
            <span className="nav-label">{!authReady ? tt("Conta") : user ? user.displayName : tt("Entrar ou criar conta")}</span>
          </NavLink>
        )}
        <button className="nav-item" onClick={() => setSettingsOpen(true)}>
          <span className="nav-ic" title={tt("Configurações")}><NavIcon d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1" /></span> <span className="nav-label">{tt("Configurações")}</span>
        </button>
        <LangSwitch className="nav-item" />
      </div>
    </>
  );

  return (
    <div className={`frame${collapsed ? ' is-collapsed' : ''}${onBuilder ? '' : ' has-tabbar'}`}>
      <aside className="sidebar">
        {nav}
        <button className="nav-toggle" onClick={toggleNav} aria-label={collapsed ? tt("Abrir o menu") : tt('Recolher o menu')} title={collapsed ? tt("Abrir o menu") : tt('Recolher o menu')}>
          <NavIcon d={collapsed ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'} /> <span className="nav-label">{tt("Recolher")}</span>
        </button>
      </aside>
      <header className="topbar">
        <button className="menu-btn" aria-label={tt("Abrir menu")} onClick={() => setMenuOpen(true)}>
          <NavIcon d="M4 7h16M4 12h16M4 17h16" />
        </button>
        <Link to="/" className="topbar-brand"><Mark size={22} light /> Attack Wing</Link>
        <div className="topbar-slot">{topbar ?? (
          <button type="button" className="search-trigger" onClick={openSearch}>
            <NavIcon d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm9 16-4-4" /> <span>{tt("Buscar cartas")}</span> <kbd>{tt("Ctrl K")}</kbd>
          </button>
        )}</div>
        <button type="button" className="search-mini" aria-label={tt("Buscar cartas")} onClick={openSearch}><NavIcon d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm9 16-4-4" /></button>
      </header>
      <main className="sheet">{children}</main>

      {menuOpen && (
        <div className="menu-sheet" role="dialog" aria-modal="true" aria-label={tt("Menu")}>
          <button className="icon-btn menu-close" aria-label={tt("Fechar menu")} onClick={() => setMenuOpen(false)}>×</button>
          {nav}
        </div>
      )}
      {!onBuilder && (
        <nav className="tabbar" aria-label={tt("Atalhos")}>
          {TABS.map((t) => (
            <NavLink key={t.to} to={t.to} className={({ isActive }) => (isActive ? 'is-active' : undefined)}>
              <NavIcon d={t.icon} /><span>{t.label}</span>
            </NavLink>
          ))}
          <button type="button" onClick={() => setMenuOpen(true)}><NavIcon d="M4 7h16M4 12h16M4 17h16" /><span>{tt("Menu")}</span></button>
        </nav>
      )}
      <BackToTop />
      {searchOpen && <SearchDialog onClose={() => setSearchOpen(false)} />}
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
      <div className="toast-zone" aria-live="polite">
        {flash && (
          <div key={flash.id} className={`toast toast-${flash.kind}`}>
            {flash.text}
          </div>
        )}
      </div>
    </div>
  );
}

function NavIcon({ d }: { d: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}
