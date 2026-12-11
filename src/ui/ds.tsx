import { useState, type ReactNode } from 'react';
import { Link } from './router';
import { tt } from '../i18n/t';
import { TwoTone } from './PageHead';

/* Componentes do design system "Attack Wing" (tema Noite). Estilos nas classes aw-* de styles.css.
   Referência: o artifact "Attack Wing" (design system), seção Componentes. */

/** Etiqueta curta: vermelha (destaque), dourada (categoria), neutra ou de estado. */
export function Tag({ tone = 'dragon', children }: { tone?: 'dragon' | 'gold' | 'quiet' | 'positive' | 'negative' | 'warning'; children: ReactNode }) {
  return <span className={`aw-tag${tone === 'dragon' ? '' : ` aw-tag-${tone}`}`}>{children}</span>;
}

/** Moldura dourada de cantos chanfrados em volta de uma ilustração. */
export function Frame({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`aw-frame ${className}`}>{children}</div>;
}

/** Abertura de seção: sobrancelha, título bicolor e parágrafo. Centralizada por padrão. */
export function SectionHeader({ eyebrow, title, id, children, align = 'center' }: {
  eyebrow?: string; title: string; id?: string; children?: ReactNode; align?: 'center' | 'left';
}) {
  return (
    <header className={`aw-section-head${align === 'left' ? ' is-left' : ''}`}>
      {eyebrow && <p className="aw-eyebrow">{eyebrow}</p>}
      <h2 id={id} className="aw-display aw-h2"><TwoTone>{title}</TwoTone></h2>
      {children && <p className="aw-lead">{children}</p>}
    </header>
  );
}

/** Faixa de aviso acima do cabeçalho. Some quando a pessoa fecha e lembra da escolha. */
export function PromoBar({ id, children }: { id: string; children: ReactNode }) {
  const key = `aw:promo:${id}`;
  const [open, setOpen] = useState(() => {
    try { return localStorage.getItem(key) !== 'off'; } catch { return true; }
  });
  if (!open) return null;
  return (
    <div className="aw-promo" role="region" aria-label={tt("Aviso")}>
      <span className="aw-promo-text">{children}</span>
      <button className="aw-promo-x" onClick={() => { setOpen(false); try { localStorage.setItem(key, 'off'); } catch { /* sem armazenamento */ } }}>
        {tt("Fechar")}
      </button>
    </div>
  );
}

export interface FeedItem { href: string; title: string; kicker: string; meta: string; img: string | null }

/** Painel rebaixado com abas de pílula e lista: destaque emoldurado à esquerda, lista à direita. */
export function NewsPanel({ tabs, all, more }: {
  tabs: { key: string; label: string; items: FeedItem[] }[];
  all?: string;
  more: { href: string; label: string };
}) {
  const [cur, setCur] = useState(tabs[0]?.key);
  const list = tabs.find((t) => t.key === cur)?.items ?? [];
  const [lead, ...rest] = list;
  return (
    <section className="aw-panel aw-news">
      <div className="aw-panel-head">
        <Link className="aw-link" to={more.href}>{more.label} <Arrow /></Link>
        <div className="aw-seg" role="tablist" aria-label={all}>
          {tabs.map((t) => (
            <button key={t.key} role="tab" aria-selected={t.key === cur} onClick={() => setCur(t.key)}>{t.label}</button>
          ))}
        </div>
      </div>
      <div className="aw-news-body" role="tabpanel">
        {lead && (
          <Link className="aw-news-lead" to={lead.href}>
            <Frame><span className="aw-news-cover">{lead.img && <img src={lead.img} alt="" loading="lazy" />}</span></Frame>
            <span className="aw-kicker">{lead.kicker}</span>
            <span className="aw-news-title">{lead.title}</span>
            {lead.meta && <span className="aw-caption">{lead.meta}</span>}
          </Link>
        )}
        <div className="aw-feed">
          {rest.map((it) => (
            <Link key={it.href} to={it.href}>
              <span className="aw-thumb">{it.img && <img src={it.img} alt="" loading="lazy" />}</span>
              <span>
                <span className="aw-kicker">{it.kicker}</span>
                <h5>{it.title}</h5>
                {it.meta && <span className="aw-caption">{it.meta}</span>}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Os quatro atributos da criatura em selos com a cor da carta. Rótulo sempre visível. */
export function StatSeals({ attack, agility, health, armor, compact }: {
  attack?: number | string; agility?: number | string; health?: number | string; armor?: number | string; compact?: boolean;
}) {
  const s: [string, string, number | string | undefined][] = [
    ['attack', tt("Ataque"), attack], ['agility', tt("Agilidade"), agility], ['hp', tt("Vida"), health], ['armor', tt("Armadura"), armor],
  ];
  return (
    <div className={`aw-stats${compact ? ' is-compact' : ''}`}>
      {s.filter(([, , v]) => v !== undefined && v !== null).map(([k, l, v]) => (
        <div key={k} className={`aw-stat aw-stat-${k}`} title={l}>
          <b aria-label={`${l} ${v}`}>{v}</b>
          {!compact && <span aria-hidden>{l}</span>}
        </div>
      ))}
    </div>
  );
}

export const Arrow = () => (
  <svg className="aw-icon" viewBox="0 0 24 24" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
