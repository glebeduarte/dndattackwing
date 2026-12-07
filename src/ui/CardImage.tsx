import type { Creature, Legion, Upgrade } from '../engine/engine';
import { officialCardSrc } from './OfficialCard';
import { ALIGN_LABEL, CardText, GameIcon, SLOT_LABEL } from './bits';
import { useCardLang } from '../i18n/cards';
import { tt } from '../i18n/t';

/** A carta como imagem (oficial ou custom). Sem digitalização, desenha uma carta de texto do mesmo tamanho. */
export function CreatureImage({ c, legion, className = '', eager = false }: { c: Creature; legion?: Legion; className?: string; eager?: boolean }) {
  const tr = useCardLang();
  const src = officialCardSrc('creature', c.uid);
  if (src) return <img className={`cimg ${className}`} src={src} alt={tt("Carta de {0}", c.name)} width={375} height={525} loading={eager ? "eager" : "lazy"} decoding="async" />;
  return (
    <div className={`cimg cimg-text cimg-creature ${className}`} role="img" aria-label={tt("Carta de {0}", c.name)}>
      <div className="cimg-head">
        <span className="cimg-cost">{c.cost}</span>
        <strong>{c.name}</strong>
        <GameIcon type={c.alignment} color size={16} title={ALIGN_LABEL[c.alignment]} />
      </div>
      <p className="cimg-sub">{tr.classtype(c.classtype)}  {tt("· nível")} {c.level}</p>
      <p className="cimg-stats">
        <span><GameIcon type="pwv" color size={14} /> {c.attack}</span>
        <span><GameIcon type="agility" color size={14} /> {c.agility}</span>
        <span><GameIcon type="health" color size={14} /> {c.health}</span>
        <span><GameIcon type="armor" color size={14} /> {c.armor}</span>
      </p>
      <div className="cimg-body">{c.data.special ? <CardText text={tr.creatureText(c.uid, c.data.special)} iconSize={12} /> : <p>{tt("Sem habilidade especial.")}</p>}</div>
      <p className="cimg-foot">{c.actions.map((a) => <GameIcon key={a} type={a} size={14} />)}{legion ? <b>{c.totalCost(legion)} pts</b> : null}</p>
    </div>
  );
}

export function UpgradeImage({ u, c, legion, className = '', eager = false }: { u: Upgrade; c?: Creature; legion?: Legion; className?: string; eager?: boolean }) {
  const tr = useCardLang();
  const src = officialCardSrc('upgrade', u.uid);
  if (src) return <img className={`cimg ${className}`} src={src} alt={tt("Carta de {0}", u.name)} width={375} height={525} loading={eager ? "eager" : "lazy"} decoding="async" />;
  const slot = u.data.upgrade as string;
  return (
    <div className={`cimg cimg-text cimg-upgrade ${className}`} role="img" aria-label={tt("Carta de {0}", u.name)}>
      <div className="cimg-head">
        <span className="cimg-cost">{c && legion ? u.costForCreature(c, legion) : u.data.cost}</span>
        <strong>{u.name}</strong>
        <GameIcon type={slot} size={16} title={SLOT_LABEL[slot] ?? slot} />
      </div>
      <p className="cimg-sub">{tr.classtype(u.classtype)}</p>
      <div className="cimg-body"><CardText text={tr.upgradeText(u.uid, u.data.text)} iconSize={12} /></div>
    </div>
  );
}
