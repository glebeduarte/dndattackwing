import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PRINT_SLOT_ABBR, type Creature, type Legion, type Upgrade } from '../engine/engine';
import { ALIGN_LABEL, ARC_LABEL, BASE_LABEL, CardText, GameIcon, ManeuverDial, SLOT_LABEL } from './bits';
import { useStore } from '../store';
import { useCardLang } from '../i18n/cards';
import { CreatureImage, UpgradeImage } from './CardImage';
import { tt } from '../i18n/t';

type Mode = 'simples' | 'cartas' | 'completa';
interface Player {
  name: string;
  email: string;
  date: string;
  event: string;
  mode: Mode;
}

const KEY = 'aw:player';
const readPlayer = (): Player => {
  try {
    const saved = { name: '', email: '', event: '', mode: 'simples', ...JSON.parse(localStorage.getItem(KEY) || '{}') };
    if (saved.mode === 'completa') saved.mode = 'cartas';
    return { ...saved, date: new Date().toLocaleDateString(tt("sv-SE")) };
  } catch {
    return { name: '', email: '', event: '', mode: 'simples', date: new Date().toLocaleDateString(tt("sv-SE")) };
  }
};

export function PrintDialog({ onClose, legion: lg, name: nm, subtitle }: { onClose(): void; legion?: Legion; name?: string; subtitle?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const store = useStore();
  const legion = lg ?? store.legion;
  const name = nm ?? store.name;
  const [p, setP] = useState<Player>(readPlayer);
  const [step, setStep] = useState<'form' | 'preview'>('form');
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const set = (k: keyof Player) => (e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, [k]: e.target.value });

  return (
    <dialog ref={ref} className={step === 'preview' ? 'dialog ps-preview-dlg' : 'dialog'} onClose={onClose} aria-labelledby="print-title">
      {step === 'preview' ? (
        <div className="dialog-body">
          <header className="dialog-head">
            <h2 id="print-title">{tt("Prévia da folha ·")} {p.mode === 'cartas' ? tt("cartas completas") : tt("só a lista")}</h2>
            <button type="button" className="icon-btn" aria-label={tt("Fechar")} onClick={() => ref.current?.close()}>×</button>
          </header>
          <div className="ps-preview-wrap">
            <div className="print-sheet is-preview">
              <SheetBody legion={legion} name={name} subtitle={subtitle} p={p} />
            </div>
          </div>
          <footer className="dialog-foot">
            <button type="button" className="btn btn-secondary" onClick={() => setStep('form')}>{tt("Voltar")}</button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                (window as any).__awPlayer = p;
                window.dispatchEvent(new Event('aw-player'));
                ref.current?.close();
                void printWhenReady();
              }}
            >{tt("Imprimir")}</button>
          </footer>
        </div>
      ) : (
      <form
        className="dialog-body"
        onSubmit={(e) => {
          e.preventDefault();
          try {
            localStorage.setItem(KEY, JSON.stringify({ name: p.name, email: p.email, event: p.event, mode: p.mode }));
          } catch {
            /* sem armazenamento */
          }
          setStep('preview');
        }}
      >
        <header className="dialog-head">
          <h2 id="print-title">{tt("Folha de legião")}</h2>
          <button type="button" className="icon-btn" aria-label={tt("Fechar")} onClick={() => ref.current?.close()}>×</button>
        </header>
        <div className="print-modes" role="radiogroup" aria-label={tt("Versão")}>
          {([
            ['simples', tt("Só a lista"), tt("Uma página com criaturas, melhorias e custos, para entregar no torneio.")],
            ['cartas', tt("Cartas completas"), tt("As cartas da legião no tamanho real, criatura seguida das melhorias, prontas para recortar e levar à mesa.")],
          ] as [Mode, string, string][]).map(([v, l, d]) => (
            <label key={v} className={p.mode === v ? 'style-card is-on' : 'style-card'}>
              <input type="radio" name="print-mode" value={v} checked={p.mode === v} onChange={() => setP({ ...p, mode: v })} />
              <strong>{l}</strong>
              <span>{d}</span>
            </label>
          ))}
        </div>
        <p className="muted">{tt("Os dados do jogador saem no topo da folha.")}</p>
        <div className="settings-grid">
          <label className="field"><span>{tt("Jogador")}</span><input value={p.name} onChange={set('name')} autoComplete="name" /></label>
          <label className="field"><span>E-mail</span><input type="email" value={p.email} onChange={set('email')} autoComplete="email" /></label>
          <label className="field"><span>{tt("Data")}</span><input type="date" value={p.date} onChange={set('date')} /></label>
          <label className="field"><span>{tt("Evento")}</span><input value={p.event} onChange={set('event')} /></label>
        </div>
        <footer className="dialog-foot">
          <button type="button" className="btn btn-secondary" onClick={() => ref.current?.close()}>{tt("Cancelar")}</button>
          <button className="btn btn-primary">{tt("Ver prévia")}</button>
        </footer>
      </form>
      )}
    </dialog>
  );
}

/* A folha em si: só aparece na impressão. */
export function PrintSheet(props: { legion?: import('../engine/engine').Legion; name?: string; subtitle?: string; mode?: Mode } = {}) {
  const store = useStore();
  const legion = props.legion ?? store.legion;
  const name = props.name ?? store.name;
  const [pp, setP] = useState<Player>(readPlayer);
  const p = props.mode ? { ...pp, mode: props.mode } : pp;
  useEffect(() => {
    const on = () => setP((window as any).__awPlayer ?? readPlayer());
    window.addEventListener('aw-player', on);
    return () => window.removeEventListener('aw-player', on);
  }, []);
  // Vai direto no body: a moldura do app inteira é escondida na impressão.
  return createPortal(
    <div className="print-sheet" aria-hidden>
      <SheetBody legion={legion} name={name} subtitle={props.subtitle} p={p} />
    </div>,
    document.body,
  );
}

function SheetBody({ legion, name, subtitle, p }: { legion: Legion; name: string; subtitle?: string; p: Player }) {
  const arts = legion.legionArtifacts();
  return (
    <>
      <header>
        <h1>{name}</h1>
        <p>{subtitle ?? tt("D&D Attack Wing · folha de legião")}</p>
        <dl>
          <div><dt>{tt("Jogador")}</dt><dd>{p.name || ' '}</dd></div>
          <div><dt>E-mail</dt><dd>{p.email || ' '}</dd></div>
          <div><dt>{tt("Data")}</dt><dd>{p.date || ' '}</dd></div>
          <div><dt>{tt("Evento")}</dt><dd>{p.event || ' '}</dd></div>
        </dl>
      </header>
      {p.mode === 'cartas' ? (
        <CardsSheet legion={legion} />
      ) : (
      <table>
        <thead>
          <tr><th>#</th><th>{tt("Carta")}</th><th>{tt("Slot")}</th><th className="num">{tt("Base")}</th><th className="num">{tt("Custo")}</th></tr>
        </thead>
        <tbody>
          {legion.creatures.map((c, i) => (
            <PrintCreature key={c.key} i={i} c={c} legion={legion} />
          ))}
        </tbody>
        <tfoot>
          {arts.length > 0 && (
            <tr><td /><td colSpan={3}>Artefatos: {arts.map((a) => a.name).join(', ')}</td><td /></tr>
          )}
          <tr><td /><td colSpan={3}><strong>{tt("Total da legião")}</strong> · {legion.totalCards()}  {tt("cartas")}</td><td className="num"><strong>{legion.totalCost()}</strong></td></tr>
        </tfoot>
      </table>
      )}
      {p.mode === 'completa' && <FullReference legion={legion} />}
    </>
  );
}

/** Espera as imagens da folha carregarem antes de abrir a impressão. */
async function printWhenReady() {
  await new Promise((r) => setTimeout(r, 80));
  const imgs = [...document.querySelectorAll<HTMLImageElement>('.print-sheet:not(.is-preview) img')];
  await Promise.race([
    Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : i.decode().catch(() => undefined)))),
    new Promise((r) => setTimeout(r, 8000)),
  ]);
  window.print();
}

/* Cartas completas: cada carta no tamanho real (63 x 88 mm), criatura e depois as melhorias dela. */
function CardsSheet({ legion }: { legion: Legion }) {
  return (
    <section className="ps-cards">
      <p className="ps-cards-total">{legion.creatures.length}  {tt("criaturas ·")} {legion.totalCards()}  {tt("cartas ·")} <strong>{legion.totalCost()} pts</strong></p>
      <div className="ps-cards-grid">
        {legion.creatures.flatMap((c) => [
          <CreatureImage key={c.key} c={c} legion={legion} className="ps-cardimg" eager />,
          ...c.equippedUpgrades().map((u) => <UpgradeImage key={`${c.key}-${u.key}`} u={u} c={c} legion={legion} className="ps-cardimg" eager />),
        ])}
      </div>
    </section>
  );
}

function PrintCreature({ c, i, legion }: { c: import('../engine/engine').Creature; i: number; legion: import('../engine/engine').Legion }) {
  return (
    <>
      <tr className="pc">
        <td>{i + 1}</td>
        <td><strong>{c.name}</strong>{c.originalAlignment ? ' (Evil)' : ''}</td>
        <td />
        <td className="num">{c.cost}</td>
        <td className="num"><strong>{c.totalCost(legion)}</strong></td>
      </tr>
      {c.equippedUpgrades().map((u) => (
        <tr key={u.key} className="pu">
          <td />
          <td>{u.name}</td>
          <td>{PRINT_SLOT_ABBR[c.upgrades[c.equipped.indexOf(u)]] ?? '*'}</td>
          <td />
          <td className="num">{u.costForCreature(c, legion)}</td>
        </tr>
      ))}
    </>
  );
}

/* Versão completa: cada criatura com tudo o que está na carta, seguida das suas melhorias. */
function FullReference({ legion }: { legion: Legion }) {
  return (
    <section className="ps-full">
      <h2 className="ps-full-title">{tt("Referência das cartas")}</h2>
      {legion.creatures.map((c, i) => (
        <PrintCreatureFull key={c.key} c={c} n={i + 1} legion={legion} />
      ))}
    </section>
  );
}

function PrintCreatureFull({ c, n, legion }: { c: Creature; n: number; legion: Legion }) {
  const tr = useCardLang();
  const d = c.data;
  const elements = c.elementsList();
  return (
    <article className="ps-creature">
      <header className="ps-c-head">
        <span className="ps-n">{n}</span>
        <div>
          <h3>{c.name}{c.unique ? ' ◆' : ''}</h3>
          <p>{tr.classtype(c.classtype)} · {d.set}, {d.wave}</p>
        </div>
        <div className="ps-c-cost">
          <strong>{c.totalCost(legion)}</strong>
          <span>{c.cost} + {c.upgradesCost(legion)} pts</span>
        </div>
      </header>

      <div className="ps-c-body">
        <div className="ps-c-main">
          <p className="ps-facts">
            <span>{tt("Nível")} <b>{c.level}</b></span>
            <span><GameIcon type={c.alignment} color size={14} /> {ALIGN_LABEL[c.alignment]}{c.originalAlignment ? ` (era ${ALIGN_LABEL[c.originalAlignment]})` : ''}</span>
            {elements.map((e) => <span key={e}><GameIcon type={e} color size={14} /> {e}</span>)}
            <span>{tt("Base")} {BASE_LABEL[c.base] ?? c.base}, {c.flyer ? 'voa' : 'terrestre'}</span>
          </p>
          <p className="ps-stats">
            <span><GameIcon type="pwv" color size={16} />  {tt("Ataque")} <b>{c.attack}</b></span>
            <span><GameIcon type="agility" color size={16} />  {tt("Agilidade")} <b>{c.agility}</b></span>
            <span><GameIcon type="health" color size={16} />  {tt("Vida")} <b>{c.health}</b></span>
            <span><GameIcon type="armor" color size={16} />  {tt("Armadura")} <b>{c.baseArmorWithUpgrades()}</b>{c.baseArmorWithUpgrades() !== c.armor ? tt(" (base {0})", c.armor) : ''}</span>
          </p>
          <p className="ps-line ps-attacks">
            <b>Ataques:</b>{' '}
            {d.primary_attacks.map((a, k) => (
              <span key={k}>{k > 0 ? '; ' : ''}{a.description}, {a.type === 'Melee' ? tt("corpo a corpo") : tt("à distância")}{tt(", arco")} {ARC_LABEL[a.arc] ?? a.arc}{tt(", alcance")} {a.range}</span>
            ))}
          </p>
          <p className="ps-line ps-icons">
            <b>{tt("Ações:")}</b> {c.actions.map((a) => <span key={a}><GameIcon type={a} size={14} /> {a}</span>)}
          </p>
          <p className="ps-line ps-icons">
            <b>Slots:</b> {c.upgrades.map((s, k) => <span key={k}><GameIcon type={s} size={14} /> {SLOT_LABEL[s] ?? s}</span>)}
          </p>
          {d.special && <div className="ps-text"><CardText text={tr.creatureText(c.uid, d.special)} iconSize={13} /></div>}
        </div>
        <div className="ps-dials">
          <ManeuverDial grid={c.movement?.flight} label={tt("Voo")} />
          <ManeuverDial grid={c.movement?.ground} label={tt("Solo")} />
        </div>
      </div>

      {c.equippedUpgrades().length > 0 && (
        <div className="ps-ups">
          {c.equippedUpgrades().map((u) => (
            <PrintUpgradeFull key={u.key} u={u} c={c} legion={legion} />
          ))}
        </div>
      )}
    </article>
  );
}

function PrintUpgradeFull({ u, c, legion }: { u: Upgrade; c: Creature; legion: Legion }) {
  const tr = useCardLang();
  const d = u.data;
  const slot = c.upgrades[c.equipped.indexOf(u)];
  const facts = [
    d.level ? tt("nível {0}+", d.level) : null,
    d.element ? d.element : null,
    d.range !== null && d.range !== undefined && d.range !== '' ? `alcance ${d.range}` : null,
    d.arc ? `arco ${ARC_LABEL[d.arc] ?? d.arc}` : null,
    d.area && d.area !== 'false' ? tt("área {0}", d.area) : null,
    d.dts ? `${d.dts} marcadores` : null,
    d.artifact ? `artefato${d.artifactSet ? ` ${d.artifactSet}` : ''}` : null,
    d.unique ? tt("única") : null,
  ].filter(Boolean);
  return (
    <div className="ps-up">
      <div className="ps-up-head">
        <GameIcon type={slot} size={18} title={SLOT_LABEL[slot] ?? slot} />
        <h4>{u.name}</h4>
        <span className="ps-up-class">{tr.classtype(u.classtype)}</span>
        <strong className="ps-up-cost">{u.costForCreature(c, legion)}</strong>
      </div>
      {facts.length > 0 && <p className="ps-up-facts">{facts.join(' · ')}</p>}
      <div className="ps-text"><CardText text={tr.upgradeText(u.uid, d.text)} iconSize={13} /></div>
    </div>
  );
}
