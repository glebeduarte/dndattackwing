import type { ReactNode } from 'react';
import { tt } from '../i18n/t';

/* Cabeçalho comum das páginas internas: grupo do menu, título, uma linha de descrição,
   números de resumo e ações à direita. */
export function PageHead({ group, title, children, stats, actions }: {
  group: 'Montar' | 'Jogar' | 'Consultar';
  title: ReactNode;
  children?: ReactNode;
  stats?: [ReactNode, string][];
  actions?: ReactNode;
}) {
  return (
    <header className="ph">
      <div className="ph-main">
        <p className="ph-group">{tt(group)}</p>
        <h1>{title}</h1>
        {children && <p className="ph-desc">{children}</p>}
      </div>
      {(stats?.length || actions) && (
        <div className="ph-side">
          {stats && stats.length > 0 && (
            <dl className="ph-stats">
              {stats.map(([v, l]) => (
                <div key={l}><dt className="num">{v}</dt><dd>{l}</dd></div>
              ))}
            </dl>
          )}
          {actions && <div className="ph-actions">{actions}</div>}
        </div>
      )}
    </header>
  );
}
