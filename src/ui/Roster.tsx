import { useEffect, useState } from 'react';
import { Link } from './router';
import { Creature, Upgrade } from '../engine/engine';
import { catalog, useStore } from '../store';
import { ALIGN_LABEL, GameIcon, SLOT_LABEL } from './bits';
import type { Selection } from './Catalog';
import { tt } from '../i18n/t';

/* Uid do upgrade sendo arrastado no catálogo, para marcar quem pode recebê-lo. */
function useDragging() {
  const [uid, setUid] = useState<number | null>(null);
  useEffect(() => {
    const on = (e: Event) => setUid((e as CustomEvent).detail ?? null);
    window.addEventListener('aw-drag', on);
    return () => window.removeEventListener('aw-drag', on);
  }, []);
  return uid;
}

interface RosterProps {
  onSlotClick(slot: string, c: Creature): void;
  focus?: { key: number; slot: string } | null;
  onPreview(s: Selection): void;
}

export function Roster({ onSlotClick, onPreview, focus }: RosterProps) {
  const { legion, mutate } = useStore();
  const dragging = useDragging();
  const [over, setOver] = useState(false);
  const probe = dragging !== null ? new Upgrade(catalog.upgradeByUid.get(dragging)!) : null;

  const dropCreature = (e: React.DragEvent) => {
    const uid = e.dataTransfer.getData('application/x-aw-creature');
    setOver(false);
    if (!uid) return;
    e.preventDefault();
    const d = catalog.creatureByUid.get(Number(uid));
    if (d) mutate((l) => l.addCreature(d), tt("{0} entrou na legião.", d.name));
  };

  return (
    <section
      className={`roster${over ? ' is-over' : ''}`}
      aria-label={tt("Criaturas da legião")}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/x-aw-creature')) {
          e.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
      }}
      onDrop={dropCreature}
    >
      {legion.creatures.length === 0 ? (
        <div className="roster-empty">
          <h2>{tt("A legião está vazia")}</h2>
          <p>{tt("Escolha criaturas no catálogo com o botão + ou arraste uma delas para cá. Depois troque para Upgrades e equipe cada criatura pelos números ao lado de cada carta, ou arrastando a carta até ela.")}</p>
          <StarterList />
        </div>
      ) : (
        legion.creatures.map((c, i) => (
          <RosterCard
            key={c.key}
            c={c}
            n={i + 1}
            dragState={probe ? (legion.canCreatureEquipUpgrade(c, probe) ? 'yes' : 'no') : null}
            onSlotClick={onSlotClick}
            focus={focus && focus.key === c.key ? focus.slot : null}
            onPreview={onPreview}
          />
        ))
      )}
    </section>
  );
}

/* Sugestões para começar: as criaturas do kit inicial. */
function StarterList() {
  const { mutate } = useStore();
  const starters = catalog.creatures.filter((c) => c.set === 'Starter').slice(0, 6);
  return (
    <ul className="starter">
      {starters.map((d) => (
        <li key={d.uid}>
          <button className="btn btn-secondary" onClick={() => mutate((l) => l.addCreature(d), tt("{0} entrou na legião.", d.name))}>
            {d.name} <span className="num muted">{d.cost} pts</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function RosterCard({ c, n, dragState, onSlotClick, onPreview, focus }: { c: Creature; n: number; dragState: 'yes' | 'no' | null; onSlotClick(s: string, c: Creature): void; onPreview(s: Selection): void; focus?: string | null }) {
  const { legion, mutate } = useStore();
  const [hot, setHot] = useState(false);
  const upgradesCost = c.upgradesCost(legion);
  const total = c.cost + upgradesCost;
  const elements = c.elementsList();
  const armor = c.baseArmorWithUpgrades();

  const onDrop = (e: React.DragEvent) => {
    const uid = e.dataTransfer.getData('application/x-aw-upgrade');
    setHot(false);
    if (!uid) return;
    e.preventDefault();
    e.stopPropagation();
    const d = catalog.upgradeByUid.get(Number(uid));
    if (d) mutate((l) => l.equip(c, d), tt("{0} equipado em {1}.", d.name, c.name));
  };

  return (
    <article
      className={`roster-card${focus ? ' is-focus' : ''}${dragState === 'yes' ? ' can-drop' : ''}${dragState === 'no' ? ' no-drop' : ''}${hot ? ' is-hot' : ''}`}
      aria-label={`${n}. ${c.name}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/x-aw-upgrade')) {
          e.preventDefault();
          setHot(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setHot(false);
      }}
      onDrop={onDrop}
    >
      <header className="rc-head">
        <span className="rc-n num">{n}</span>
        <div className="rc-title">
          <h3>
            <button className="link-btn" onClick={() => onPreview({ kind: 'creature', uid: c.uid })}>{c.name}</button>
            {c.unique && <span className="unique-mark" title={tt("Única")}> ◆</span>}
          </h3>
          <p className="rc-class">{c.classtype}</p>
        </div>
        <div className="rc-cost">
          <span className="rc-total num">{total}</span>
          <span className="rc-split num">{c.cost} + {upgradesCost}</span>
        </div>
        <button
          className="icon-btn"
          aria-label={tt("Remover {0} da legião", c.name)}
          title={tt("Remover da legião")}
          onClick={() => mutate((l) => l.removeCreature(c), tt("{0} saiu da legião.", c.name))}
        >
          ×
        </button>
      </header>

      <div className="rc-body">
        <div className="rc-facts">
          <div className="rc-badges">
            <span className="tag-level">{tt("Nível")} <span className="num">{c.level}</span></span>
            <span className="tag-icon">
              <GameIcon type={c.alignment} color size={20} title={ALIGN_LABEL[c.alignment]} />
              {ALIGN_LABEL[c.alignment]}
              {c.originalAlignment && <span className="muted"> (era {ALIGN_LABEL[c.originalAlignment]})</span>}
            </span>
            {elements.map((e) => (
              <span className="tag-icon" key={e}><GameIcon type={e} color size={20} />{e}</span>
            ))}
          </div>
          <div className="stats stats-sm">
            {([['pwv', c.attack, tt("Arma primária")], ['agility', c.agility, tt("Agilidade")], ['health', c.health, tt("Vida")], ['armor', armor, tt("Armadura")]] as const).map(([k, v, l]) => (
              <span className={`stat stat-${k}`} key={k} title={l}>
                <GameIcon type={k} color size={20} title={l} />
                <span className="num">{v}</span>
                {k === 'armor' && armor !== c.armor && <span className="stat-mod num">{armor > c.armor ? '+' : ''}{armor - c.armor}</span>}
              </span>
            ))}
          </div>
          <div className="icon-row" aria-label={tt("Barra de ações")}>
            {c.actions.map((a) => <GameIcon key={a} type={a} size={20} />)}
          </div>
          <EvilToken c={c} />
        </div>

        <ol className="slots" aria-label={tt("Slots de upgrade")}>
          {c.upgrades.map((slot, i) => {
            const u = c.equipped[i];
            return (
              <li key={i} className={`${u ? 'slot is-filled' : 'slot'}${!u && focus === slot ? ' is-focus' : ''}`}>
                <GameIcon type={slot} size={20} title={SLOT_LABEL[slot] ?? slot} />
                {u ? (
                  <>
                    <button className="slot-name link-btn" onClick={() => onPreview({ kind: 'upgrade', uid: u.uid })}>
                      {u.name}
                    </button>
                    <span className="slot-cost num">{u.costForCreature(c, legion)}</span>
                    <button
                      className="icon-btn icon-btn-sm"
                      aria-label={tt("Remover {0}", u.name)}
                      title={u.isDependedOn() ? tt("Usado por {0}", u.dependedOnBy.map((d) => d.name).join(', ')) : tt("Remover upgrade")}
                      onClick={() => mutate(() => c.unequipUpgrade(u, legion), tt("{0} removido de {1}.", u.name, c.name))}
                    >
                      ×
                    </button>
                  </>
                ) : (
                  <>
                    <button className="slot-empty" onClick={() => onSlotClick(slot, c)} title={tt("Ver as melhorias de {0} que cabem em {1}", SLOT_LABEL[slot] ?? slot, c.name)}>
                      <span>{SLOT_LABEL[slot] ?? slot}  {tt("livre")}</span>
                      <span className="slot-cta">{tt("Escolher carta →")}</span>
                    </button>
                    <span className="slot-cost num muted">–</span>
                    <span className="icon-btn-sm" aria-hidden />
                  </>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <footer className="rc-foot">
        <Link className="text-link" to={`/card/creature/${c.uid}`}>{tt("Página da carta")}</Link>
      </footer>
    </article>
  );
}

function EvilToken({ c }: { c: Creature }) {
  const { legion, mutate } = useStore();
  if (c.originalAlignment) {
    return (
      <button className="text-btn" onClick={() => mutate((l) => l.restoreAlignment(c), tt("{0} voltou a ser {1}.", c.name, ALIGN_LABEL[c.originalAlignment!]))}>
        
        {tt("Restaurar alinhamento")}
      </button>
    );
  }
  if ((legion.tokens.Evil ?? 0) > 0 && c.alignment !== 'Evil') {
    return (
      <button className="text-btn" onClick={() => mutate((l) => l.makeEvil(c), tt("{0} agora é Mau.", c.name))}>
        <GameIcon type="evil" color size={16} />  {tt("Usar marcador Evil")}
      </button>
    );
  }
  return null;
}
