import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useStore } from '../store';
import { SettingsDialog } from './Settings';
import { Mark } from './Mark';
export { Mark };

const navClass = ({ isActive }: { isActive: boolean }) => (isActive ? 'nav-item is-active' : 'nav-item');

/* O menu em três grupos, pelo que a pessoa quer fazer: montar a legião, jogar ou consultar.
   O PDF do livro fica na página de regras; Configurações vai para o rodapé do menu. */
const NAV_GROUPS: { title: string; items: { to: string; label: string; icon: string }[] }[] = [
  {
    title: 'Montar',
    items: [
      { to: '/construtor', label: 'Construtor', icon: 'M4 6h16M4 12h16M4 18h10' },
      { to: '/gerador', label: 'Gerador de legião', icon: 'M12 3v3m0 12v3M3 12h3m12 0h3M6 6l2 2m8 8 2 2M6 18l2-2m8-8 2-2' },
      { to: '/legioes', label: 'Legiões salvas', icon: 'M5 4h14v16l-7-4-7 4Z' },
    ],
  },
  {
    title: 'Jogar',
    items: [
      { to: '/jogar', label: 'Jogar contra a IA', icon: 'M7 4h10l3 6-8 10-8-10Zm-3 6h16M9 4l3 16 3-16' },
      { to: '/aventuras', label: 'Aventuras', icon: 'M4 5l5-2 6 2 5-2v16l-5 2-6-2-5 2Zm5-2v16m6-14v16' },
      { to: '/dano', label: 'Cartas de dano', icon: 'M6 3h9l3 3v15H6Zm3 7 6 6m0-6-6 6' },
    ],
  },
  {
    title: 'Consultar',
    items: [
      { to: '/regras', label: 'Regras do jogo', icon: 'M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4Zm4 4h6M9 12h6' },
      { to: '/leitor', label: 'Leitor de cartas', icon: 'M4 8h3l2-3h6l2 3h3v11H4Zm8 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z' },
      { to: '/colecoes', label: 'Coleções', icon: 'M4 7h16v13H4Zm2-3h12M8 11h8M8 15h5' },
    ],
  },
];

export function Shell({ children, topbar }: { children: ReactNode; topbar?: ReactNode }) {
  const { saved, flash, legion, name, settings, version } = useStore();
  void version;
  const total = legion.totalCost();
  const n = legion.creatures.length;
  const target = settings.target;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem('aw:nav') === 'min'; } catch { return false; } });
  const toggleNav = () => setCollapsed((v) => { try { localStorage.setItem('aw:nav', v ? 'full' : 'min'); } catch { /* */ } return !v; });
  const loc = useLocation();
  useEffect(() => setMenuOpen(false), [loc.pathname]);

  const nav = (
    <>
      <Link to="/" className="brand" aria-label="Início">
        <Mark light />
        <div>
          <span className="brand-name">Attack Wing</span>
          <span className="brand-sub">Portal de D&D Attack Wing</span>
        </div>
      </Link>
      <Link to="/construtor" className={`nav-legion${target != null && total > target ? ' is-over' : ''}${n ? '' : ' is-empty'}`} title={`${name}: ${total}${target != null ? ` de ${target}` : ''} pontos`}>
        <span className="nav-legion-ic" aria-hidden>{n || '+'}</span>
        <span className="nav-legion-txt">
          <b>{n ? name : 'Nenhuma legião aberta'}</b>
          <small>{n ? `${n} criatura${n > 1 ? 's' : ''} · ${total}${target != null ? ` de ${target}` : ''} pts` : 'Começar no construtor'}</small>
          {n > 0 && target != null && <i style={{ '--w': Math.min(1, total / target) } as React.CSSProperties} />}
        </span>
      </Link>
      <nav className="nav" aria-label="Principal">
        <NavLink to="/" end className={navClass}>
          <span className="nav-ic" title="Início"><NavIcon d="M4 11 12 4l8 7v9h-5v-6H9v6H4Z" /></span> <span className="nav-label">Início</span>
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
        Ferramenta de fã sem fins comerciais. D&D Attack Wing é da WizKids e da Wizards of the Coast. Textos e ícones das cartas pertencem aos seus donos.
      </p>
      <div className="nav-foot">
        <button className="nav-item" onClick={() => setSettingsOpen(true)}>
          <span className="nav-ic" title="Configurações"><NavIcon d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1" /></span> <span className="nav-label">Configurações</span>
        </button>
      </div>
    </>
  );

  return (
    <div className={`frame${collapsed ? ' is-collapsed' : ''}`}>
      <aside className="sidebar">
        {nav}
        <button className="nav-toggle" onClick={toggleNav} aria-label={collapsed ? 'Abrir o menu' : 'Recolher o menu'} title={collapsed ? 'Abrir o menu' : 'Recolher o menu'}>
          <NavIcon d={collapsed ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'} /> <span className="nav-label">Recolher</span>
        </button>
      </aside>
      <header className="topbar">
        <button className="menu-btn" aria-label="Abrir menu" onClick={() => setMenuOpen(true)}>
          <NavIcon d="M4 7h16M4 12h16M4 17h16" />
        </button>
        <Link to="/" className="topbar-brand"><Mark size={22} light /> Attack Wing</Link>
        <div className="topbar-slot">{topbar}</div>
      </header>
      <main className="sheet">{children}</main>

      {menuOpen && (
        <div className="menu-sheet" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="icon-btn menu-close" aria-label="Fechar menu" onClick={() => setMenuOpen(false)}>×</button>
          {nav}
        </div>
      )}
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
