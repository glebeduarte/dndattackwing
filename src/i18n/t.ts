// Idioma do site. O português fica nas rotas normais; o inglês, em /en.
// O idioma é decidido pela URL quando a página carrega e não muda sem recarregar.
// Os textos ficam escritos em português no código e passam por tt(): em inglês, tt() procura
// a tradução no dicionário (en.json, chaveado pelo texto em português) e, sem tradução, devolve o original.

export type SiteLang = 'pt' | 'en';

const isBrowser = typeof window !== 'undefined';

export const LANG: SiteLang = isBrowser && /^\/en(\/|$)/.test(window.location.pathname) ? 'en' : 'pt';
export const isEn = LANG === 'en';

// Em inglês, o dicionário carrega antes de qualquer módulo que use tt() (await no topo do módulo).
const dict: Record<string, string> = isEn ? ((await import('./en.json')).default as Record<string, string>) : {};

/** Texto no idioma do site. Os {0}, {1}... recebem os argumentos. */
export function tt(s: string, ...args: unknown[]): string {
  const out = isEn ? dict[s] ?? s : s;
  return args.length ? out.replace(/\{(\d+)\}/g, (m, i) => (Number(i) < args.length ? String(args[Number(i)]) : m)) : out;
}

/* ---------- rotas ---------- */

const PT_TO_EN: [string, string][] = [
  ['construtor', 'builder'],
  ['gerador', 'generator'],
  ['legioes', 'legions'],
  ['jogar', 'play'],
  ['aventuras', 'adventures'],
  ['dano', 'damage'],
  ['regras', 'rules'],
  ['aprender', 'learn'],
  ['leitor', 'reader'],
  ['colecoes', 'collections'],
  ['conta', 'account'],
  ['redefinir-senha', 'reset-password'],
  ['historico', 'history'],
];

function mapFirst(path: string, from: 0 | 1) {
  const m = /^\/([^/?#]+)(.*)$/.exec(path);
  if (!m) return path;
  const hit = PT_TO_EN.find((p) => p[from] === m[1]);
  return hit ? `/${hit[from === 0 ? 1 : 0]}${m[2]}` : path;
}

/** Caminho interno (em português) para o caminho do idioma do site, sem o /en. */
export function routePath(path: string) {
  return isEn && path.startsWith('/') ? mapFirst(path, 0) : path;
}

/** Caminho da URL (sem o /en) de volta para o caminho interno em português. */
export function internalPath(path: string) {
  return isEn ? mapFirst(path, 1) : path;
}

/** Endereço completo da mesma página no outro idioma. */
export function otherLangUrl() {
  if (!isBrowser) return '/';
  const { pathname, search, hash } = window.location;
  if (isEn) {
    const inner = pathname.replace(/^\/en/, '') || '/';
    return mapFirst(inner, 1) + search + hash;
  }
  const en = mapFirst(pathname, 0);
  return (en === '/' ? '/en' : `/en${en}`) + search + hash;
}

/** Endereço absoluto para compartilhar (link de legião etc.). */
export function siteUrl(path: string) {
  const base = isBrowser ? window.location.origin : '';
  return `${base}${isEn ? '/en' : ''}${routePath(path)}`;
}
