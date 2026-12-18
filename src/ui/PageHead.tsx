import type { ReactNode } from 'react';
import { tt } from '../i18n/t';

/* Título bicolor do design system: a primeira palavra em dourado, o resto em branco.
   Só age sobre texto simples; outros nós passam como vieram. */
export function TwoTone({ children }: { children: ReactNode }) {
  if (typeof children !== 'string') return <>{children}</>;
  const i = children.indexOf(' ');
  if (i < 0) return <span className="gold">{children}</span>;
  return <><span className="gold">{children.slice(0, i)}</span>{children.slice(i)}</>;
}

/* Cabeçalho comum das páginas internas: grupo do menu, título, uma linha de descrição,
   números de resumo e ações à direita. */
export function PageHead({ group, title, children, stats, actions }: {
  group: 'Montar' | 'Jogar' | 'Consultar' | 'Conta';
  title: ReactNode;
  children?: ReactNode;
  stats?: [ReactNode, string][];
  actions?: ReactNode;
}) {
  return (
    <header className="ph">
      <div className="ph-main">
        <p className="ph-group">{tt(group)}</p>
        <h1><TwoTone>{title}</TwoTone></h1>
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
