import { KIND_LABEL, type DamageCard } from '../data/damage';
import { tt } from '../i18n/t';

export function DamageCardView({ card, big }: { card: DamageCard; big?: boolean }) {
  return (
    <article className={`dmg-card${big ? ' is-big' : ''}`} data-kind={card.kind}>
      <h3>{card.name}</h3>
      <p className="dmg-pt">{card.pt}</p>
      <div className="dmg-rule"><span>✦</span></div>
      <div className="dmg-text">
        {card.tokens ? <p>{tt("Coloque")} {card.tokens}  {tt("⧗ nesta carta. Quando o último marcador sair, vire a carta para baixo.")}</p> : null}
        {card.now ? <p>{card.now}</p> : null}
        {card.effect ? <p><b>{tt("Efeito contínuo:")}</b> {card.effect}</p> : null}
        {card.action ? <p><b>{tt("Ação:")}</b> {card.action}</p> : null}
      </div>
      <footer>{KIND_LABEL[card.kind]}</footer>
    </article>
  );
}

