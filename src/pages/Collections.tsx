import { useEffect, useMemo, useState } from 'react';
import { PageHead } from '../ui/PageHead';
import { Link } from '../ui/router';
import type { CreatureData, UpgradeData } from '../engine/types';
import { catalog, useStore } from '../store';
import { Shell } from '../ui/Shell';
import { GameIcon, SLOT_LABEL } from '../ui/bits';
import { tt } from '../i18n/t';

/* Organizador das coleções: cada produto (caixa básica e expansões) agrupado pela onda em que saiu,
   com as miniaturas e todas as cartas que vêm na caixa, para consultar e separar as cartas físicas. */

type Group = { id: string; title: string; note: string; order: number };

function normWave(w: string | null | undefined): string {
  const s = String(w ?? '').trim();
  if (s === 'Wave 0' || s === 'Starter') return 'Starter';
  if (/^op\s*\d+/i.test(s)) return `OP ${s.replace(/\D/g, '')}`;
  if (/^Premium/.test(s)) return 'Premium';
  return s;
}

function groupOf(wave: string): Group {
  if (wave === 'Starter') return { id: 'starter', title: tt("Caixa básica"), note: 'Starter Set, 2014', order: 0 };
  const n = Number(wave.replace(/\D/g, ''));
  if (wave.startsWith('Wave')) return { id: `w${n}`, title: tt("Onda {0}", n), note: tt("Expansões vendidas no varejo"), order: n };
  if (wave.startsWith('Booster')) return { id: 'booster', title: tt("Booster de personagens"), note: tt("Heróis humanoides com cartas avulsas"), order: 50 };
  if (wave === 'Premium') return { id: 'premium', title: tt("Miniaturas premium"), note: tt("Peças grandes vendidas à parte"), order: 60 };
  if (wave === 'Grand Prize') return { id: 'grand', title: tt("Prêmio do Organized Play"), note: tt("Prêmio principal de torneio"), order: 99 };
  return { id: 'op', title: tt("Organized Play (torneios)"), note: tt("Kits mensais de loja, com prêmio de participação"), order: 90 };
}

interface Box {
  set: string;
  wave: string;
  creatures: CreatureData[];
  upgrades: UpgradeData[];
}

const KEY = 'aw:sorted';
const loadSorted = (): Record<string, boolean> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };

function buildBoxes(): Box[] {
  const map = new Map<string, Box>();
  const waveCount = new Map<string, Map<string, number>>();
  const add = (set: string, wave: string) => {
    const m = waveCount.get(set) ?? new Map();
    m.set(wave, (m.get(wave) ?? 0) + 1);
    waveCount.set(set, m);
  };
  for (const c of catalog.creatures) add(c.set, normWave(c.wave));
  for (const u of catalog.upgrades) add(u.set, normWave(u.wave));
  // "OP Participation" muda de mês para mês: separa pela onda de OP
  const key = (set: string, wave: string) => (set === 'OP Participation' ? `${set}|${wave}` : set);
  const waveOf = (set: string, wave: string) => {
    if (set === 'OP Participation') return wave;
    const m = waveCount.get(set)!;
    return [...m.entries()].sort((a, b) => b[1] - a[1])[0][0];
  };
  const get = (set: string, wave: string) => {
    const k = key(set, wave);
    if (!map.has(k)) map.set(k, { set: set === 'OP Participation' ? tt("Kit de participação {0}", wave) : set, wave: waveOf(set, wave), creatures: [], upgrades: [] });
    return map.get(k)!;
  };
  for (const c of catalog.creatures) get(c.set, normWave(c.wave)).creatures.push(c);
  for (const u of catalog.upgrades) get(u.set, normWave(u.wave)).upgrades.push(u);
  return [...map.values()];
}

const SET_PT: Record<string, string> = { Starter: tt("Caixa básica") };

/* Capas que já existem no portal, ligadas à miniatura de cada caixa. */
const COVER: Record<string, string> = {
  Starter: '/aventuras/galadaeros.svg', 'Green Dragon': '/aventuras/claugiyliamatar.svg', Wraith: '/aventuras/maximilian.svg',
  'Sun Elf Wizard': '/aventuras/nymmestra.svg', 'Frost Giant': '/aventuras/jarl-horn.svg', 'Dwarven Ballista': '/aventuras/balista.svg', Hobgoblin: '/aventuras/zhentarim.svg',
  'Sun Elf Troop': '/aventuras/harper-elfo.svg', 'Aarakocra Troop': '/aventuras/aarakocra.svg', 'Black Shadow Dragon': '/aventuras/umberlis.svg',
  'Movanic Deva': '/aventuras/sarpiel.svg', Wyvern: '/aventuras/blackthorn.svg', Harpy: '/aventuras/sycorax.svg', 'Silver Dragon': '/aventuras/vakka.svg',
  'Gold Dragon': '/aventuras/pacatus.svg', Gargoyle: '/aventuras/malebolge.svg', 'Stone Giant': '/aventuras/ancoram.svg',
  'Drow Elf Ranger': '/aventuras/drizzt.svg', 'Young Bronze Dragon': '/aventuras/eyruaad.svg', 'Red Dracolich': '/aventuras/maurghoros.svg',
  'Red Dracolich 2': '/aventuras/maurghoros.svg', 'Black Shadow Dragon 2': '/aventuras/umberlis.svg',
  'Adult Brass Dragon': '/aventuras/janic.svg', Griffon: '/aventuras/borion.svg', 'Earth Cult Warrior': '/aventuras/pedra-sagrada.svg',
  'Young Black Dragon': '/home/vuthala.webp',
};

export function CollectionsPage() {
  const { settings, setSettings } = useStore();
  const boxes = useMemo(buildBoxes, []);
  const [q, setQ] = useState('');
  const [only, setOnly] = useState<'todas' | 'minhas'>('todas');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [sorted, setSorted] = useState<Record<string, boolean>>(loadSorted);
  useEffect(() => { document.title = tt("Coleções · Attack Wing"); }, []);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(sorted)); } catch { /* */ } }, [sorted]);

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const g = new Map<string, { group: Group; boxes: Box[] }>();
    for (const b of boxes) {
      const baseSet = b.set.startsWith(tt('Kit de participação')) ? 'OP Participation' : b.set;
      if (only === 'minhas' && settings.sets[baseSet] === false) continue;
      if (term) {
        const hay = [b.set, ...b.creatures.map((c) => c.name), ...b.upgrades.map((u) => u.name)].join(' ').toLowerCase();
        if (!hay.includes(term)) continue;
      }
      const gr = groupOf(b.wave);
      if (!g.has(gr.id)) g.set(gr.id, { group: gr, boxes: [] });
      g.get(gr.id)!.boxes.push(b);
    }
    for (const v of g.values()) v.boxes.sort((a, b) => a.wave.localeCompare(b.wave, 'en', { numeric: true }) || b.creatures.length - a.creatures.length || a.set.localeCompare(b.set));
    return [...g.values()].sort((a, b) => a.group.order - b.group.order);
  }, [boxes, q, only, settings.sets]);

  const totalCards = boxes.reduce((t, b) => t + b.creatures.length + b.upgrades.length, 0);
  const sortedCount = Object.values(sorted).filter(Boolean).length;
  const toggle = (id: string) => setSorted((s) => ({ ...s, [id]: !s[id] }));
  const boxKey = (b: Box) => b.set;

  // A onda que está no topo da tela fica marcada no índice.
  const [activeGroup, setActiveGroup] = useState('');
  useEffect(() => {
    const els = groups.map(({ group }) => document.getElementById(`g-${group.id}`)).filter(Boolean) as HTMLElement[];
    if (!els.length || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setActiveGroup(e.target.id.slice(2));
    }, { rootMargin: '-15% 0px -75% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [groups]);

  return (
    <Shell>
      <div className="col-page">
        <PageHead group="Consultar" title={tt("Coleções")} stats={[[boxes.length, 'produtos'], [totalCards, 'cartas'], [sortedCount, 'separadas']]}>
          
          {tt("A caixa básica e todas as expansões, agrupadas pela onda em que saíram. Marque as cartas já separadas para organizar a sua coleção física.")}
        </PageHead>

        <div className="col-tools no-print">
          <input type="search" className="col-search" placeholder={tt("Buscar caixa, criatura ou carta")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={tt("Buscar")} />
          <div className="col-seg" role="group" aria-label={tt("Quais coleções")}>
            <button className={only === 'todas' ? 'is-on' : ''} onClick={() => setOnly('todas')}>{tt("Todas")}</button>
            <button className={only === 'minhas' ? 'is-on' : ''} onClick={() => setOnly('minhas')}>{tt("Só as que tenho")}</button>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => setOpen(Object.fromEntries(boxes.map((b) => [boxKey(b), true])))}>{tt("Abrir todas")}</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setOpen({})}>{tt("Fechar todas")}</button>
          <button className="btn btn-ghost btn-sm" onClick={() => window.print()}>{tt("Imprimir checklist")}</button>
        </div>

        <div className="col-layout">
        <nav className="col-jump no-print" aria-label={tt("Ir para a onda")}>
          {groups.map(({ group, boxes: list }) => {
            const n = list.length;
            return (
              <a key={group.id} href={`#g-${group.id}`} className={activeGroup === group.id ? 'is-active' : undefined} aria-current={activeGroup === group.id ? 'location' : undefined}
                onClick={(e) => { e.preventDefault(); document.getElementById(`g-${group.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
                <span>{group.title}</span><small className="num">{n}</small>
              </a>
            );
          })}
        </nav>
        <div className="col-groups">

        {groups.map(({ group, boxes: list }) => (
          <section key={group.id} id={`g-${group.id}`} className="col-group">
            <h2>{group.title} <small>{group.note} · {list.length}  {tt("produto(s)")}</small></h2>
            <div className="col-boxes">
              {list.map((b) => {
                const k = boxKey(b);
                const ids = [...b.creatures.map((c) => `c${c.uid}`), ...b.upgrades.map((u) => `u${u.uid}`)];
                const done = ids.filter((id) => sorted[id]).length;
                const isOpen = !!open[k] || !!q.trim();
                const baseSet = b.set.startsWith(tt('Kit de participação')) ? 'OP Participation' : b.set;
                const owned = settings.sets[baseSet] !== false;
                const minis = b.creatures.filter((c) => c.unique || b.creatures.length <= 2);
                return (
                  <article key={k} className={`col-box${done === ids.length && ids.length ? ' is-done' : ''}`}>
                    <header className="col-box-head" onClick={() => setOpen((o) => ({ ...o, [k]: !isOpen }))}>
                      <div className="col-head-main">
                      {COVER[b.set] ? <img className="col-cover" src={COVER[b.set]} alt="" loading="lazy" /> : <span className="col-cover col-cover-empty" aria-hidden><img src="/brand-dragon-light.png" width={28} height={28} alt="" /></span>}
                      <div>
                        <h3>{SET_PT[b.set] ?? b.set}</h3>
                        <p className="muted">
                          {b.wave === 'Starter' ? tt('Caixa básica') : tt('Onda {0}', b.wave.replace('Wave ', ''))} · {b.creatures.length}  {tt("carta(s) de criatura ·")} {b.upgrades.length}  {tt("melhoria(s)")}
                        </p>
                        {b.creatures.length > 0 && <p className="col-minis">Miniaturas: {[...new Set((minis.length ? minis : b.creatures).map((c) => c.name.replace(/\s+\d+$/, '')))].join(', ')}</p>}
                      </div>
                      </div>
                      <div className="col-box-side">
                        <div className="col-progress" aria-label={tt("{0} de {1} separadas", done, ids.length)}><span style={{ width: `${ids.length ? (done / ids.length) * 100 : 0}%` }} /></div>
                        <span className="num muted">{done}/{ids.length}</span>
                        <span className="col-caret" aria-hidden>{isOpen ? '▾' : '▸'}</span>
                      </div>
                    </header>
                    {(
                      <div className={`col-box-body${isOpen ? '' : ' is-collapsed'}`}>
                        <div className="col-row-tools no-print">
                          <label className="check"><input type="checkbox" checked={owned} onChange={(e) => setSettings({ sets: { ...settings.sets, [baseSet]: e.target.checked } })} /> <span>{tt("Tenho esta coleção")}</span></label>
                          <button className="text-btn" onClick={() => setSorted((s) => ({ ...s, ...Object.fromEntries(ids.map((id) => [id, true])) }))}>{tt("Marcar todas como separadas")}</button>
                          <button className="text-btn" onClick={() => setSorted((s) => ({ ...s, ...Object.fromEntries(ids.map((id) => [id, false])) }))}>{tt("Desmarcar")}</button>
                        </div>
                        {b.creatures.length > 0 && (
                          <>
                            <h4>{tt("Criaturas")}</h4>
                            <ul className="col-cards">
                              {[...b.creatures].sort((x, y) => x.uid - y.uid).map((c) => (
                                <li key={c.uid} className={sorted[`c${c.uid}`] ? 'is-sorted' : ''}>
                                  <input type="checkbox" checked={!!sorted[`c${c.uid}`]} onChange={() => toggle(`c${c.uid}`)} aria-label={`${c.name} separada`} />
                                  <GameIcon type={c.alignment} color size={20} />
                                  <Link to={`/card/creature/${c.uid}`} className="col-name">{c.name}</Link>
                                  <span className="col-type">{c.classtype}{c.unique ? tt(" · única") : ''}</span>
                                  <span className="col-meta num">{tt("Nv")} {c.level} · {c.cost}  {tt("pts · base")} {c.base === 'Large' ? 'grande' : c.base === 'Huge' ? 'enorme' : 'pequena'}</span>
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                        {b.upgrades.length > 0 && (
                          <>
                            <h4>{tt("Melhorias")}</h4>
                            <ul className="col-cards">
                              {[...b.upgrades].sort((x, y) => x.uid - y.uid).map((u) => (
                                <li key={u.uid} className={sorted[`u${u.uid}`] ? 'is-sorted' : ''}>
                                  <input type="checkbox" checked={!!sorted[`u${u.uid}`]} onChange={() => toggle(`u${u.uid}`)} aria-label={`${u.name} separada`} />
                                  <GameIcon type={u.upgrade} size={20} title={SLOT_LABEL[u.upgrade]} />
                                  <Link to={`/card/upgrade/${u.uid}`} className="col-name">{u.name}</Link>
                                  <span className="col-type">{SLOT_LABEL[u.upgrade] ?? u.upgrade}{u.unique ? tt(" · única") : ''}{u.artifact ? tt(" · artefato") : ''}</span>
                                  <span className="col-meta num">{u.cost} pts</span>
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ))}
        </div>
        </div>
      </div>
    </Shell>
  );
}
