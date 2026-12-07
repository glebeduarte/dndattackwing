import type { Insight } from '../engine/insight';
import { tt } from '../i18n/t';

/** Leitura tática: combinações, atritos, oportunidades e o papel de cada criatura. */
export function InsightView({ insight, compact = false }: { insight: Insight; compact?: boolean }) {
  const { combos, conflicts, opportunities, cards } = insight;
  return (
    <div className={`insight${compact ? ' is-compact' : ''}`}>
      {combos.length > 0 && (
        <section className="ins-block ins-good"><h3>{tt("Sinergias entre as cartas")}</h3><ul>{combos.map((x) => <li key={x}>{x}</li>)}</ul></section>
      )}
      {conflicts.length > 0 && (
        <section className="ins-block ins-risk"><h3>{tt("Atritos")}</h3><ul>{conflicts.map((x) => <li key={x}>{x}</li>)}</ul></section>
      )}
      {opportunities.length > 0 && (
        <section className="ins-block"><h3>{tt("Quando a legião rende mais")}</h3><ul>{opportunities.map((x) => <li key={x}>{x}</li>)}</ul></section>
      )}
      {!compact && (
        <section className="ins-block">
          <h3>{tt("Criatura por criatura")}</h3>
          <div className="ins-cards">
            {cards.map((c) => (
              <article key={c.key} className="ins-card">
                <header><strong>{c.name}</strong><span>{c.share}{tt("% dos pontos")}</span></header>
                <p className="ins-role">{c.role}</p>
                <p className="ins-eff">{c.efficiency}</p>
                {c.uses.length > 0 && <ul>{c.uses.map((u) => <li key={u}>{u}</li>)}</ul>}
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
