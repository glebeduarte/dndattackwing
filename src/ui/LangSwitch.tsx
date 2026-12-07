import { isEn, otherLangUrl } from '../i18n/t';

/* Troca entre português e inglês. Recarrega a página, porque o idioma vem da URL. */
export function LangSwitch({ className = '' }: { className?: string }) {
  return (
    <a
      className={`lang-switch ${className}`}
      href={otherLangUrl()}
      hrefLang={isEn ? 'pt-BR' : 'en'}
      lang={isEn ? 'pt-BR' : 'en'}
      onClick={(e) => { e.preventDefault(); window.location.assign(otherLangUrl()); }}
      title={isEn ? 'Ver em português' : 'View in English'}
    >
      <span aria-hidden>{isEn ? 'PT' : 'EN'}</span> {isEn ? 'Português' : 'English'}
    </a>
  );
}
