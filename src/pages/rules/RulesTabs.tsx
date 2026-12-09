import { Link } from '../../ui/router';
import { tt } from '../../i18n/t';

/** Troca entre o tutorial passo a passo e o guia de consulta, no topo das duas páginas de regras. */
export function RulesTabs({ on }: { on: 'tutorial' | 'guia' }) {
  return (
    <nav className="rg-modes" aria-label={tt("Modo")}>
      <Link to="/regras/tutorial" className={on === 'tutorial' ? 'is-on' : ''} aria-current={on === 'tutorial' ? 'page' : undefined}>
        <span>{tt("Tutorial passo a passo")}</span><small>{tt("Para aprender do zero, com ilustrações animadas")}</small>
      </Link>
      <Link to="/regras" className={on === 'guia' ? 'is-on' : ''} aria-current={on === 'guia' ? 'page' : undefined}>
        <span>{tt("Guia de consulta")}</span><small>{tt("Todas as regras numa página, para tirar dúvidas")}</small>
      </Link>
    </nav>
  );
}
