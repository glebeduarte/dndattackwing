import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Shell } from '../ui/Shell';
import { PageHead } from '../ui/PageHead';
import { TableBoard } from '../ui/TableBoard';
import { DamageCardView } from '../ui/DamageCard';
import { catalog, useStore } from '../store';
import { loadLegionFromCode, type Legion } from '../engine/engine';
import { generateLegions } from '../engine/generator';
import { damageById } from '../data/damage';
import { ACTION_NAME, COLOR_NAME, availableManeuvers, maneuverLabel, type AtkFace, type DefFace, type Maneuver, type Unit } from '../engine/opponent';
import { canAct, canBarAct, cardActions, restrictions, whyNoAttack } from '../engine/damage';
import { creatureActions } from '../engine/abilities';
import {
  activateNext, activationOrder, allPlanned, aiChooseAttack, attackOptions, combatOrder, destroyedPoints, endRound, left, newGame, playerAction,
  resolveAttack, startPlanning, winner, type AttackReport, type Game, type GameEvent, type PlayerAction,
} from '../engine/match';

/* Jogo digital contra a IA: a mesa é virtual, o app move as bases e rola os dados.
   A IA gira os discos dela no começo de cada rodada, antes de você escolher os seus, e só olha a mesa. */

const KEY = 'aw:game';
const load = (): Game | null => { try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null; } catch { return null; } };
const save = (g: Game | null) => { try { if (g) localStorage.setItem(KEY, JSON.stringify(g)); else localStorage.removeItem(KEY); } catch { /* sem armazenamento */ } };
const COSTS_KEY = 'aw:game-costs';

const GLYPH = ['↰', '↖', '↑', '↗', '↱', '⤺'];
const FACE_ICON: Record<string, string | null> = { hit: 'hit', crit: 'critical', eye: 'concentrate', blank: null, dodge: 'dodge' };

function Dice({ faces, kind }: { faces: (AtkFace | DefFace)[]; kind: 'atk' | 'def' }) {
  return (
    <div className="ai-dice">
      {faces.length === 0 && <span className="muted">nenhum dado</span>}
      {faces.map((f, i) => (
        <span key={i} className={`ai-die ai-die-${kind}${f === 'crit' ? ' is-crit' : ''}`} title={f}>{FACE_ICON[f] ? <img src={`/icons/${FACE_ICON[f]}.png`} alt={f} width={22} height={22} /> : null}</span>
      ))}
    </div>
  );
}

const ATK_POOL: AtkFace[] = ['hit', 'hit', 'hit', 'crit', 'eye', 'eye', 'blank', 'blank'];
const DEF_POOL: DefFace[] = ['dodge', 'dodge', 'dodge', 'eye', 'eye', 'blank', 'blank', 'blank'];

/** Dados que chacoalham trocando de face antes de parar no resultado. `from` marca os que já estavam parados (rerrolagem). */
function RollingDice({ faces, kind, from, onDone }: { faces: (AtkFace | DefFace)[]; kind: 'atk' | 'def'; from?: (AtkFace | DefFace)[]; onDone?(): void }) {
  const pool = kind === 'atk' ? ATK_POOL : DEF_POOL;
  const moving = faces.map((f, i) => !from || from[i] !== f || (from[i] === 'blank' || from[i] === 'eye'));
  const [shown, setShown] = useState<(AtkFace | DefFace)[]>(() => faces.map((f, i) => (moving[i] ? pool[0] : f)));
  const [rolling, setRolling] = useState(true);
  useEffect(() => {
    const t0 = performance.now(), dur = 900;
    const id = setInterval(() => {
      if (performance.now() - t0 > dur) { clearInterval(id); setShown(faces); setRolling(false); setTimeout(() => onDone?.(), 350); return; }
      setShown(faces.map((f, i) => (moving[i] ? pool[Math.floor(Math.random() * pool.length)] : f)));
    }, 70);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="ai-dice">
      {faces.length === 0 && <span className="muted">nenhum dado</span>}
      {shown.map((f, i) => (
        <span key={i} className={`ai-die ai-die-${kind}${rolling && moving[i] ? ' is-rolling' : ''}${!rolling && moving[i] ? ' is-landed' : ''}${!rolling && f === 'crit' ? ' is-crit' : ''}`} style={{ animationDelay: `${i * 40}ms` }}>
          {FACE_ICON[f] ? <img src={`/icons/${FACE_ICON[f]}.png`} alt={rolling ? '' : f} width={22} height={22} /> : null}
        </span>
      ))}
    </div>
  );
}

function Flash({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'crit' | 'good' }) {
  return <p className={`rl-flash is-${tone}`}>{children}</p>;
}

/** O ataque contado em etapas: rola o ataque, mostra, rola a defesa, mostra o resultado. */
function AnimatedReport({ r, onDone }: { r: AttackReport; onDone(): void }) {
  // beat por alvo: 0 rolando ataque, 1 rerrolagem, 2 esperando defesa, 3 rolando defesa, 4 resultado
  const [hit, setHit] = useState(0);
  const [beat, setBeat] = useState(0);
  const h = r.hits[hit];
  const finished = !h || hit >= r.hits.length;
  useEffect(() => { if (finished) onDone(); }, [finished, onDone]);
  useEffect(() => {
    if (h && beat === 0 && (h.effect || (h.atk.length === 0 && h.first.length === 0))) setBeat(4);
  }, [h, beat]);
  const next = () => { if (hit + 1 < r.hits.length) { setHit(hit + 1); setBeat(0); } else setHit(r.hits.length); };
  const defender = r.side === 'me' ? 'A IA' : 'Você';
  const rerolled = h && h.first.length > 0;
  const crits = h ? h.atk.filter((f) => f === 'crit').length : 0;
  return (
    <div className="gm-report">
      <h3><span className={`ai-name${r.side === 'me' ? ' is-me' : ''}`}>{r.attacker}</span> usa {r.weapon}</h3>
      {r.text && <p>{r.text}</p>}
      {r.hits.slice(0, hit).map((x, i) => (
        <p key={i} className="rl-done"><strong>{x.target}:</strong> {x.effect ?? (x.normal + x.crit === 0 ? 'sem dano' : `${x.normal} normal${x.crit ? ` + ${x.crit} crítico(s)` : ''}`)}</p>
      ))}
      {h && (
        <div className="ai-hit">
          <h4>Contra {h.target}{r.hits.length > 1 ? <span className="muted"> · alvo {hit + 1} de {r.hits.length}</span> : null}</h4>
          {h.effect ? <p>{h.effect}</p> : h.atk.length === 0 && h.first.length === 0 ? <p className="muted">Ataque sem rolagem de dados.</p> : (
            <>
              <p className="muted">Ataque · {h.atk.length} dado(s)</p>
              {beat === 0 && <RollingDice key="a0" faces={rerolled ? h.first : h.atk} kind="atk" onDone={() => setBeat(rerolled ? 1 : 2)} />}
              {beat === 1 && <><Dice faces={h.first} kind="atk" /><Flash>Rerrolagem: os dados sem efeito voltam a rolar.</Flash><RollingDice key="a1" faces={h.atk} from={h.first} kind="atk" onDone={() => setBeat(2)} /></>}
              {beat >= 2 && <Dice faces={h.atk} kind="atk" />}
              {beat >= 2 && crits > 0 && <Flash tone="crit">{crits} crítico(s) no ataque!</Flash>}
              {beat === 2 && (
                <div className="ai-actions"><button className="btn btn-primary" autoFocus onClick={() => setBeat(3)}>{defender === 'Você' ? 'Rolar a sua defesa' : 'Rolar a defesa da IA'}</button></div>
              )}
              {beat >= 3 && <p className="muted">Defesa · {h.def.length} dado(s)</p>}
              {beat === 3 && <RollingDice key="d" faces={h.def} kind="def" onDone={() => setBeat(4)} />}
              {beat >= 4 && <Dice faces={h.def} kind="def" />}
            </>
          )}
          {beat >= 4 && (
            <div className="rl-result">
              {!h.effect && h.notes.length > 0 && <ul className="ai-mods">{h.notes.map((n, k) => <li key={k}>{n}</li>)}</ul>}
              {!h.effect && <p className="ai-result">{h.normal + h.crit === 0 ? `${h.target} não sofre dano.` : `${h.target} sofre ${h.normal} dano normal${h.crit ? ` e ${h.crit} crítico(s)` : ''}.`}{h.blocked ? ` A Armadura parou ${h.blocked}.` : ''}</p>}
              {!h.effect && h.crit > 0 && <Flash tone="crit">Dano crítico: {h.target} compra carta de dano virada para cima.</Flash>}
              {!h.effect && h.normal + h.crit === 0 && h.atk.some((f) => f === 'hit' || f === 'crit') && <Flash tone="good">Defesa total!</Flash>}
              <div className="ai-actions"><button className="btn btn-primary" autoFocus onClick={next}>{hit + 1 < r.hits.length ? 'Próximo alvo' : 'Ver o resultado'}</button></div>
            </div>
          )}
        </div>
      )}
      {finished && r.drawn.length > 0 && (
        <div className="ai-drawn">
          <p className="ai-kicker">Cartas de dano compradas</p>
          <div className="ai-drawn-list">
            {r.drawn.map((d, i) => (
              <div key={i} className="ai-drawn-item"><DamageCardView card={damageById(d.card)} /><p><strong>{d.unit}</strong> · {d.note}</p></div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Tile({ on, onClick, children, sub, disabled }: { on?: boolean; onClick(): void; children: ReactNode; sub?: string; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} className={`ai-tile${on ? ' is-on' : ''}`} aria-pressed={on} onClick={onClick}>
      <span className="ai-tile-main">{children}</span>
      {sub && <span className="ai-tile-sub">{sub}</span>}
    </button>
  );
}

function UnitRow({ u, active, onClick }: { u: Unit; active?: boolean; onClick?(): void }) {
  const pct = (left(u) / u.health) * 100;
  return (
    <button type="button" className={`ai-chip side-${u.side}${u.alive ? '' : ' is-dead'}${active ? ' is-viewed' : ''}`} onClick={onClick}>
      <div className="ai-chip-top"><strong>{u.name}</strong><span className="num muted">Nv {u.level}</span></div>
      <div className="ai-bar"><span style={{ width: `${pct}%` }} /></div>
      <div className="ai-chip-meta">
        <span className="num">{left(u)}/{u.health} vida</span>
        {u.flyer && <span>{u.air ? 'no ar' : 'no solo'}</span>}
        {u.tokens.dodge && <img src="/icons/dodge.png" alt="Esquiva" title="Esquiva" width={16} height={16} />}
        {u.tokens.target && <img src="/icons/target.png" alt="Alvo" title="Alvo" width={16} height={16} />}
        {u.tokens.concentrate && <img src="/icons/concentrate.png" alt="Concentração" title="Concentração" width={16} height={16} />}
        {u.tokens.exhausted && <span className="ai-tag">exausta</span>}
        {!u.alive && <span className="ai-tag">derrotada</span>}
      </div>
      {u.alive && !!u.cards?.length && (
        <ul className="ai-cards">{u.cards.map((c) => <li key={c.key}>{damageById(c.id).pt}{c.tokens ? ` ${'⧗'.repeat(c.tokens)}` : ''}</li>)}</ul>
      )}
      {u.alive && !!u.specials?.length && (
        <ul className="ai-specials">{u.specials.map((s) => <li key={s.uid} className={s.spent ? 'is-spent' : s.ready > 0 ? 'is-wait' : ''}>{s.name}{s.spent ? ' · usada' : s.ready > 0 ? ` · ${s.ready} rodada(s)` : ''}</li>)}</ul>
      )}
    </button>
  );
}

/* ---------- preparação ---------- */

function Setup({ onStart }: { onStart(g: Game, costs: Record<string, number>): void }) {
  const { legion, saved, code, replace, notify } = useStore();
  const [mine, setMine] = useState<string>(legion.creatures.length ? 'atual' : saved[0]?.id ?? '');
  const [style, setStyle] = useState<'equilibrada' | 'elite' | 'enxame'>('equilibrada');
  const myLegion = useMemo(() => {
    if (mine === 'atual') return loadLegionFromCode(code, catalog).legion;
    const s = saved.find((x) => x.id === mine);
    return s ? loadLegionFromCode(s.code, catalog).legion : null;
  }, [mine, code, saved]);
  const quick = () => {
    const g = generateLegions(catalog, { points: 120, style: 'equilibrada', alignment: 'qualquer', element: '', dragonsOnly: false, sets: null, initiative: false, seed: Date.now() % 100000 }, 40, 1)[0];
    if (!g) return notify('error', 'Não foi possível gerar uma legião agora.');
    replace(g.legion, 'Legião gerada'); setMine('atual');
  };
  const start = () => {
    if (!myLegion?.creatures.length) return;
    const points = myLegion.totalCost();
    const ai: Legion | undefined = generateLegions(catalog, { points, style, alignment: 'qualquer', element: '', dragonsOnly: false, sets: null, initiative: false, seed: Date.now() % 100000 }, 40, 1)[0]?.legion;
    if (!ai) return notify('error', 'Não foi possível montar a legião da IA.');
    const g = newGame(myLegion, ai);
    const costs: Record<string, number> = {};
    myLegion.creatures.forEach((c, i) => { costs[`me${i}`] = c.totalCost(myLegion); });
    ai.creatures.forEach((c, i) => { costs[`ai${i}`] = c.totalCost(ai); });
    onStart(g, costs);
  };
  return (
    <div className="ai-setup">
      <section className="ai-card">
        <h2>1. A sua legião</h2>
        {!legion.creatures.length && !saved.length ? (
          <div className="ai-empty">
            <p>Você ainda não tem uma legião. Escolha como começar:</p>
            <div className="ai-empty-opts">
              <button type="button" className="ai-empty-opt is-main" onClick={quick}><b>Gerar uma legião para mim</b><span>120 pontos, equilibrada, pronta para jogar agora</span></button>
              <Link className="ai-empty-opt" to="/construtor"><b>Montar no construtor</b><span>Escolha cada criatura e upgrade</span></Link>
              <Link className="ai-empty-opt" to="/gerador"><b>Usar o gerador</b><span>Responda estilo, foco e história</span></Link>
            </div>
          </div>
        ) : (
          <>
            <div className="ai-tiles">
              {legion.creatures.length > 0 && <Tile on={mine === 'atual'} onClick={() => setMine('atual')} sub={`${legion.totalCost()} pontos`}>Legião aberta no construtor</Tile>}
              {saved.map((s) => <Tile key={s.id} on={mine === s.id} onClick={() => setMine(s.id)} sub={`${s.cost} pontos`}>{s.name}</Tile>)}
            </div>
            {myLegion && <p className="muted">{myLegion.creatures.map((c) => c.name).join(', ')}</p>}
            <p className="ai-more"><button type="button" className="text-link" onClick={quick}>Gerar outra legião de 120 pontos</button> · <Link className="text-link" to="/construtor">Abrir o construtor</Link></p>
          </>
        )}
      </section>
      <section className="ai-card">
        <h2>2. A legião da IA</h2>
        <p className="muted">A IA monta uma legião com os mesmos pontos da sua.</p>
        <div className="ai-tiles">
          {([['elite', 'Elite', 'poucas criaturas fortes'], ['equilibrada', 'Equilibrada', 'meio-termo'], ['enxame', 'Enxame', 'muitas criaturas']] as const).map(([v, l, d]) => (
            <Tile key={v} on={style === v} onClick={() => setStyle(v)} sub={d}>{l}</Tile>
          ))}
        </div>
      </section>
      <p className="muted">A iniciativa fica com a legião de menos pontos. No empate, sorteio.</p>
      <button className="btn btn-primary ai-go" onClick={start} disabled={!myLegion?.creatures.length}>Começar a partida</button>
    </div>
  );
}

/* ---------- relatório de ataque ---------- */

function Report({ r }: { r: AttackReport }) {
  return (
    <div className="gm-report">
      <h3><span className={`ai-name${r.side === 'me' ? ' is-me' : ''}`}>{r.attacker}</span> usa {r.weapon}</h3>
      {r.text && <p>{r.text}</p>}
      {r.hits.map((h, i) => (
        <div key={i} className="ai-hit">
          <h4>Contra {h.target}</h4>
          {h.effect ? <p>{h.effect}</p> : (
            <>
              {h.first.length > 0 && <><p className="muted">Primeira rolagem</p><Dice faces={h.first} kind="atk" /></>}
              <p className="muted">Ataque</p><Dice faces={h.atk} kind="atk" />
              <p className="muted">Defesa · {h.dodges} esquiva(s)</p><Dice faces={h.def} kind="def" />
              {h.notes.length > 0 && <ul className="ai-mods">{h.notes.map((n, k) => <li key={k}>{n}</li>)}</ul>}
              <p className="ai-result">{h.normal + h.crit === 0 ? `${h.target} não sofre dano.` : `${h.target} sofre ${h.normal} dano normal${h.crit ? ` e ${h.crit} crítico(s)` : ''}.`}{h.blocked ? ` A Armadura parou ${h.blocked}.` : ''}</p>
            </>
          )}
        </div>
      ))}
      {r.drawn.length > 0 && (
        <div className="ai-drawn">
          <p className="ai-kicker">Cartas de dano compradas</p>
          <div className="ai-drawn-list">
            {r.drawn.map((d, i) => (
              <div key={i} className="ai-drawn-item"><DamageCardView card={damageById(d.card)} /><p><strong>{d.unit}</strong> · {d.note}</p></div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- palco central ---------- */

const ICON_OF: Record<string, string> = { Dodge: 'dodge', Target: 'target', Concentrate: 'concentrate' };

function BigManeuver({ m }: { m?: Maneuver }) {
  if (!m) return <div className="st-mv mv-w"><span>—</span></div>;
  return (
    <div className={`st-mv mv-${m.color}`}>
      <span className="st-mv-glyph">{m.speed === 0 ? '●' : m.speed === -1 ? '↓' : GLYPH[m.col]}</span>
      <span className="st-mv-speed num">{Math.abs(m.speed)}</span>
    </div>
  );
}

/** O que acabou de acontecer, no centro da tela, até você continuar. */
function Stage({ ev, report, onNext, nextLabel, anim }: { ev?: GameEvent | null; report?: AttackReport | null; onNext(): void; nextLabel: string; anim?: boolean }) {
  const [ready, setReady] = useState(!anim || !report || report.hits.length === 0);
  const done = useCallback(() => setReady(true), []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && ready && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); onNext(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onNext, ready]);
  let body: ReactNode = null;
  let tone = 'neutral';
  if (report) {
    tone = report.side;
    body = anim ? <AnimatedReport r={report} onDone={done} /> : <Report r={report} />;
  } else if (ev?.kind === 'phase') {
    body = <div className="st-phase"><h2>{ev.title}</h2><p>{ev.sub}</p></div>;
  } else if (ev?.kind === 'move') {
    tone = ev.side;
    body = (
      <div className="st-move">
        <p className="st-kicker">{ev.side === 'ai' ? 'A IA revela o disco' : 'Você revela o disco'}</p>
        <h2>{ev.name}</h2>
        <div className="st-move-row">
          <BigManeuver m={ev.plan} />
          <div>
            <p className="st-big">{ev.plan ? maneuverLabel(ev.plan) : 'Ficou parada'}</p>
            {ev.plan && <p className="muted">Manobra {COLOR_NAME[ev.plan.color]}{ev.plan.color === 'r' ? ': recebe exaustão' : ev.plan.color === 'g' ? ': tira a exaustão' : ''}</p>}
            {ev.over ? <p className="st-warn">Voou por cima de uma criatura no solo e seguiu em linha reta até passar da base.</p> : ev.bumped && <p className="st-warn">Bateu em outra base e parou antes. A ação continua valendo.</p>}
            {ev.off && <p className="st-warn">Saiu da mesa e foi derrotada.</p>}
          </div>
        </div>
        {ev.side === 'ai' && ev.action && (
          <div className="st-action">
            {ev.actionKey && ICON_OF[ev.actionKey] && <img src={`/icons/${ICON_OF[ev.actionKey]}.png`} alt="" width={40} height={40} />}
            <p><span className="st-kicker">Ação</span><br /><strong>{ev.action.replace(/^ação:? ?/, '').replace(/^\w/, (c) => c.toUpperCase())}</strong></p>
          </div>
        )}
        {ev.side === 'me' && !ev.off && <p className="st-next">Agora escolha a ação de {ev.name}.</p>}
      </div>
    );
  }
  if (!body) return null;
  return (
    <div className={`st-veil${ev?.kind === 'move' && ev.path.length > 1 && !report ? ' is-late' : ''}`} role="dialog" aria-modal="false" aria-live="polite">
      <div className={`st-card tone-${tone}${report ? ' is-wide' : ''}`} key={report ? `r${report.attacker}${report.weapon}` : ev?.seq}>
        {body}
        {ready && <div className="st-foot"><button className="btn btn-primary" autoFocus onClick={onNext}>{nextLabel}</button><span className="muted">ou Enter</span></div>}
      </div>
    </div>
  );
}

/** Todos os discos virando juntos, os seus e os da IA. */
function Reveal({ g, onDone, onBack }: { g: Game; onDone(): void; onBack(): void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); onDone(); } if (e.key === 'Escape') onBack(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onDone, onBack]);
  const row = (side: 'me' | 'ai') => g.units.filter((u) => u.side === side && u.alive).map((u, i) => {
    const m = side === 'me' ? g.myPlans[u.id] ?? undefined : u.plan;
    return (
      <div key={u.id} className="rv-disc" style={{ animationDelay: `${0.5 + i * 0.12}s` }}>
        <div className="rv-face rv-back"><span>?</span></div>
        <div className="rv-face rv-front"><BigManeuver m={m} /><small>{m ? maneuverLabel(m) : 'parada'}</small></div>
        <p>{u.name}</p>
      </div>
    );
  });
  return (
    <div className="st-veil" role="dialog" aria-live="polite">
      <div className="st-card is-wide rv-card">
        <p className="st-kicker">Rodada {g.round} · os discos são revelados</p>
        <h3>Legião da IA</h3><div className="rv-row">{row('ai')}</div>
        <h3>Sua legião</h3><div className="rv-row">{row('me')}</div>
        <div className="st-foot"><button className="btn btn-ghost" onClick={onBack}>Voltar e trocar</button><button className="btn btn-primary" autoFocus onClick={onDone}>Começar a ativação</button><span className="muted">ou Enter</span></div>
      </div>
    </div>
  );
}

const ACT_DESC: Record<string, string> = {
  Target: 'Recebe uma ficha de Alvo. No ataque desta rodada, você rola de novo os brancos e os olhos.',
  Concentrate: 'Recebe uma ficha de Concentração. Transforma os olhos em acertos no ataque ou em esquivas na defesa.',
  Dodge: 'Recebe uma ficha de Esquiva. Soma 1 esquiva ao rolar a defesa.',
};

/* ---------- disco ---------- */

function Dial({ u, value, onPick }: { u: Unit; value: Maneuver | null | undefined; onPick(m: Maneuver | null): void }) {
  const all = availableManeuvers(u);
  const speeds = [...new Set(all.map((m) => m.speed))].sort((a, b) => b - a);
  const blocked = (m: Maneuver) => u.tokens.exhausted && m.color === 'r' && u.uid !== 5701;
  return (
    <div className="gm-dial">
      <table className="tb-dial">
        <tbody>
          {speeds.map((sp) => (
            <tr key={sp}>
              <th className="num">{Math.abs(sp)}</th>
              {[0, 1, 2, 3, 4, 5].map((col) => {
                const mv = all.find((m) => m.speed === sp && m.col === col);
                const on = !!value && value.speed === mv?.speed && value.col === mv?.col;
                return (
                  <td key={col}>
                    {mv && <button type="button" disabled={blocked(mv)} className={`tb-mv mv-${mv.color}${on ? ' is-on' : ''}`} title={`${maneuverLabel(mv)}, ${COLOR_NAME[mv.color]}${blocked(mv) ? ' (exausta)' : ''}`} onClick={() => onPick(mv)}>{sp === 0 ? '●' : sp === -1 ? '↓' : GLYPH[col]}</button>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {value && <p className="gm-pick">{maneuverLabel(value)} · {COLOR_NAME[value.color]}</p>}
      {u.tokens.exhausted && <p className="muted">Exausta: manobras vermelhas bloqueadas.</p>}
    </div>
  );
}

/* ---------- partida ---------- */

export function GamePage() {
  const { settings, setSettings } = useStore();
  const [g, setG] = useState<Game | null>(load);
  const [history, setHistory] = useState<Game[]>([]);
  const [costs, setCosts] = useState<Record<string, number>>(() => { try { return JSON.parse(localStorage.getItem(COSTS_KEY) || '{}'); } catch { return {}; } });
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => save(g), [g]);

  const update = (fn: (x: Game) => void) => setG((cur) => {
    if (!cur) return cur;
    setHistory((h) => [...h.slice(-19), cur]);
    const next: Game = JSON.parse(JSON.stringify(cur));
    fn(next);
    return next;
  });
  const undo = () => setHistory((h) => { if (!h.length) return h; setG(h[h.length - 1]); return h.slice(0, -1); });

  // No combate, a IA ataca sozinha quando chega a vez dela.
  const order = g ? (g.phase === 'combate' ? combatOrder(g) : g.phase === 'ativar' ? activationOrder(g) : []) : [];
  const cur = g && g.phase === 'combate' ? order[g.step] : undefined;
  // Na ativação, a próxima criatura entra sozinha quando o palco está livre.
  useEffect(() => {
    if (!g || g.phase !== 'ativar' || g.event || g.awaitingAction) return;
    const t = setTimeout(() => update((x) => activateNext(x)), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.phase, g?.event, g?.awaitingAction, g?.step]);

  useEffect(() => {
    if (!g || g.phase !== 'combate' || g.report || g.event || !cur) return;
    if (cur.side === 'ai' || !attackOptions(g, cur).length) {
      update((x) => {
        const u = x.units.find((y) => y.id === cur.id)!;
        if (u.side === 'ai') {
          const o = aiChooseAttack(x, u);
          x.report = o ? resolveAttack(x, u.id, o) : { attacker: u.name, side: 'ai', weapon: 'nenhum ataque', hits: [], drawn: [], text: whyNoAttack(u) || 'Nenhuma criatura sua está no arco e no alcance dela.' };
        } else {
          x.report = { attacker: u.name, side: 'me', weapon: 'nenhum ataque', hits: [], drawn: [], text: whyNoAttack(u) || 'Nenhuma criatura da IA está no arco e no alcance dela.' };
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.phase, g?.step, g?.report, g?.event, cur?.id]);

  const [pend, setPend] = useState<{ a: PlayerAction; title: string; desc: string; icon?: string } | null>(null);
  const [reveal, setReveal] = useState(false);
  const dismiss = () => setG((c) => (c ? { ...c, event: null } : c));

  const nextAttack = () => update((x) => {
    x.report = null;
    if (x.step + 1 < combatOrder(x).length) x.step += 1;
    else endRound(x);
  });

  const head = (
    <PageHead group="Jogar" title="Jogar contra a IA" actions={g ? (
      <>
        <button className="btn btn-ghost" aria-pressed={settings.diceAnim !== false} onClick={() => setSettings({ diceAnim: settings.diceAnim === false })} title="Liga ou desliga a animação dos dados">{settings.diceAnim === false ? 'Dados: sem animação' : 'Dados: animados'}</button>
        <button className="btn btn-ghost" disabled={!history.length} onClick={undo}>Desfazer</button>
        <button className="btn btn-ghost" onClick={() => { if (confirm('Encerrar esta partida?')) { setG(null); setHistory([]); } }}>Nova partida</button>
      </>
    ) : undefined}>
      Uma partida completa na mesa virtual. Você gira os discos das suas criaturas, escolhe as ações e os ataques. A IA decide as manobras dela antes de você, olhando só a mesa, e o app rola todos os dados.
    </PageHead>
  );

  if (!g) {
    return <Shell><div className="ai-page">{head}<Setup onStart={(ng, c) => { setG(ng); setCosts(c); try { localStorage.setItem(COSTS_KEY, JSON.stringify(c)); } catch { /* */ } setHistory([]); }} /></div></Shell>;
  }

  const mine = g.units.filter((u) => u.side === 'me');
  const theirs = g.units.filter((u) => u.side === 'ai');
  const selU = g.units.find((u) => u.id === sel);
  const awaiting = g.units.find((u) => u.id === g.awaitingAction);
  const ghosts = g.phase === 'planejar' ? Object.entries(g.myPlans).filter(([, m]) => m).map(([id, m]) => ({ id, m: m! })) : [];
  const phases: [Game['phase'], string][] = [['posicionar', 'Posicionar'], ['planejar', 'Planejamento'], ['ativar', 'Ativação'], ['combate', 'Combate']];

  let panel: ReactNode = null;
  if (g.phase === 'posicionar') {
    panel = (
      <section className="ai-card ai-ask">
        <p className="ai-kicker">Antes da primeira rodada</p>
        <h2>Posicione as suas criaturas</h2>
        <p>Arraste as suas bases dentro da sua área (a faixa verde, no sul da mesa) e gire pelo círculo branco à frente delas. A IA já está posicionada ao norte.</p>
        <p className="muted">Iniciativa: {g.initiative === 'me' ? 'sua' : 'da IA'}.</p>
        <div className="ai-actions"><button className="btn btn-primary" onClick={() => update((x) => startPlanning(x))}>Começar a rodada 1</button></div>
      </section>
    );
  } else if (g.phase === 'planejar') {
    const live = mine.filter((u) => u.alive);
    const pick = selU && selU.side === 'me' && selU.alive ? selU : live.find((u) => g.myPlans[u.id] === undefined) ?? live[0];
    const idx = pick ? live.findIndex((u) => u.id === pick.id) : -1;
    const done = live.filter((u) => g.myPlans[u.id]).length;
    const choose = (m: Maneuver) => {
      update((x) => { x.myPlans[pick!.id] = m; });
      const nxt = live.find((u, i) => i > idx && !g.myPlans[u.id]) ?? live.find((u) => u.id !== pick!.id && !g.myPlans[u.id]);
      setTimeout(() => setSel(nxt?.id ?? pick!.id), 350);
    };
    panel = (
      <section className="ai-card ai-ask">
        <p className="ai-kicker">Rodada {g.round} · Planejamento</p>
        <div className="pl-steps" aria-label="Discos">
          {live.map((u, i) => (
            <button key={u.id} type="button" className={`pl-step${pick?.id === u.id ? ' is-on' : ''}${g.myPlans[u.id] ? ' is-done' : ''}`} onClick={() => setSel(u.id)} title={u.name}>
              <span className="num">{i + 1}</span>
            </button>
          ))}
          <span className="pl-count">{done} de {live.length} discos</span>
        </div>
        <div className="ai-sealed">
          {theirs.filter((u) => u.alive).map((u) => <div key={u.id} className="ai-disc" title="Disco da IA, fechado"><span>?</span><small>{u.name}</small></div>)}
        </div>
        {pick && (
          <div className="pl-now">
            <p className="st-kicker">Disco {idx + 1} de {live.length}</p>
            <h2>{pick.name} <span className="muted">· {pick.flyer && pick.air ? 'voo' : 'solo'}</span></h2>
            {restrictions(pick).length > 0 && <p className="ai-restrict"><strong>Cartas de dano:</strong> {restrictions(pick).join(' · ')}.</p>}
            {pick.flyer && (
              <div className="pl-alt">
                <button type="button" className={pick.air ? 'is-on' : ''} onClick={() => update((x) => { x.units.find((z) => z.id === pick.id)!.air = true; delete x.myPlans[pick.id]; })}>No ar</button>
                <button type="button" className={!pick.air ? 'is-on' : ''} onClick={() => update((x) => { x.units.find((z) => z.id === pick.id)!.air = false; delete x.myPlans[pick.id]; })}>No solo</button>
              </div>
            )}
            <Dial u={pick} value={g.myPlans[pick.id]} onPick={(m) => m && choose(m)} />
            <p className="muted">O gabarito e a posição final aparecem na mesa. Toque em outra manobra para trocar.</p>
          </div>
        )}
        <div className="ai-actions">
          <button className="btn btn-primary btn-lg" disabled={!allPlanned(g)} onClick={() => setReveal(true)}>
            {allPlanned(g) ? 'Revelar os discos' : `Faltam ${live.length - done} disco(s)`}
          </button>
        </div>
        {reveal && <Reveal g={g} onBack={() => setReveal(false)} onDone={() => { setReveal(false); update((x) => { x.phase = 'ativar'; x.step = 0; x.feed = []; x.awaitingAction = null; x.eventSeq = (x.eventSeq ?? 0) + 1; x.event = { kind: 'phase', seq: x.eventSeq, title: `Rodada ${x.round} · Ativação`, sub: 'Do nível mais baixo para o mais alto, cada criatura se move e faz uma ação.' }; }); }} />}
      </section>
    );
  } else if (g.phase === 'ativar' && awaiting) {
    const bar = canBarAct(awaiting) && !awaiting.tokens.exhausted ? awaiting.actions.filter((a) => ['Dodge', 'Target', 'Concentrate'].includes(a)) : [];
    const act = (a: PlayerAction) => { setPend(null); update((x) => playerAction(x, a)); };
    panel = (
      <section className="ai-card ai-ask">
        <p className="ai-kicker">Ativação · rodada {g.round}</p>
        <Feed lines={g.feed} />
        <h2>Ação de <span className="ai-name is-me">{awaiting.name}</span></h2>
        {restrictions(awaiting).length > 0 && <p className="ai-restrict"><strong>Cartas de dano:</strong> {restrictions(awaiting).join(' · ')}.</p>}
        {!canAct(awaiting) ? <p className="ai-callout">Atordoada: ela não faz ação.</p> : awaiting.tokens.exhausted ? <p className="ai-callout">Exausta: ela não faz ação nesta rodada.</p> : (
          pend ? (
            <div className="act-confirm">
              <div className="act-head">{pend.icon && <img src={`/icons/${pend.icon}.png`} alt="" width={44} height={44} />}<strong>{pend.title}</strong></div>
              <p>{pend.desc}</p>
              <div className="ai-actions"><button className="btn btn-ghost" onClick={() => setPend(null)}>Voltar</button><button className="btn btn-primary" autoFocus onClick={() => act(pend.a)}>Confirmar</button></div>
            </div>
          ) :
          <div className="ai-tiles ai-tiles-sm">
            {bar.map((a) => <Tile key={a} onClick={() => setPend({ a: { kind: 'bar', action: a }, title: ACTION_NAME[a], desc: ACT_DESC[a] ?? '', icon: a === 'Target' ? 'target' : a === 'Dodge' ? 'dodge' : 'concentrate' })}><img src={`/icons/${a === 'Target' ? 'target' : a === 'Dodge' ? 'dodge' : 'concentrate'}.png`} alt="" width={26} height={26} /> {ACTION_NAME[a]}</Tile>)}
            {creatureActions(awaiting).map((c) => <Tile key={c.id} onClick={() => setPend({ a: { kind: 'creature', id: c.id }, title: c.label, desc: 'Ação especial da criatura. Usando ela, a criatura não ataca nesta rodada.' })} sub="ela não ataca nesta rodada">{c.label}</Tile>)}
            {cardActions(awaiting).map((c) => <Tile key={c.key} onClick={() => setPend({ a: { kind: 'card', key: c.key }, title: c.label, desc: c.roll ? 'Usa a ação para tentar se livrar da carta de dano: rola um dado e, se der certo, a carta vira para baixo.' : 'Usa a ação para virar esta carta de dano para baixo. O efeito dela acaba, mas o dano continua contando.' })}>{c.label}</Tile>)}
          </div>
        )}
        {!pend && <><p className="muted">Toque numa ação para ver o que ela faz antes de confirmar.</p>
        <div className="ai-actions"><button className="btn btn-ghost" onClick={() => act({ kind: 'none' })}>Sem ação</button></div></>}
      </section>
    );
  } else if (g.phase === 'combate' && cur) {
    const opts = cur.side === 'me' && !g.report ? attackOptions(g, cur) : [];
    panel = (
      <section className="ai-card ai-ask">
        <p className="ai-kicker">Combate · {g.step + 1} de {order.length} · nível {cur.level}</p>
        {g.step === 0 && !g.report && <Feed lines={g.feed} />}
        {g.report ? <p className="muted">Resultado no centro da tela.</p> : opts.length ? (
          <>
            <h2>Ataque de <span className="ai-name is-me">{cur.name}</span></h2>
            <p className="muted">Só aparecem os ataques com alvo no arco e no alcance. O app rola os dados e gasta as suas fichas de Alvo e Concentração.</p>
            <div className="ai-tiles ai-weapons">
              {opts.map((o) => (
                <button key={o.key} type="button" className={`ai-tile ai-weapon${o.special ? ' is-special' : ''}`} onClick={() => update((x) => { x.report = resolveAttack(x, cur.id, o); })}>
                  <span className="ai-tile-main">{o.label}</span><span className="ai-tile-sub">{o.sub}</span>
                </button>
              ))}
            </div>
            <div className="ai-actions"><button className="btn btn-ghost" onClick={() => update((x) => { x.report = { attacker: cur.name, side: 'me', weapon: 'nenhum ataque', hits: [], drawn: [], text: 'Você decidiu não atacar.' }; })}>Não atacar</button></div>
          </>
        ) : <p className="muted">Resolvendo…</p>}
      </section>
    );
  } else if (g.phase === 'acabou') {
    const pts = destroyedPoints(g, costs);
    panel = (
      <section className="ai-card ai-ask">
        <p className="ai-kicker">Fim da partida · {g.round} rodada(s)</p>
        <h2>{winner(g)}</h2>
        <p>Pontos destruídos: você <strong>{pts.byMe}</strong>, a IA <strong>{pts.byAi}</strong>.</p>
        <div className="ai-actions"><button className="btn btn-primary" onClick={() => { setG(null); setHistory([]); }}>Nova partida</button></div>
      </section>
    );
  }

  return (
    <Shell>
      <div className="ai-page">
        {head}
        <ol className="ai-phases">
          {phases.map(([p, l], i) => <li key={p} className={g.phase === p ? 'is-on' : ''}><span className="num">{i + 1}</span>{l}</li>)}
          <li className="gm-round">Rodada {g.round} · iniciativa {g.initiative === 'me' ? 'sua' : 'da IA'}</li>
        </ol>
        <div className="gm-layout">
          <div className="gm-board">
            <TableBoard
              units={g.units}
              poses={g.poses}
              setPoses={(p) => update((x) => { x.poses = p; })}
              mode={g.phase === 'posicionar' ? 'place' : 'view'}
              movable={(id) => id.startsWith('me')}
              selected={sel}
              onSelect={setSel}
              ghosts={ghosts}
              hideSide
              highlight={[awaiting?.id, cur?.id, g.event?.kind === 'move' ? g.event.unitId : undefined, g.phase === 'planejar' ? sel ?? undefined : undefined].filter(Boolean) as string[]}
              anim={g.event?.kind === 'move' && g.event.from && g.event.to ? { id: g.event.unitId, from: g.event.from, path: g.event.path, to: g.event.to, seq: g.event.seq } : null}
            />
          </div>
          <div className="gm-side">
            {panel}
            <div className="gm-units">
              <p className="ai-kicker">Sua legião</p>
              {mine.map((u) => <UnitRow key={u.id} u={u} active={sel === u.id} onClick={() => setSel(u.id)} />)}
              <p className="ai-kicker">Legião da IA</p>
              {theirs.map((u) => <UnitRow key={u.id} u={u} active={sel === u.id} onClick={() => setSel(u.id)} />)}
            </div>
          </div>
        </div>
        {(g.event || g.report) && (
          <Stage
            key={g.report ? `r${g.round}-${g.step}` : `e${g.event?.seq}`}
            ev={g.report ? null : g.event}
            report={g.report}
            anim={settings.diceAnim !== false}
            onNext={g.report ? nextAttack : dismiss}
            nextLabel={g.report ? (g.step + 1 < order.length ? 'Próximo ataque' : 'Encerrar a rodada') : g.event?.kind === 'move' && g.event.side === 'me' ? 'Escolher a ação' : 'Continuar'}
          />
        )}
        <details className="ai-log"><summary>Histórico da partida</summary><ol>{g.log.map((l, i) => <li key={i}>{l}</li>)}</ol></details>
      </div>
    </Shell>
  );
}

function Feed({ lines }: { lines: string[] }) {
  if (!lines.length) return null;
  return (
    <div className="ai-feed">
      <p className="ai-kicker">O que aconteceu na mesa</p>
      <ul>{lines.map((f, i) => <li key={i}>{f}</li>)}</ul>
    </div>
  );
}
