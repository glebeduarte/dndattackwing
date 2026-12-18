import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from '../ui/router';
import { createPortal } from 'react-dom';
import { Shell } from '../ui/Shell';
import { officialCardSrc } from '../ui/OfficialCard';
import { CreatureCard } from '../ui/Cards';
import { PageHead } from '../ui/PageHead';
import { useCardLang } from '../i18n/cards';
import { CardText } from '../ui/bits';
import { TableBoard, moveDuration } from '../ui/TableBoard';
import { CombatScene, CreatureArt } from '../ui/CombatScene';
import { setSfxOn, sfxMove, sfxTurn } from '../ui/sfx';
import { MUSIC_VOL, musicPlay, musicStop, musicVolume, type MusicTrack } from '../ui/music';
import { ArenaBar, ArenaEnd, useFullscreen } from '../ui/Arena';
import { ArenaIntro } from '../ui/ArenaLobby';
import { catalog, useStore } from '../store';
import { encodeLegion, loadLegionFromCode, type Legion } from '../engine/engine';
import { buildMatchRecord } from '../cloud/matchRecord';
import { generateLegions } from '../engine/generator';
import { damageById } from '../data/damage';
import { ACTION_NAME, COLOR_NAME, availableManeuvers, maneuverLabel, swooping, type AtkFace, type DefFace, type Maneuver, type Unit } from '../engine/opponent';
import { effectTags, upgradeOptions } from '../engine/upgradeActions';
import { canAct, canBarAct, cardActions, restrictions, whyNoAttack } from '../engine/damage';
import { creatureActions } from '../engine/abilities';
import {
  activateNext, activationOrder, pickBump, pickPivot, type PivotId, OntharrAsk, recordRng, replayRng, sivartFreeOptions, type BumpId, aiCharge, chargeSpeeds, doCharge, optionsAfterCharge, canChargeAction, canFeintAction, feintOptions, freeFeintSource, aiUsesSaddle, aiUsesWarCaster, warCasterFor, allPlanned, aiChooseAttack, altitudeOptions, attackOptions, chainStep, combatOrder, destroyedPoints, endRound, left, newGame, playerAction,
  controlledByAi, plannable, playerFreeAction, resolveAttack, saddleSlot, scActions, scAllows, skipChainStep, startPlanning, weaponStatus, winner, DIFFICULTY, type AltChoice, type Difficulty, type AttackReport, type Game, type GameEvent, type PlayerAction, type AttackOption, type MatchMeta,
} from '../engine/match';
import { buildScenarioLegions, newScenarioGame, scenarioNotes, scenarioTeams, type ScenarioLegions } from '../engine/scenarios';
import { ADVENTURES, adventureBySlug, coverFor } from '../data/adventures';
import { PLAYABLE_ADVENTURES } from '../data/playable';
import { tt } from '../i18n/t';

/* Jogo digital contra a IA: a mesa é virtual, o app move as bases e rola os dados.
   A IA gira os discos dela no começo de cada rodada, antes de você escolher os seus, e só olha a mesa. */

const KEY = 'aw:game';
const load = (): Game | null => {
  try {
    const r = localStorage.getItem(KEY);
    const g: Game | null = r ? JSON.parse(r) : null;
    // Partida começada antes do histórico existir: ganha um registro sem os códigos das legiões.
    if (g && !g.meta) g.meta = { id: newMatchId(), mode: g.sc ? 'aventura' : 'livre', myName: g.sc?.names.me ?? '', myCode: '', aiCode: '', startedAt: '' };
    return g;
  } catch { return null; }
};
const newMatchId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
/** Dados da partida para o histórico: modo, nome e códigos das duas legiões. */
function matchMeta(mode: MatchMeta['mode'], myName: string, me: Legion, ai: Legion): MatchMeta {
  return { id: newMatchId(), mode, myName, myCode: encodeLegion(me), aiCode: encodeLegion(ai), startedAt: new Date().toISOString() };
}
const save = (g: Game | null) => { try { if (g) localStorage.setItem(KEY, JSON.stringify(g)); else localStorage.removeItem(KEY); } catch { /* sem armazenamento */ } };
const COSTS_KEY = 'aw:game-costs';

const GLYPH = ['↰', '↖', '↑', '↗', '↱', '⤺'];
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
      <div className="ai-chip-top"><strong>{u.name}</strong><span className="num muted">{tt("Nv")} {u.level}</span></div>
      <div className="ai-bar"><span style={{ width: `${pct}%` }} /></div>
      <div className="ai-chip-meta">
        <span className="num">{left(u)}/{u.health} {tt('vida')}</span>
        {u.flyer && <span>{!u.air ? tt("no solo") : swooping(u) ? tt("em rasante") : tt("no ar")}</span>}
        {u.tokens.dodge && <img src="/icons/dodge.png" alt={tt("Esquiva")} title={tt("Esquiva")} width={16} height={16} />}
        {u.tokens.target && <img src="/icons/target.png" alt={tt("Alvo")} title={tt("Alvo")} width={16} height={16} />}
        {u.tokens.concentrate && <img src="/icons/concentrate.png" alt={tt("Concentração")} title={tt("Concentração")} width={16} height={16} />}
        {u.tokens.charge && <img src="/icons/charge.png" alt={tt("Investida")} title={tt("Investida")} width={16} height={16} />}
        {u.tokens.exhausted && <span className="ai-tag">{tt("exausta")}</span>}
        {u.noActionRound && u.alive && <span className="ai-tag">{tt("sem ação")}</span>}
        {!!u.carry?.length && <span className="ai-tag">{tt("carrega")} {u.carry.length}  {tt("ficha(s)")}</span>}
        {u.sc?.chisel && <span className="ai-tag">{tt("Chisel")}</span>}
        {u.sc?.roof && <span className="ai-tag">{tt("no telhado")}</span>}
        {u.sc?.troop && <span className="ai-tag">{tt("tropa da mensagem")}</span>}
        {u.obj && u.fv !== undefined && <span className="ai-tag">VF {u.fv}</span>}
        {u.escaped && <span className="ai-tag">{tt("saiu da área")}</span>}
        {!u.alive && !u.escaped && <span className="ai-tag">{u.obj ? tt("destruída") : tt('derrotada')}</span>}
        {u.alive && effectTags(u).map((e) => <span key={e.name} className={`ai-tag ai-fx${e.bad ? ' is-bad' : ''}`} title={tt("Efeito ativo")}>✦ {e.name}{e.left !== null ? ` · ${e.left}` : ''}</span>)}
      </div>
      {u.alive && !!u.cards?.length && (
        <ul className="ai-cards">{u.cards.map((c) => <li key={c.key}>{damageById(c.id).pt}{c.tokens ? ` ${'⧗'.repeat(c.tokens)}` : ''}</li>)}</ul>
      )}
      {u.alive && !!u.specials?.length && (
        <ul className="ai-specials">{u.specials.map((s) => <li key={s.uid} className={s.spent ? 'is-spent' : s.disabled || s.ready > 0 ? 'is-wait' : ''}>{s.name}{s.spent ? tt(" · usada") : s.disabled ? tt(" · desativada") : s.ready > 90 ? tt(" · em jogo") : s.ready > 0 ? tt(" · {0} rodada(s)", s.ready) : ''}</li>)}</ul>
      )}
    </button>
  );
}

/** Habilidade impressa na criatura e texto das melhorias, para consultar durante a partida. */
function UnitAbilities({ u }: { u: Unit }) {
  const { creatureText, upgradeText } = useCardLang();
  const data = catalog.creatureByUid.get(u.uid);
  const ups = (u.upgradeUids ?? []).map((id) => catalog.upgradeByUid.get(id)).filter(Boolean);
  const text = creatureText(u.uid, data?.special);
  if (!text && !ups.length) return <div className="ai-abil"><p className="muted">{tt("Sem habilidade impressa nem melhorias.")}</p></div>;
  return (
    <div className="ai-abil">
      {text && <div className="ai-abil-item"><p className="ai-abil-name">{tt("Habilidade de")} {u.name}</p><CardText text={text} iconSize={14} /></div>}
      {ups.map((x) => {
        const sp = u.specials?.find((s) => s.uid === x!.uid);
        const state = sp ? (sp.spent ? tt('usada') : sp.disabled ? tt("desativada: gaste uma ação para reativar") : sp.ready > 90 ? tt("efeito permanente em jogo") : sp.ready > 0 ? tt("pronta em {0} rodada(s)", sp.ready) : tt('pronta')) : (u.disabledUids ?? []).includes(x!.uid) ? tt("desativada por um inimigo") : tt('passiva');
        return (
          <div key={x!.uid} className={`ai-abil-item${sp?.spent ? ' is-spent' : ''}`}>
            <p className="ai-abil-name">{x!.name} <span className={`ai-abil-state${sp && !sp.spent && !sp.disabled && sp.ready <= 0 ? ' is-ready' : ''}`}>{state}</span></p>
            <CardText text={upgradeText(x!.uid, x!.text)} iconSize={14} />
          </div>
        );
      })}
      <p className="muted ai-abil-foot">{tt("Quando uma habilidade muda um ataque, ela aparece na tela de combate, na lista de habilidades que entraram.")}</p>
    </div>
  );
}

/* ---------- preparação ---------- */

const CHAPTER_GROUP = (n: number) => (n < 3 ? tt("Caixa básica") : n >= 8 ? tt("Onda 6") : tt("Onda {0}", Math.floor(n) - 2));
const GROUPS = [tt("Caixa básica"), tt("Onda 1"), tt("Onda 2"), tt("Onda 3"), tt("Onda 4"), tt("Onda 5"), tt("Onda 6")];

function legionLine(l: ScenarioLegions['me']) {
  return l.creatures.map((c) => `${c.name}${c.equippedUpgrades().length ? ` (${c.equippedUpgrades().map((u) => u.name).join(', ')})` : ''}`).join(' · ');
}

/** Botões pequenos lado a lado: uma escolha só. */
function Seg<T extends string>({ value, options, onPick, label }: { value: T; options: [T, string, string?][]; onPick(v: T): void; label: string }) {
  return (
    <div className="lb-seg" role="radiogroup" aria-label={label}>
      {options.map(([v, l, sub]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className={`lb-opt${value === v ? ' is-on' : ''}`} title={sub} onClick={() => onPick(v)}>
          {l}{sub && <small>{sub}</small>}
        </button>
      ))}
    </div>
  );
}

function AdventureSetup({ initial, onStart }: { initial?: string | null; onStart(g: Game, costs: Record<string, number>): void }) {
  const [slug, setSlug] = useState<string>(initial && PLAYABLE_ADVENTURES.includes(initial) ? initial : PLAYABLE_ADVENTURES[0]);
  const teams = scenarioTeams(slug);
  const [team, setTeam] = useState<string>(teams[0]?.id ?? '');
  const [seed, setSeed] = useState(() => Date.now() % 100000);
  useEffect(() => { setTeam(scenarioTeams(slug)[0]?.id ?? ''); }, [slug]);
  const adv = adventureBySlug(slug)!;
  const legions = useMemo(() => {
    if (!teams.some((t) => t.id === team)) return null;
    let x = seed;
    const rng = () => { x = (x * 16807 + 1) % 2147483647; return x / 2147483647; };
    return buildScenarioLegions(catalog, { slug, team }, rng);
  }, [slug, team, seed, teams]);
  const list = ADVENTURES.filter((a) => PLAYABLE_ADVENTURES.includes(a.slug)).sort((a, b) => a.number - b.number);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => { listRef.current?.querySelector<HTMLElement>('.is-on')?.scrollIntoView({ block: 'nearest' }); }, []);
  const cur = teams.find((t) => t.id === team);
  const start = () => {
    if (!legions) return;
    const g = newScenarioGame(catalog, { slug, team }, legions);
    g.meta = matchMeta('aventura', `${adv.title} · ${cur?.name ?? team}`, legions.me, legions.ai);
    const costs: Record<string, number> = {};
    legions.me.creatures.forEach((c, i) => { costs[`me${i}`] = c.totalCost(legions.me); });
    legions.ai.creatures.forEach((c, i) => { costs[`ai${i}`] = c.totalCost(legions.ai); });
    onStart(g, costs);
  };
  return (
    <>
      <div className="lb-cols is-adv">
        <div className="lb-box">
          <p className="lb-label">{tt("Aventura")}</p>
          <div className="lb-advlist" ref={listRef}>
            {GROUPS.map((grp) => {
              const items = list.filter((a) => CHAPTER_GROUP(a.number) === grp);
              if (!items.length) return null;
              return (
                <div key={grp} className="lb-advgrp">
                  <p>{grp}</p>
                  {items.map((a) => (
                    <button key={a.slug} type="button" className={`lb-adv${slug === a.slug ? ' is-on' : ''}`} aria-pressed={slug === a.slug} onClick={() => setSlug(a.slug)}>
                      <span className="num">{a.number}</span>{a.title}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
        <div className="lb-box lb-advinfo">
          <div className="lb-advhead">
            {coverFor(adv.chapter) && <img src={coverFor(adv.chapter)} alt="" />}
            <div><span>{tt("Capítulo")} {adv.number}</span><strong>{adv.title}</strong></div>
          </div>
          {adv.theme && <p className="lb-theme">{adv.theme}</p>}
          <p className="lb-label">{tt("O seu lado")}</p>
          <Seg label={tt("O seu lado")} value={team} options={teams.map((t) => [t.id, t.name] as [string, string])} onPick={setTeam} />
          {cur?.pitch && <p className="lb-hint">{cur.pitch}</p>}
          {legions && (
            <div className="lb-legions">
              <p><b>{tt("Sua legião ·")} {legions.me.totalCost()} pts:</b> {legionLine(legions.me)}</p>
              <p><b>{tt("Legião da IA ·")} {legions.ai.totalCost()} pts:</b> {legionLine(legions.ai)}</p>
            </div>
          )}
          <p className="lb-links"><button type="button" className="text-link" onClick={() => setSeed((v) => v + 7919)}>{tt("Sortear outras legiões")}</button> · <Link className="text-link" to={`/aventuras/${slug}`}>{tt("Ler a aventura completa")}</Link></p>
          <details className="adv-sim-notes">
            <summary>{tt("Como o simulador joga esta aventura")}</summary>
            <ul>{scenarioNotes(slug).map((n) => <li key={n}>{n}</li>)}</ul>
          </details>
        </div>
      </div>
      <div className="lb-foot">
        <p>{tt("As legiões seguem os pontos e as cartas obrigatórias da aventura, sem artefatos. A iniciativa fica com quem gastou menos pontos.")}</p>
        <button className="btn btn-primary ai-go" onClick={start} disabled={!legions?.me.creatures.length}>{tt("Começar a aventura")}</button>
      </div>
    </>
  );
}

function Setup({ onStart: done }: { onStart(g: Game, costs: Record<string, number>): void }) {
  const [params] = useSearchParams();
  const [mode, setMode] = useState<'livre' | 'aventura'>(params.get('aventura') ? 'aventura' : 'livre');
  const [diff, setDiff] = useState<Difficulty>(() => { try { return (localStorage.getItem('aw:diff') as Difficulty) || 'normal'; } catch { return 'normal'; } });
  const onStart = (g: Game, c: Record<string, number>) => { g.diff = diff; try { localStorage.setItem('aw:diff', diff); } catch { /* */ } done(g, c); };
  return (
    <section className="ai-setup lb-setup" aria-label={tt("Configurar a partida")}>
      <div className="lb-top">
        <div className="lb-field">
          <p className="lb-label">{tt("Modo")}</p>
          <Seg<'livre' | 'aventura'> label={tt("Modo")} value={mode} onPick={setMode} options={[['livre', tt("Partida livre")], ['aventura', tt("Aventura")]]} />
          <p className="lb-hint">{mode === 'livre' ? tt("Duas legiões, vence quem destruir a outra.") : tt("Caixa básica e Ondas 1 a 6, com as regras de cada uma.")}</p>
        </div>
        <div className="lb-field">
          <p className="lb-label">{tt("Dificuldade da IA")}</p>
          <Seg<Difficulty> label={tt("Dificuldade da IA")} value={diff} onPick={setDiff} options={(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => [d, DIFFICULTY[d].label] as [Difficulty, string])} />
          <p className="lb-hint">{DIFFICULTY[diff].sub.replace(/^\w/, (c) => c.toUpperCase())}.</p>
        </div>
      </div>
      {mode === 'aventura' ? <AdventureSetup initial={params.get('aventura')} onStart={onStart} /> : <FreeSetup onStart={onStart} />}
    </section>
  );
}

function FreeSetup({ onStart }: { onStart(g: Game, costs: Record<string, number>): void }) {
  const { legion, saved, code, replace, notify, name } = useStore();
  const [params] = useSearchParams();
  const incoming = params.get('legiao');
  const incomingName = params.get('nome') || tt("Legião recebida");
  const linkLegion = useMemo(() => { if (!incoming) return null; try { const l = loadLegionFromCode(incoming, catalog).legion; return l.creatures.length ? l : null; } catch { return null; } }, [incoming]);
  const [mine, setMine] = useState<string>(linkLegion ? 'link' : legion.creatures.length ? 'atual' : saved[0]?.id ?? '');
  const [opp, setOpp] = useState<string>('gerar');
  const [style, setStyle] = useState<'equilibrada' | 'elite' | 'enxame'>('equilibrada');
  const pick = (id: string) => {
    if (id === 'link') return linkLegion;
    if (id === 'atual') return legion.creatures.length ? loadLegionFromCode(code, catalog).legion : null;
    const s = saved.find((x) => x.id === id);
    return s ? loadLegionFromCode(s.code, catalog).legion : null;
  };
  const myLegion = useMemo(() => pick(mine), [mine, code, saved, linkLegion]);
  const oppLegion = useMemo(() => (opp === 'gerar' ? null : pick(opp)), [opp, code, saved, linkLegion]);
  const quick = () => {
    const g = generateLegions(catalog, { points: 120, style: 'equilibrada', alignment: 'qualquer', element: '', dragonsOnly: false, sets: null, initiative: false, seed: Date.now() % 100000 }, 40, 1)[0];
    if (!g) return notify('error', tt("Não foi possível gerar uma legião agora."));
    replace(g.legion, tt("Legião gerada")); setMine('atual');
  };
  const start = () => {
    if (!myLegion?.creatures.length) return;
    const points = myLegion.totalCost();
    const ai: Legion | undefined = opp === 'gerar'
      ? generateLegions(catalog, { points, style, alignment: 'qualquer', element: '', dragonsOnly: false, sets: null, initiative: false, seed: Date.now() % 100000 }, 40, 1)[0]?.legion
      : oppLegion ?? undefined;
    if (!ai?.creatures.length) return notify('error', tt("Não foi possível montar a legião da IA."));
    const g = newGame(myLegion, ai);
    const myName = mine === 'link' ? incomingName : mine === 'atual' ? name : saved.find((x) => x.id === mine)?.name ?? tt("Sua legião");
    g.meta = matchMeta('livre', myName, myLegion, ai);
    const costs: Record<string, number> = {};
    myLegion.creatures.forEach((c, i) => { costs[`me${i}`] = c.totalCost(myLegion); });
    ai.creatures.forEach((c, i) => { costs[`ai${i}`] = c.totalCost(ai); });
    onStart(g, costs);
  };
  const sources: [string, string, string][] = [
    ...(linkLegion ? [['link', incomingName, tt('{0} pontos', linkLegion.totalCost())] as [string, string, string]] : []),
    ...(legion.creatures.length ? [['atual', tt("Legião aberta no construtor"), tt('{0} pontos', legion.totalCost())] as [string, string, string]] : []),
    ...saved.map((s) => [s.id, s.name, tt('{0} pontos', s.cost)] as [string, string, string]),
  ];
  return (
    <>
      <div className="lb-cols">
        <div className="lb-box">
          <p className="lb-label">{tt("Sua legião")}</p>
          {!sources.length ? (
            <div className="lb-empty">
              <p>{tt("Você ainda não tem uma legião. Escolha como começar:")}</p>
              <button type="button" className="lb-pick is-main" onClick={quick}><b>{tt("Gerar uma legião para mim")}</b><span>{tt("120 pontos, equilibrada, pronta para jogar agora")}</span></button>
              <p className="lb-links">{tt("Ou monte a sua:")} <Link className="text-link" to="/construtor">{tt("construtor")}</Link> · <Link className="text-link" to="/gerador">{tt("gerador de legião")}</Link></p>
            </div>
          ) : (
            <>
              <div className="lb-chips">
                {sources.map(([id, l, d]) => <button key={id} type="button" className={`lb-opt${mine === id ? ' is-on' : ''}`} aria-pressed={mine === id} onClick={() => setMine(id)}>{l}<small>{d}</small></button>)}
              </div>
              {myLegion && <p className="lb-hint">{myLegion.creatures.map((c) => c.name).join(', ')}</p>}
              <p className="lb-links"><button type="button" className="text-link" onClick={quick}>{tt("Gerar outra legião de 120 pontos")}</button> · <Link className="text-link" to="/construtor">{tt("Abrir o construtor")}</Link></p>
            </>
          )}
        </div>
        <div className="lb-box">
          <p className="lb-label">{tt("Legião da IA")}</p>
          <div className="lb-chips">
            <button type="button" className={`lb-opt${opp === 'gerar' ? ' is-on' : ''}`} aria-pressed={opp === 'gerar'} onClick={() => setOpp('gerar')}>{tt("A IA monta a legião")}<small>{myLegion ? tt("{0} pontos, montada agora", myLegion.totalCost()) : tt("mesmos pontos da sua")}</small></button>
            {sources.map(([id, l, d]) => <button key={id} type="button" className={`lb-opt${opp === id ? ' is-on' : ''}`} aria-pressed={opp === id} onClick={() => setOpp(id)}>{l}<small>{d}</small></button>)}
          </div>
          {opp === 'gerar' ? (
            <>
              <p className="lb-label lb-sub">{tt("Estilo da legião da IA")}</p>
              <Seg<'equilibrada' | 'elite' | 'enxame'> label={tt("Estilo da legião da IA")} value={style} onPick={setStyle} options={[['elite', tt("Elite"), tt("poucas criaturas fortes")], ['equilibrada', tt("Equilibrada"), tt('meio-termo')], ['enxame', tt('Enxame'), tt("muitas criaturas")]]} />
            </>
          ) : oppLegion ? (
            <p className="lb-hint">{oppLegion.creatures.map((c) => c.name).join(', ')}{myLegion && Math.abs(oppLegion.totalCost() - myLegion.totalCost()) > 0 ? tt(" · {0} pts contra {1} pts da sua", oppLegion.totalCost(), myLegion.totalCost()) : ''}</p>
          ) : null}
        </div>
      </div>
      <div className="lb-foot">
        <p>{tt("A iniciativa fica com a legião de menos pontos. No empate, sorteio.")}</p>
        <button className="btn btn-primary ai-go" onClick={start} disabled={!myLegion?.creatures.length}>{tt("Começar a partida")}</button>
      </div>
    </>
  );
}

/* ---------- palco central ---------- */

const ICON_OF: Record<string, string> = { Dodge: 'dodge', Target: 'target', Concentrate: 'concentrate', Charge: 'charge', Feint: 'feint' };
const BAR_ICON = (a: string) => ICON_OF[a] ?? 'concentrate';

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
function Stage({ ev, report, onNext, nextLabel, anim, uidOf }: { ev?: GameEvent | null; report?: AttackReport | null; onNext(): void; nextLabel: string; anim?: boolean; uidOf?: (id: string) => number | undefined }) {
  const [zoom, setZoom] = useState(false);
  const [ready, setReady] = useState(!report || report.hits.length === 0);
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
    body = <CombatScene r={report} onDone={done} anim={anim} />;
  } else if (ev?.kind === 'phase') {
    body = <div className="st-phase"><h2>{ev.title}</h2><p>{ev.sub}</p></div>;
  } else if (ev?.kind === 'move') {
    tone = ev.side;
    const uid = uidOf?.(ev.unitId);
    const src = uid != null ? officialCardSrc('creature', uid) : null;
    const data = uid != null ? catalog.creatureByUid.get(uid) : undefined;
    body = (
      <div className="st-move">
        {(src || data) ? (
          <button type="button" className={`st-hero side-${ev.side}`} onClick={() => setZoom(true)} aria-label={tt("Ver a carta de {0}", ev.name)}>
            <CreatureArt uid={uid} name={ev.name} side={ev.side} className="st-hero-art" />
            <span className="st-hero-cap">
              <span className="st-kicker">{ev.side === 'ai' ? tt("A IA revela o disco") : tt("Você revela o disco")}</span>
              <span className="st-hero-name">{ev.name}</span>
            </span>
            <span className="st-hero-zoom">{tt("Ver carta")}</span>
          </button>
        ) : (
          <div className="st-move-head">
            <div>
              <p className="st-kicker">{ev.side === 'ai' ? tt("A IA revela o disco") : tt("Você revela o disco")}</p>
              <h2>{ev.name}</h2>
            </div>
          </div>
        )}
        {zoom && (src || data) && createPortal(
          <div className="st-zoom" role="dialog" aria-label={tt("Carta de {0}", ev.name)} onClick={() => setZoom(false)}>
            {src ? <img src={src} alt={tt("Carta de {0}", ev.name)} width={375} height={525} /> : <div className="st-zoom-card" onClick={(e) => e.stopPropagation()}><CreatureCard data={data!} /></div>}
            <button type="button" className="btn btn-secondary" onClick={() => setZoom(false)}>{tt("Fechar")}</button>
          </div>,
          document.body,
        )}
        <div className="st-move-row">
          <BigManeuver m={ev.plan} />
          <div>
            <p className="st-big">{ev.plan ? maneuverLabel(ev.plan) : tt("Ficou parada")}</p>
            {ev.plan && <p className="muted">{tt("Manobra")} {COLOR_NAME[ev.plan.color]}{ev.plan.color === 'r' ? tt(": recebe exaustão") : ev.plan.color === 'g' ? tt(": tira a exaustão") : ''}</p>}
            {ev.over ? <p className="st-warn">{tt("Voou por cima de uma criatura no solo e seguiu em linha reta até passar da base.")}</p> : ev.bumped && <p className="st-warn">{tt("Bateu em outra base e parou antes. A ação continua valendo.")}</p>}
            {ev.off && <p className="st-warn">{tt("Saiu da mesa e foi derrotada.")}</p>}
          </div>
        </div>
        {ev.action && (
          <div className="st-action">
            {ev.actionKey && ICON_OF[ev.actionKey] && <img src={`/icons/${ICON_OF[ev.actionKey]}.png`} alt="" width={40} height={40} />}
            <p><span className="st-kicker">{tt("Ação")}</span><br /><strong>{ev.action.replace(/^ação:? ?/, '').replace(/^\w/, (c) => c.toUpperCase())}</strong></p>
          </div>
        )}
        {ev.side === 'me' && !ev.off && !ev.action && <p className="st-next">{tt("Agora escolha a ação de")} {ev.name}.</p>}
      </div>
    );
  }
  if (!body) return null;
  return (
    <div className={`st-veil${report ? ' is-combat' : ''}`} role="dialog" aria-modal="false" aria-live="polite">
      <div className={`st-card tone-${tone}${report ? ' is-wide is-combat' : ev?.kind === 'move' ? ' is-reveal' : ''}`} key={report ? `r${report.attacker}${report.weapon}` : ev?.seq}>
        {body}
        {ready && <div className="st-foot"><button className="btn btn-primary" autoFocus onClick={onNext}>{nextLabel}</button><span className="muted">{tt("ou Enter")}</span></div>}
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
  const row = (side: 'me' | 'ai') => g.units.filter((u) => u.side === side && u.alive && !u.fixed).map((u, i) => {
    const m = side === 'me' ? g.myPlans[u.id] ?? undefined : u.plan;
    return (
      <div key={u.id} className="rv-disc" style={{ animationDelay: `${0.5 + i * 0.12}s` }}>
        <div className="rv-face rv-back"><span>?</span></div>
        <div className="rv-face rv-front"><BigManeuver m={m} /><small>{m ? maneuverLabel(m) : tt('parada')}</small></div>
        <p>{u.name}</p>
      </div>
    );
  });
  return (
    <div className="st-veil" role="dialog" aria-live="polite">
      <div className="st-card is-wide rv-card">
        <p className="st-kicker">{tt("Rodada")} {g.round}  {tt("· os discos são revelados")}</p>
        <h3>{tt("Legião da IA")}</h3><div className="rv-row">{row('ai')}</div>
        <h3>{tt("Sua legião")}</h3><div className="rv-row">{row('me')}</div>
        <div className="st-foot"><button className="btn btn-ghost" onClick={onBack}>{tt("Voltar e trocar")}</button><button className="btn btn-primary" autoFocus onClick={onDone}>{tt("Começar a ativação")}</button><span className="muted">{tt("ou Enter")}</span></div>
      </div>
    </div>
  );
}

const BUMP_LABEL: Record<BumpId, string> = {
  past: tt("Passar e ficar do outro lado"),
  front: tt("Parar na frente"),
  past180: tt("Passar e girar 180°"),
  front180: tt("Parar na frente e girar 180°"),
};
const PIVOT_LABEL: Record<PivotId, string> = { stay: tt("Manter a frente"), left: tt("90° à esquerda"), right: tt("90° à direita"), back: tt("Girar 180°") };
const BUMP_SHORT: Record<BumpId, string> = { past: tt("passar"), front: tt("parar"), past180: tt("passar e girar"), front180: tt("parar e girar") };

const ACT_DESC: Record<string, string> = {
  Target: tt("Recebe uma ficha de Alvo. No ataque desta rodada, você rola de novo os brancos e os olhos."),
  Concentrate: tt("Recebe uma ficha de Concentração. Transforma os olhos em acertos no ataque ou em esquivas na defesa."),
  Dodge: tt("Recebe uma ficha de Esquiva. Soma 1 esquiva ao rolar a defesa."),
  Feint: tt("Ela dá um passo de lado: a base vai para a esquerda ou para a direita, à distância de um gabarito de Reta 1, com a mesma frente. Depois recebe Exaustão. Se a nova posição sobrepuser outra base ou peça do cenário, a Finta falha, ela fica onde estava e recebe Exaustão do mesmo jeito. Como na mesa, não dá para medir antes."),
  Charge: tt("Recebe uma ficha de Investida. No Combate, antes de escolher o alvo, você pode gastá-la para avançar com a Reta 1, mesmo passando por cima de outras bases. Depois disso ela só ataca corpo a corpo nesta rodada, com +1 dado contra quem estiver no arco frontal."),
};

/* ---------- disco ---------- */

function Dial({ u, value, onPick, allow, view }: { u: Unit; value: Maneuver | null | undefined; onPick(m: Maneuver | null): void; allow?(m: Maneuver): boolean; view?: boolean }) {
  const all = availableManeuvers(u);
  const speeds = [...new Set(all.map((m) => m.speed))].sort((a, b) => b - a);
  const blocked = (m: Maneuver) => (u.tokens.exhausted && m.color === 'r' && u.uid !== 5701) || (!!allow && !allow(m));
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
                    {mv && <button type="button" disabled={view || blocked(mv)} className={`tb-mv mv-${mv.color}${on ? ' is-on' : ''}`} title={`${maneuverLabel(mv)}, ${COLOR_NAME[mv.color]}${blocked(mv) ? ' (exausta)' : ''}`} onClick={() => onPick(mv)}>{sp === 0 ? '●' : sp === -1 ? '↓' : GLYPH[col]}</button>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {value && <p className="gm-pick">{maneuverLabel(value)} · {COLOR_NAME[value.color]}</p>}
      {u.tokens.exhausted && !view && <p className="muted">{tt("Exausta: manobras vermelhas bloqueadas.")}</p>}
      {!!allow && !u.tokens.exhausted && availableManeuvers(u).some((m) => !allow(m)) && <p className="muted">{tt("Regra da aventura: algumas manobras estão bloqueadas nesta posição.")}</p>}
    </div>
  );
}

/* ---------- partida ---------- */

export function GamePage({ arena = false }: { arena?: boolean } = {}) {
  const fs = useFullscreen();
  const [showLog, setShowLog] = useState(false);
  const { settings, setSettings, recordMatch } = useStore();
  const [qs, setQs] = useSearchParams();
  const incoming = qs.get('legiao');
  const [g, setG] = useState<Game | null>(load);
  const [history, setHistory] = useState<Game[]>([]);
  const [costs, setCosts] = useState<Record<string, number>>(() => { try { return JSON.parse(localStorage.getItem(COSTS_KEY) || '{}'); } catch { return {}; } });
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => save(g), [g]);
  useEffect(() => setSfxOn(settings.sound !== false), [settings.sound]);

  // Histórico: a partida vai para a conta (ou para o navegador, sem login) quando termina.
  useEffect(() => {
    if (!g || g.phase !== 'acabou' || !g.meta || g.meta.saved) return;
    void recordMatch(buildMatchRecord(g, costs));
    setG((c) => (c?.meta ? { ...c, meta: { ...c.meta, saved: true } } : c));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.phase, g?.meta?.saved]);
  /** Encerrar no meio conta como abandonada; antes de mover alguma criatura, não conta. */
  const abandon = (cur: Game | null) => {
    if (!cur?.meta || cur.meta.saved || cur.phase === 'acabou' || (cur.phase === 'posicionar' && cur.round === 1)) return;
    void recordMatch(buildMatchRecord(cur, costs, true));
  };
  const begin = (ng: Game, c: Record<string, number>) => {
    if (incoming) { abandon(g); setQs({}, { replace: true }); }
    setG(ng); setCosts(c); try { localStorage.setItem(COSTS_KEY, JSON.stringify(c)); } catch { /* */ } setHistory([]);
  };

  // Música da Arena: uma faixa na abertura (escolha do modo e das legiões), outra da primeira fase da partida até o fim.
  const track: MusicTrack | null = !arena ? null : !g || incoming ? 'lobby' : g.phase !== 'acabou' ? 'battle' : null;
  const musicOn = settings.music !== false;
  useEffect(() => musicVolume(settings.musicVol ?? MUSIC_VOL), [settings.musicVol]);
  useEffect(() => {
    if (track && musicOn) musicPlay(track);
    else musicStop({ reset: !track });
  }, [track, musicOn]);
  useEffect(() => () => musicStop({ reset: true, now: true }), []);

  // Durante o movimento a tela fica presa na mesa; o cartão do movimento só aparece quando a base para.
  const boardRef = useRef<HTMLDivElement>(null);
  const [moving, setMoving] = useState<{ seq: number; name: string; side: 'me' | 'ai' } | null>(null);
  useEffect(() => {
    const ev = g?.event;
    if (!ev) return;
    if (ev.kind === 'phase') { sfxTurn(true); return; }
    if (ev.kind !== 'move' || !ev.from || !ev.to || ev.path.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const dur = moveDuration(ev.path, ev.to) + 700;
    setMoving({ seq: ev.seq, name: ev.name, side: ev.side });
    boardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const flying = !!g?.units.find((u) => u.id === ev.unitId)?.air;
    sfxMove(flying, (dur - 700) / 1000);
    const stop = (e: Event) => e.preventDefault();
    const keys = (e: KeyboardEvent) => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', tt("Home"), tt("End"), ' '].includes(e.key)) e.preventDefault(); };
    window.addEventListener('wheel', stop, { passive: false });
    window.addEventListener('touchmove', stop, { passive: false });
    window.addEventListener('keydown', keys);
    const t = setTimeout(() => setMoving(null), dur);
    return () => {
      clearTimeout(t); setMoving(null);
      window.removeEventListener('wheel', stop); window.removeEventListener('touchmove', stop); window.removeEventListener('keydown', keys);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.event?.seq]);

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
    if (cur.side === 'ai' || (!attackOptions(g, cur).length && !chargeSpeeds(g, cur).length)) {
      update((x) => {
        const u = x.units.find((y) => y.id === cur.id)!;
        if (u.side === 'ai') {
          // Investida: a IA decide se avança antes de escolher o alvo
          const sp = aiCharge(x, u);
          const chLine = sp ? doCharge(x, u, sp) : '';
          const o = u.alive ? aiChooseAttack(x, u) : null;
          if (!o && chainStep(x, u)) { x.chain = null; x.extraTurn = null; }
          x.report = o ? resolveAttack(x, u.id, o, undefined, { saddle: aiUsesSaddle(u, o), warCaster: aiUsesWarCaster(u, o) }) : { attacker: u.name, side: 'ai', weapon: tt("nenhum ataque"), hits: [], drawn: [], text: whyNoAttack(u) || tt("Nenhuma criatura sua está no arco e no alcance dela.") };
          if (chLine) { if (x.report.hits[0]) x.report.hits[0].notes.unshift(chLine); else x.report.text = `${chLine} ${x.report.text ?? ''}`.trim(); }
        } else {
          const ws = weaponStatus(x, u).filter((w) => !w.ok).map((w) => `${w.label}: ${w.why}`);
          x.report = { attacker: u.name, side: 'me', weapon: tt("nenhum ataque"), hits: [], drawn: [], text: whyNoAttack(u) || (ws.length ? ws.join(' ') : tt("Nenhuma criatura da IA está no arco e no alcance dela.")) };
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.phase, g?.step, g?.report, g?.event, cur?.id, cur?.chargeRound]);

  const [pend, setPend] = useState<{ a: PlayerAction; title: string; desc: string; icon?: string; uid?: number; free?: boolean } | null>(null);
  const [ff, setFf] = useState('');
  const [useSaddle, setUseSaddle] = useState(false);
  const [useWc, setUseWc] = useState(false);
  const [sv, setSv] = useState('');
  /** Ataque de Ontharr Frume parado depois da rolagem: os números sorteados até ali e os dados que saíram. */
  const [onth, setOnth] = useState<{ o: AttackOption; saddle: boolean; wc: boolean; rec: number[]; faces: AtkFace[] } | null>(null);
  /** Resolve o ataque do jogador. Com Ontharr Frume, para depois da rolagem para ele decidir se rola tudo de novo. */
  const playerAttack = (u: Unit, o: AttackOption, saddle: boolean, wc: boolean) => {
    if (g && u.uid === 1401 && !u.tokens.exhausted) {
      const rec: number[] = [];
      try {
        resolveAttack(JSON.parse(JSON.stringify(g)), u.id, o, recordRng(rec), { saddle, warCaster: wc, ontharr: 'ask' });
      } catch (e) {
        if (e instanceof OntharrAsk) { setOnth({ o, saddle, wc, rec, faces: e.faces }); return; }
        throw e;
      }
      update((x) => { x.report = resolveAttack(x, u.id, o, replayRng(rec), { saddle, warCaster: wc, ontharr: 'keep' }); });
      return;
    }
    update((x) => { x.report = resolveAttack(x, u.id, o, undefined, { saddle, warCaster: wc }); });
  };
  useEffect(() => { setOnth(null); }, [g?.step, g?.phase, g?.round, g?.report]);
  const ontharrDecide = (reroll: boolean) => {
    if (!onth || !cur) return;
    const p = onth; setOnth(null);
    update((x) => { x.report = resolveAttack(x, cur.id, p.o, replayRng(p.rec), { saddle: p.saddle, warCaster: p.wc, ontharr: reroll ? 'reroll' : 'keep' }); });
  };
  const [alt, setAlt] = useState<AltChoice>('stay');
  const [reveal, setReveal] = useState(false);
  const dismiss = () => setG((c) => (c ? { ...c, event: null } : c));

  const nextAttack = () => update((x) => {
    x.report = null;
    if (x.phase !== 'combate') return;
    if (x.extraTurn) { x.extraTurn = null; return; }
    if (x.step + 1 < combatOrder(x).length) x.step += 1;
    else endRound(x);
  });

  const head = (
    <PageHead group="Jogar" title={tt("Jogar contra a IA")} actions={g ? (
      <>
        <Link className="btn btn-primary" to="/arena">{tt("Abrir na arena")}</Link>
        <button className="btn btn-ghost" aria-pressed={settings.sound !== false} onClick={() => setSettings({ sound: settings.sound === false })} title={tt("Liga ou desliga os efeitos sonoros")}>{settings.sound === false ? tt("Som: desligado") : tt("Som: ligado")}</button>
        <button className="btn btn-ghost" aria-pressed={settings.diceAnim !== false} onClick={() => setSettings({ diceAnim: settings.diceAnim === false })} title={tt("Liga ou desliga a animação dos dados")}>{settings.diceAnim === false ? tt("Dados: sem animação") : tt("Dados: animados")}</button>
        <button className="btn btn-ghost" disabled={!history.length} onClick={undo}>{tt("Desfazer")}</button>
        <button className="btn btn-ghost" onClick={() => { if (confirm(tt("Encerrar esta partida?"))) { abandon(g); setG(null); setHistory([]); } }}>{tt("Nova partida")}</button>
      </>
    ) : <Link className="btn btn-primary" to="/arena">{tt("Abrir na arena (tela cheia)")}</Link>}>
      
      {tt("Uma partida completa na mesa virtual. Você gira os discos das suas criaturas, escolhe as ações e os ataques. A IA decide as manobras dela antes de você, olhando só a mesa, e o app rola todos os dados.")}
    </PageHead>
  );

  const newMatch = () => { if (confirm(tt("Encerrar esta partida?"))) { abandon(g); setG(null); setHistory([]); } };
  const bar = (
    <ArenaBar
      g={g} fs={fs} canUndo={history.length > 0} onUndo={undo} onNew={newMatch} onLog={() => setShowLog((v) => !v)}
      sound={settings.sound !== false} onSound={() => setSettings({ sound: settings.sound === false })}
      dice={settings.diceAnim !== false} onDice={() => setSettings({ diceAnim: settings.diceAnim === false })}
      music={musicOn} onMusic={() => setSettings({ music: !musicOn })}
      musicVol={settings.musicVol ?? MUSIC_VOL} onMusicVol={(v) => setSettings({ musicVol: v, music: v > 0 ? true : musicOn })}
    />
  );

  if (arena && (!g || incoming)) {
    return (
      <div className="arena arena-lobby">
        {bar}
        <div className="arena-lobby-in">
          <ArenaIntro />
          {g && incoming && <p className="ai-warn">{tt("Há uma partida em andamento. Começar esta encerra a outra.")} <button type="button" className="text-link" onClick={() => setQs({})}>{tt("Voltar para a partida")}</button></p>}
          <Setup onStart={begin} />
        </div>
      </div>
    );
  }

  if (!g || incoming) {
    return <Shell><div className="ai-page">{head}{g && incoming && <p className="ai-warn">{tt("Há uma partida em andamento. Começar esta encerra a outra.")} <button type="button" className="text-link" onClick={() => setQs({})}>{tt("Voltar para a partida")}</button></p>}<Setup onStart={begin} /></div></Shell>;
  }

  const mine = g.units.filter((u) => u.side === 'me');
  const theirs = g.units.filter((u) => u.side === 'ai');
  const selU = g.units.find((u) => u.id === sel);
  const awaiting = g.units.find((u) => u.id === g.awaitingAction);
  const ghosts = g.phase === 'planejar' ? Object.entries(g.myPlans).filter(([, m]) => m).map(([id, m]) => ({ id, m: m! })) : [];
  const bumpGhosts = g.bump ? g.bump.opts.filter((o) => o.id !== g.bump!.picked).map((o) => ({ id: g.bump!.unitId, p: o.pose, label: BUMP_SHORT[o.id] })) : [];
  const phases: [Game['phase'], string][] = [['posicionar', tt("Posicionar")], ['planejar', tt("Planejamento")], ['ativar', tt("Ativação")], ['combate', tt("Combate")]];

  let panel: ReactNode = null;
  if (g.phase === 'posicionar') {
    panel = (
      <section className="ai-card ai-ask">
        <p className="ai-kicker">{tt("Antes da primeira rodada")}</p>
        <h2>{tt("Posicione as suas criaturas")}</h2>
        <p>{tt("Arraste as suas bases dentro da sua área (a faixa verde, no sul da mesa) e gire pelo círculo branco à frente delas. A IA já está posicionada ao norte.")}</p>
        <p className="muted">{tt('Iniciativa:')} {g.initiative === 'me' ? tt('sua') : tt("da IA")}.</p>
        <div className="ai-actions"><button className="btn btn-primary" onClick={() => update((x) => startPlanning(x))}>{tt("Começar a rodada 1")}</button></div>
      </section>
    );
  } else if (g.phase === 'planejar') {
    const live = plannable(g);
    const ruled = mine.filter((u) => u.alive && controlledByAi(g, u));
    const pick = selU && live.some((u) => u.id === selU.id) ? selU : live.find((u) => g.myPlans[u.id] === undefined) ?? live[0];
    const idx = pick ? live.findIndex((u) => u.id === pick.id) : -1;
    const done = live.filter((u) => g.myPlans[u.id]).length;
    const choose = (m: Maneuver) => {
      update((x) => { x.myPlans[pick!.id] = m; });
      const nxt = live.find((u, i) => i > idx && !g.myPlans[u.id]) ?? live.find((u) => u.id !== pick!.id && !g.myPlans[u.id]);
      setTimeout(() => setSel(nxt?.id ?? pick!.id), 350);
    };
    panel = (
      <section className="ai-card ai-ask">
        <p className="ai-kicker">{tt("Rodada")} {g.round}  {tt("· Planejamento")}</p>
        <div className="pl-steps" aria-label={tt("Discos")}>
          {live.map((u, i) => (
            <button key={u.id} type="button" className={`pl-step${pick?.id === u.id ? ' is-on' : ''}${g.myPlans[u.id] ? ' is-done' : ''}`} onClick={() => setSel(u.id)} title={u.name}>
              <span className="num">{i + 1}</span>
            </button>
          ))}
          <span className="pl-count">{tt('{0} de {1} discos', done, live.length)}</span>
        </div>
        <div className="ai-sealed">
          {theirs.filter((u) => u.alive && !u.fixed).map((u) => <div key={u.id} className="ai-disc" title={tt("Disco da IA, fechado")}><span>?</span><small>{u.name}</small></div>)}
        </div>
        {!live.length && <p className="muted">{tt("Nenhuma criatura sua planeja nesta rodada (regra da aventura ou efeito de magia). Revele os discos para seguir.")}</p>}
        {ruled.length > 0 && <p className="ai-restrict">{tt("Sob o controle da IA (Command ou Charm): {0}. A IA já escolheu a manobra.", ruled.map((u) => u.name).join(', '))}</p>}
        {pick && (
          <div className="pl-now">
            <p className="st-kicker">{tt("Disco")} {idx + 1}  {tt("de")} {live.length}</p>
            {pick.side === 'ai' && <p className="ai-callout">{tt("{0} é da IA, mas está sob o seu Command ou Charm: você escolhe a manobra dela.", pick.name)}</p>}
            <h2>{pick.name} <span className="muted">· {pick.flyer && pick.air ? (swooping(pick) ? tt('disco de voo, em rasante') : tt('disco de voo')) : tt('disco de solo')}</span></h2>
            {restrictions(pick).length > 0 && <p className="ai-restrict"><strong>{tt("Cartas de dano:")}</strong> {restrictions(pick).join(' · ')}.</p>}
            {pick.flyer && <p className="muted pl-alt-note">{pick.air ? tt("Está no ar, então usa o disco de voo. Para pousar ou dar rasante, escolha depois de mover, na ativação.") : tt("Está no solo, então usa o disco de solo. Para decolar, escolha depois de mover, na ativação.")}</p>}
            <Dial u={pick} value={g.myPlans[pick.id]} onPick={(m) => m && choose(m)} allow={g.sc ? (m) => scAllows(g, pick, m) : undefined} />
            {pick.flyer && pick.movement?.ground && pick.movement?.flight && (
              <details className="pl-other">
                <summary>{pick.air ? tt("Ver o disco de solo (vale depois de pousar)") : tt("Ver o disco de voo (vale depois de decolar)")}</summary>
                <Dial u={{ ...pick, air: !pick.air, swoop: false }} value={null} onPick={() => {}} view />
              </details>
            )}
            <p className="muted">{tt("O gabarito e a posição final aparecem na mesa. Toque em outra manobra para trocar.")}</p>
          </div>
        )}
        <div className="ai-actions">
          <button className="btn btn-primary btn-lg" disabled={!allPlanned(g)} onClick={() => setReveal(true)}>
            {allPlanned(g) ? tt("Revelar os discos") : tt("Faltam {0} disco(s)", live.length - done)}
          </button>
        </div>
        {reveal && <Reveal g={g} onBack={() => setReveal(false)} onDone={() => { setReveal(false); update((x) => { x.phase = 'ativar'; x.step = 0; x.feed = []; x.awaitingAction = null; x.eventSeq = (x.eventSeq ?? 0) + 1; x.event = { kind: 'phase', seq: x.eventSeq, title: tt("Rodada {0} · Ativação", x.round), sub: tt("Do nível mais baixo para o mais alto, cada criatura se move e faz uma ação.") }; }); }} />}
      </section>
    );
  } else if (g.phase === 'ativar' && awaiting) {
    const bar = canBarAct(awaiting) && !awaiting.tokens.exhausted ? [...awaiting.actions.filter((a) => ['Dodge', 'Target', 'Concentrate'].includes(a)), ...(canChargeAction(g, awaiting) ? ['Charge'] : []), ...(canFeintAction(g, awaiting) ? ['Feint'] : [])] : [];
    const alts = altitudeOptions(g, awaiting);
    const altNow = alts.some((o) => o.id === alt) ? alt : 'stay';
    const act = (a: PlayerAction) => { setPend(null); setAlt('stay'); setFf(''); setSv(''); update((x) => playerAction(x, a, undefined, altNow)); };
    const isFeint = pend?.a.kind === 'bar' && pend.a.action === 'Feint';
    const ffSrc = pend && !isFeint && !pend.free ? freeFeintSource(g, awaiting, pend.a) : null;
    const svOpts = pend && !isFeint && !pend.free ? sivartFreeOptions(g, awaiting, pend.a.kind === 'bar' ? pend.a.action : undefined) : [];
    const ups = !awaiting.tokens.exhausted && canAct(awaiting) && !awaiting.noActionRound ? upgradeOptions(g, awaiting) : [];
    const altBox = alts.length > 1 && (
      <div className="act-alt">
        <p className="st-kicker">{tt("Altitude")} <span className="muted">· {tt("uma mudança por rodada, antes da ação; vale mesmo exausta")}</span></p>
        <div className="pl-alt act-alt-row" role="radiogroup" aria-label={tt("Altitude")}>
          {alts.map((o) => <button key={o.id} type="button" role="radio" aria-checked={altNow === o.id} className={altNow === o.id ? 'is-on' : ''} onClick={() => setAlt(o.id)} title={o.sub}>{o.label}</button>)}
        </div>
        <p className="muted act-alt-sub">{alts.find((o) => o.id === altNow)?.sub}</p>
      </div>
    );
    panel = (
      <section className="ai-card ai-ask">
        <p className="ai-kicker">{tt("Ativação · rodada")} {g.round}</p>
        <Feed lines={g.feed} />
        <h2>{tt("Ação de")} <span className="ai-name is-me">{awaiting.name}</span></h2>
        {g.bump?.unitId === awaiting.id && (
          <div className="act-alt gm-bump">
            <p className="st-kicker">{tt("Onde ela termina")}</p>
            <p className="muted act-alt-sub">{tt("Ela voou e terminaria sobre {0}, que está no solo. Pela regra, quem voa escolhe ficar na frente ou passar e ficar encostada do outro lado.", g.bump.names)}{g.bump.opts.some((o) => o.id.endsWith('180')) ? ` ${tt("Como foi uma Volta, ela também escolhe se gira 180°.")}` : ''}</p>
            <div className="pl-alt act-alt-row" role="radiogroup" aria-label={tt("Onde ela termina")}>
              {g.bump.opts.map((o) => <button key={o.id} type="button" role="radio" aria-checked={g.bump!.picked === o.id} className={g.bump!.picked === o.id ? 'is-on' : ''} onClick={() => update((x) => pickBump(x, o.id))}>{BUMP_LABEL[o.id]}</button>)}
            </div>
          </div>
        )}
        {g.pivot?.unitId === awaiting.id && (
          <div className="act-alt gm-bump">
            <p className="st-kicker">{tt("Nova frente depois do Pivô")}</p>
            <p className="muted act-alt-sub">{tt("Ela fica no lugar e pode girar 90° para um lado, 180° ou manter a frente. Um giro que deixaria a base sobre outra criatura não aparece.")}</p>
            <div className="pl-alt act-alt-row" role="radiogroup" aria-label={tt("Nova frente depois do Pivô")}>
              {g.pivot.opts.map((o) => <button key={o.id} type="button" role="radio" aria-checked={g.pivot!.picked === o.id} className={g.pivot!.picked === o.id ? 'is-on' : ''} onClick={() => update((x) => pickPivot(x, o.id))}>{PIVOT_LABEL[o.id]}</button>)}
            </div>
          </div>
        )}
        {restrictions(awaiting).length > 0 && <p className="ai-restrict"><strong>{tt("Cartas de dano:")}</strong> {restrictions(awaiting).join(' · ')}.</p>}
        {altBox}
        {awaiting.pivotRound === g.round ? <p className="ai-callout">{tt("Ficha de Pivô: ela não faz ação nesta rodada, e quem a atacar rola +1 dado de ataque.")}</p> : awaiting.noActionRound ? <p className="ai-callout">{tt("Sem ação nesta rodada (regra da aventura ou efeito de magia).")}</p> : !canAct(awaiting) ? <p className="ai-callout">{tt("Atordoada: ela não faz ação.")}</p> : awaiting.tokens.exhausted ? <p className="ai-callout">{tt("Exausta: ela não faz ação nesta rodada.")}</p> : (
          pend ? (
            <div className="act-confirm">
              <div className="act-head">{pend.icon && <img src={`/icons/${pend.icon}.png`} alt="" width={44} height={44} />}<strong>{pend.title}</strong></div>
              <p>{pend.desc}</p>
              {pend.uid !== undefined && <UpgradeCardText uid={pend.uid} />}
              {isFeint ? (
                <>
                  <p className="st-kicker">{tt("Para onde ela vai")}</p>
                  <div className="ai-tiles ai-tiles-sm gm-feint">
                    {feintOptions(g, awaiting).map((o) => <Tile key={o.id} onClick={() => act({ kind: 'feint', id: o.id })}>{o.label}</Tile>)}
                  </div>
                  <div className="ai-actions"><button className="btn btn-ghost" onClick={() => setPend(null)}>{tt("Voltar")}</button></div>
                </>
              ) : (
                <>
                  {ffSrc && (
                    <label className="gm-saddle gm-ff">{tt("Finta grátis depois da ação ({0})", ffSrc.name)}
                      <select value={ff} onChange={(e) => setFf(e.target.value)}>
                        <option value="">{tt("não fazer")}</option>
                        {feintOptions(g, awaiting).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                      </select>
                    </label>
                  )}
                  {svOpts.length > 0 && (
                    <label className="gm-saddle gm-ff">{tt("Ação grátis de Sivart depois desta (ele recebe Exaustão)")}
                      <select value={sv} onChange={(e) => setSv(e.target.value)}>
                        <option value="">{tt("não fazer")}</option>
                        {svOpts.map((a) => <option key={a} value={a}>{ACTION_NAME[a]}</option>)}
                      </select>
                    </label>
                  )}
                  <div className="ai-actions"><button className="btn btn-ghost" onClick={() => { setPend(null); setFf(''); setSv(''); }}>{tt("Voltar")}</button><button className="btn btn-primary" autoFocus onClick={() => { if (pend.free && pend.a.kind === 'upgrade') { const k = pend.a.key; setPend(null); update((x) => playerFreeAction(x, k)); } else act({ ...pend.a, ...(ffSrc && ff ? { freeFeint: ff } : {}), ...(sv && svOpts.includes(sv) ? { sivart: sv } : {}) }); }}>{tt("Confirmar")}</button></div>
                </>
              )}
            </div>
          ) :
          <div className="ai-tiles ai-tiles-sm">
            {bar.map((a) => <Tile key={a} onClick={() => setPend({ a: { kind: 'bar', action: a }, title: ACTION_NAME[a], desc: ACT_DESC[a] ?? '', icon: BAR_ICON(a) })}><img src={`/icons/${BAR_ICON(a)}.png`} alt="" width={26} height={26} /> {ACTION_NAME[a]}</Tile>)}
            {creatureActions(awaiting).map((c) => <Tile key={c.id} onClick={() => setPend({ a: { kind: 'creature', id: c.id }, title: c.label, desc: tt("Ação especial da criatura. Usando ela, a criatura não ataca nesta rodada.") })} sub={tt("ela não ataca nesta rodada")}>{c.label}</Tile>)}
            {scActions(g, awaiting).map((c) => <Tile key={c.id} sub={tt("regra da aventura")} onClick={() => setPend({ a: { kind: 'sc', id: c.id }, title: c.label, desc: c.desc })}>{c.label}</Tile>)}
            {cardActions(awaiting).map((c) => <Tile key={c.key} onClick={() => setPend({ a: { kind: 'card', key: c.key }, title: c.label, desc: c.roll ? tt("Usa a ação para tentar se livrar da carta de dano: rola um dado e, se der certo, a carta vira para baixo.") : tt("Usa a ação para virar esta carta de dano para baixo. O efeito dela acaba, mas o dano continua contando.") })}>{c.label}</Tile>)}
          </div>
        )}
        {!pend && ups.length > 0 && (
          <div className="act-ups">
            <p className="st-kicker">{tt("Ações das melhorias")}</p>
            <div className="ai-tiles ai-tiles-sm">
              {ups.map((o) => (
                <Tile key={o.key} disabled={!o.ok} sub={o.ok ? o.sub : o.why} onClick={() => setPend({ a: { kind: 'upgrade', key: o.key }, title: o.label, desc: `${tt("No simulador:")} ${o.does} ${tt("Custo:")} ${o.sub}.`, uid: o.uid, free: o.free })}>{o.label}</Tile>
              ))}
            </div>
          </div>
        )}
        {!pend && <><p className="muted">{tt("Toque numa ação para ver o que ela faz antes de confirmar.")}</p>
        <div className="ai-actions"><button className="btn btn-ghost" onClick={() => act({ kind: 'none' })}>{awaiting.noActionRound || awaiting.tokens.exhausted || !canAct(awaiting) ? (altNow !== 'stay' ? tt("Confirmar altitude") : tt("Continuar")) : tt("Sem ação")}</button></div></>}
      </section>
    );
  } else if (g.phase === 'combate' && cur) {
    const opts = cur.side === 'me' && !g.report ? attackOptions(g, cur) : [];
    const chs = cur.side === 'me' && !g.report ? chargeSpeeds(g, cur) : [];
    panel = (
      <section className="ai-card ai-ask">
        <p className="ai-kicker">{tt("Combate ·")} {g.step + 1}  {tt("de")} {order.length}  {tt("· nível")} {cur.level}</p>
        {g.step === 0 && !g.report && <Feed lines={g.feed} />}
        {onth && !g.report ? (
          <div className="gm-onth">
            <h2>{tt("Ataque de")} <span className="ai-name is-me">{cur.name}</span></h2>
            <p className="st-kicker">{onth.o.label} → {onth.o.targets[0]?.name}</p>
            <div className="cb-dice gm-onth-dice">
              {onth.faces.map((f, i) => (
                <span key={i} className={`cb-die cb-die-atk is-${f}`}>{f === 'blank' ? null : <img src={`/icons/${f === 'crit' ? 'critical' : f === 'eye' ? 'concentrate' : 'hit'}.png`} alt={f} width={34} height={34} />}</span>
              ))}
            </div>
            <p className="ai-callout">{tt("Habilidade de Ontharr Frume: depois de rolar os dados de ataque, ele pode rolar o ataque inteiro de novo. Se fizer isso, recebe uma ficha de Exaustão. As fichas de Alvo e Concentração são usadas depois, na rolagem que valer.")}</p>
            <div className="ai-actions">
              <button className="btn btn-ghost" onClick={() => ontharrDecide(false)}>{tt("Manter esta rolagem")}</button>
              <button className="btn btn-primary" autoFocus onClick={() => ontharrDecide(true)}>{tt("Rolar tudo de novo")}</button>
            </div>
          </div>
        ) : g.report ? <p className="muted">{tt("Resultado no centro da tela.")}</p> : opts.length || chs.length ? (
          <>
            <h2>{tt("Ataque de")} <span className="ai-name is-me">{cur.name}</span></h2>
            {chainStep(g, cur) ? (
              <p className="ai-callout">{chainStep(g, cur)!.kind === 'claw' ? tt("Close Quarters: depois da Mordida a Alcance 1, ela ataca o mesmo alvo com as Garras. Restam {0} ataque(s) na sequência.", g.chain!.queue.length) : chainStep(g, cur)!.kind === 'haste' ? tt("Haste: escolha o 2º ataque com arma primária, com 1 dado a menos.") : tt("Wise Counselor: um ataque a mais nesta rodada. Se atacar, ela recebe Exaustão.")}</p>
            ) : <p className="muted">{tt("Só aparecem os ataques com alvo no arco e no alcance. O app rola os dados e gasta as suas fichas de Alvo e Concentração.")}</p>}
            {!chainStep(g, cur) && <WeaponList g={g} u={cur} />}
            {chs.length > 0 && (
              <div className="gm-charge">
                <p className="ai-callout"><img src="/icons/charge.png" alt="" width={18} height={18} /> {tt("Ela tem a ficha de Investida. Antes de escolher o alvo, pode gastá-la para avançar em linha reta, mesmo passando por cima de outras bases. Depois só ataca corpo a corpo nesta rodada, com +1 dado contra quem estiver no arco frontal.")}{opts.length ? ` ${tt("Os ataques abaixo são sem a Investida.")}` : ''}</p>
                {chs.map((sp) => {
                  const after = optionsAfterCharge(g, cur, sp).filter((o) => o.charge);
                  const names = [...new Set(after.map((o) => `${o.label} → ${o.targets[0]?.name} (${o.dice})`))];
                  return (
                    <button key={sp} type="button" className="ai-tile ai-weapon is-chain" onClick={() => update((x) => { doCharge(x, x.units.find((y) => y.id === cur.id)!, sp); })}>
                      <span className="ai-tile-main">{tt("Gastar a Investida: avançar com a Reta {0}", sp)}{sp === 2 ? tt(" (Momentum)") : ''}</span>
                      <span className="ai-tile-sub">{names.length ? tt("depois do avanço: {0}", names.join(', ')) : tt("depois do avanço, nenhum inimigo fica ao alcance do corpo a corpo")}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {saddleSlot(cur) && opts.some((o) => o.primary) && (
              <label className="gm-saddle"><input type="checkbox" checked={useSaddle} onChange={(e) => setUseSaddle(e.target.checked)} /> {tt("{0}: +1 dado no ataque com arma primária (põe 2 fichas de duração)", saddleSlot(cur)!.name)}</label>
            )}
            {opts.some((o) => warCasterFor(cur, o)) && (
              <label className="gm-saddle"><input type="checkbox" checked={useWc} onChange={(e) => setUseWc(e.target.checked)} /> {tt("War Caster: +1 dado na próxima magia de ataque (desativa a carta)")}</label>
            )}
            <div className="ai-tiles ai-weapons">
              {opts.map((o) => (
                <button key={o.key} type="button" className={`ai-tile ai-weapon${o.special ? ' is-special' : ''}${o.haste || o.chain ? ' is-chain' : ''}`} onClick={() => { const sd = useSaddle && o.primary; const wc = useWc && warCasterFor(cur, o); setUseSaddle(false); setUseWc(false); playerAttack(cur, o, !!sd, !!wc); }}>
                  <span className="ai-tile-main">{o.label}{(o.primary && useSaddle && saddleSlot(cur)) || (useWc && warCasterFor(cur, o)) ? tt(" (+1 dado)") : ''}</span><span className="ai-tile-sub">{o.sub}</span>
                </button>
              ))}
            </div>
            <div className="ai-actions">
              {chainStep(g, cur)
                ? <button className="btn btn-ghost" onClick={() => update((x) => { if (skipChainStep(x)) { x.extraTurn = null; if (x.step + 1 < combatOrder(x).length) x.step += 1; else endRound(x); } })}>{tt("Pular este ataque")}</button>
                : <button className="btn btn-ghost" onClick={() => update((x) => { x.report = { attacker: cur.name, side: 'me', weapon: tt("nenhum ataque"), hits: [], drawn: [], text: tt("Você decidiu não atacar.") }; })}>{tt("Não atacar")}</button>}
            </div>
          </>
        ) : <p className="muted">{tt("Resolvendo…")}</p>}
      </section>
    );
  } else if (g.phase === 'acabou') {
    const pts = destroyedPoints(g, costs);
    const res = g.sc?.result;
    const adv = g.sc ? adventureBySlug(g.sc.slug) : undefined;
    const out = res?.outcome ? adv?.outcomes.find((o) => o.id === res.outcome) : undefined;
    panel = (
      <section className="ai-card ai-ask">
        <p className="ai-kicker">{tt("Fim")} {g.sc ? tt("da aventura") : tt("da partida")} · {g.round}  {tt("rodada(s)")}</p>
        {res && <p className={`adv-verdict is-${res.win}`}>{res.win === 'me' ? tt("Você venceu") : res.win === 'ai' ? tt("A IA venceu") : tt("Empate")}</p>}
        <h2>{winner(g)}</h2>
        {out && (
          <div className="adv-outcome-card">
            <p className="ai-kicker">{tt("Depois da batalha")} {out.id}</p>
            <h3>{out.title}</h3>
            <p>{out.summary}</p>
            <ul className="adv-rewards">{out.rewards.map((r) => <li key={r}>{r}</li>)}</ul>
          </div>
        )}
        <p>{tt("Pontos destruídos: você")} <strong>{pts.byMe}</strong>{tt(", a IA")} <strong>{pts.byAi}</strong>.</p>
        {g.stats && <p className="muted">{tt("Dano causado: você")} {g.stats.dealt.me}{tt(", a IA")} {g.stats.dealt.ai}{tt(". Críticos: você")} {g.stats.crits.me}{tt(", a IA")} {g.stats.crits.ai}.</p>}
        <div className="ai-actions">
          <button className="btn btn-primary" onClick={() => { setG(null); setHistory([]); }}>{tt("Nova partida")}</button>
          {adv && <Link className="btn btn-ghost" to={`/aventuras/${adv.slug}`}>{tt("Ler a aventura")}</Link>}
          <Link className="btn btn-ghost" to="/historico">{tt("Meu histórico")}</Link>
        </div>
      </section>
    );
  }

  const unitList = (list: Unit[]) => list.map((u) => <div key={u.id}><UnitRow u={u} active={sel === u.id} onClick={() => setSel(sel === u.id ? null : u.id)} />{sel === u.id && <UnitAbilities u={u} />}</div>);
  const board = (
    <div className={`gm-board${moving ? ' is-moving' : ''}`} ref={boardRef}>
      {moving && <div className={`gm-moving side-${moving.side}`}><span>{moving.side === 'me' ? tt("Você move") : tt("A IA move")}</span><strong>{moving.name}</strong></div>}
      <TableBoard
        units={g.units}
        poses={g.poses}
        setPoses={(p) => update((x) => { x.poses = p; })}
        mode={g.phase === 'posicionar' ? 'place' : 'view'}
        movable={(id) => id.startsWith('me') && !g.units.find((u) => u.id === id)?.fixed}
        scene={g.sc}
        selected={sel}
        onSelect={setSel}
        ghosts={ghosts}
        ghostPoses={bumpGhosts}
        hideSide
        highlight={[awaiting?.id, cur?.id, g.event?.kind === 'move' ? g.event.unitId : undefined, g.phase === 'planejar' ? sel ?? undefined : undefined].filter(Boolean) as string[]}
        anim={g.event?.kind === 'move' && g.event.from && g.event.to ? { id: g.event.unitId, from: g.event.from, path: g.event.path, to: g.event.to, seq: g.event.seq } : null}
        arcsFor={cur?.id ?? awaiting?.id ?? null}
        zones={g.zones}
      />
    </div>
  );
  const stage = (g.report || (g.event && moving?.seq !== g.event.seq)) && (
    <Stage
      key={g.report ? `r${g.round}-${g.step}` : `e${g.event?.seq}`}
      ev={g.report ? null : g.event}
      report={g.report}
      anim={settings.diceAnim !== false}
      uidOf={(id) => g.units.find((u) => u.id === id)?.uid}
      onNext={g.report ? nextAttack : dismiss}
      nextLabel={g.report ? (g.phase === 'acabou' ? tt("Ver o resultado") : g.extraTurn ? tt("Continuar o combate") : g.step + 1 < order.length ? tt("Próximo ataque") : tt("Encerrar a rodada")) : g.event?.kind === 'move' && g.awaitingAction ? tt("Escolher a ação") : tt("Continuar")}
    />
  );

  if (arena) {
    return (
      <div className="arena">
        {bar}
        <div className="arena-main">
          <aside className="arena-rail is-me">
            <p className="ai-kicker">{tt("Sua legião")}</p>
            {unitList(mine)}
            <p className="muted ai-abil-hint">{tt("Toque numa criatura para ver a habilidade e as melhorias dela.")}</p>
          </aside>
          <main className="arena-stage">{board}</main>
          <aside className="arena-rail is-ai">
            <div className="arena-panel">{panel}</div>
            {g.sc && <ScenarioCard g={g} />}
            <p className="ai-kicker">{tt("Legião da IA")}</p>
            {unitList(theirs)}
          </aside>
        </div>
        {stage}
        {showLog && (
          <div className="arena-log" role="dialog" aria-label={tt("Histórico da partida")}>
            <div className="arena-log-head"><strong>{tt("Histórico da partida")}</strong><button className="btn btn-ghost" onClick={() => setShowLog(false)}>{tt("Fechar")}</button></div>
            <ol>{g.log.map((l, i) => <li key={i}>{l}</li>)}</ol>
          </div>
        )}
        {g.phase === 'acabou' && !g.report && (
          <ArenaEnd g={g} pts={destroyedPoints(g, costs)} onAgain={() => { setG(null); setHistory([]); }} />
        )}
      </div>
    );
  }

  return (
    <Shell>
      <div className="ai-page">
        {head}
        <ol className="ai-phases">
          {phases.map(([p, l], i) => <li key={p} className={g.phase === p ? 'is-on' : ''}><span className="num">{i + 1}</span>{l}</li>)}
          <li className="gm-round">{tt("Rodada")} {g.round}  {tt("· iniciativa")} {g.initiative === 'me' ? tt('sua') : tt("da IA")}</li>
        </ol>
        <div className="gm-layout">
          <div className={`gm-board${moving ? ' is-moving' : ''}`} ref={boardRef}>
            {moving && <div className={`gm-moving side-${moving.side}`}><span>{moving.side === 'me' ? tt("Você move") : tt("A IA move")}</span><strong>{moving.name}</strong></div>}
            <TableBoard
              units={g.units}
              poses={g.poses}
              setPoses={(p) => update((x) => { x.poses = p; })}
              mode={g.phase === 'posicionar' ? 'place' : 'view'}
              movable={(id) => id.startsWith('me') && !g.units.find((u) => u.id === id)?.fixed}
              scene={g.sc}
              selected={sel}
              onSelect={setSel}
              ghosts={ghosts}
              ghostPoses={bumpGhosts}
              hideSide
              highlight={[awaiting?.id, cur?.id, g.event?.kind === 'move' ? g.event.unitId : undefined, g.phase === 'planejar' ? sel ?? undefined : undefined].filter(Boolean) as string[]}
              anim={g.event?.kind === 'move' && g.event.from && g.event.to ? { id: g.event.unitId, from: g.event.from, path: g.event.path, to: g.event.to, seq: g.event.seq } : null}
              arcsFor={cur?.id ?? awaiting?.id ?? null}
        zones={g.zones}
            />
          </div>
          <div className="gm-side">
            {panel}
            {g.sc && <ScenarioCard g={g} />}
            <div className="gm-units">
              <p className="ai-kicker">{tt("Sua legião")}</p>
              {mine.map((u) => <div key={u.id}><UnitRow u={u} active={sel === u.id} onClick={() => setSel(sel === u.id ? null : u.id)} />{sel === u.id && <UnitAbilities u={u} />}</div>)}
              <p className="ai-kicker">{tt("Legião da IA")}</p>
              {theirs.map((u) => <div key={u.id}><UnitRow u={u} active={sel === u.id} onClick={() => setSel(sel === u.id ? null : u.id)} />{sel === u.id && <UnitAbilities u={u} />}</div>)}
              <p className="muted ai-abil-hint">{tt("Toque numa criatura para ver a habilidade e as melhorias dela.")}</p>
            </div>
          </div>
        </div>
        {(g.report || (g.event && moving?.seq !== g.event.seq)) && (
          <Stage
            key={g.report ? `r${g.round}-${g.step}` : `e${g.event?.seq}`}
            ev={g.report ? null : g.event}
            report={g.report}
            anim={settings.diceAnim !== false}
            uidOf={(id) => g.units.find((u) => u.id === id)?.uid}
            onNext={g.report ? nextAttack : dismiss}
            nextLabel={g.report ? (g.phase === 'acabou' ? tt("Ver o resultado") : g.extraTurn ? tt("Continuar o combate") : g.step + 1 < order.length ? tt("Próximo ataque") : tt("Encerrar a rodada")) : g.event?.kind === 'move' && g.awaitingAction ? tt("Escolher a ação") : tt("Continuar")}
          />
        )}
        <details className="ai-log"><summary>{tt("Histórico da partida")}</summary><ol>{g.log.map((l, i) => <li key={i}>{l}</li>)}</ol></details>
      </div>
    </Shell>
  );
}

/** Texto da carta de melhoria, para conferir antes de confirmar a ação. */
function UpgradeCardText({ uid }: { uid: number }) {
  const { upgradeText } = useCardLang();
  const x = catalog.upgradeByUid.get(uid);
  if (!x) return null;
  return <details className="act-card"><summary>{tt("Texto da carta")}</summary><CardText text={upgradeText(uid, x.text)} iconSize={14} /></details>;
}

/** As armas primárias da criatura, com o arco de cada uma e o motivo quando não há alvo. */
function WeaponList({ g, u }: { g: Game; u: Unit }) {
  const ws = weaponStatus(g, u);
  if (ws.length < 2 && ws.every((w) => w.ok)) return null;
  return (
    <ul className="gm-weapons" aria-label={tt("Armas primárias")}>
      {ws.map((w) => (
        <li key={w.label} className={w.ok ? 'is-ok' : ''}>
          <strong>{w.label}</strong> <span className="muted">{w.arc === 'B' ? tt("arco traseiro") : w.arc === '360' ? tt("todas as direções") : tt("arco frontal")} · {tt("alcance")} {w.range} · {w.kind === 'Melee' ? tt("corpo a corpo") : tt("à distância")}</span>
          {!w.ok && <span className="gm-weapons-why">{w.why}</span>}
        </li>
      ))}
    </ul>
  );
}

function Feed({ lines }: { lines: string[] }) {
  if (!lines.length) return null;
  return (
    <div className="ai-feed">
      <p className="ai-kicker">{tt("O que aconteceu na mesa")}</p>
      <ul>{lines.map((f, i) => <li key={i}>{f}</li>)}</ul>
    </div>
  );
}

/** Aventura em jogo: lados, contadores, objetivos e regras especiais. */
function ScenarioCard({ g }: { g: Game }) {
  const sc = g.sc!;
  const adv = adventureBySlug(sc.slug);
  if (!adv) return null;
  const counters: string[] = [];
  if (sc.count.time !== undefined) counters.push(tt("Fichas de tempo: {0} de 9", sc.count.time));
  if (sc.count.pts !== undefined) counters.push(tt("Fichas do Mal: {0} de 5{1}", sc.count.pts, sc.flags.breach ? tt(" · há brecha") : ''));
  if (sc.count.geysers !== undefined) counters.push(tt("Gêiseres na mesa: {0} (a ajuda chega com 1)", sc.count.geysers));
  if (sc.count.clues !== undefined) counters.push(tt("Pistas levadas para fora: {0} de 2", sc.count.clues));
  if (sc.slug === 'atras-das-linhas-inimigas') counters.push(sc.flags.revealed ? tt("A tropa foi vista pelo Inimigo.") : tt("A tropa ainda está escondida."));
  if (sc.slug === 'baronato-inferior') counters.push(sc.flags.passed ? tt("Maximilian já usou a passagem pela parede.") : tt("Maximilian ainda pode atravessar uma parede."));
  const w = g.units.find((u) => u.obj === 'wagon');
  if (w) counters.push(tt("Carroça: {0} de 6{1}", left(w), left(w) <= 3 ? tt(" · imóvel") : ''));
  return (
    <section className="ai-card gm-adv">
      <p className="ai-kicker">{tt("Aventura")} {adv.number}</p>
      <h3>{adv.title}</h3>
      <p className="muted">{tt("Você:")} <strong>{sc.names.me}</strong>  {tt("· IA:")} <strong>{sc.names.ai}</strong></p>
      {counters.length > 0 && <ul className="gm-adv-count">{counters.map((c) => <li key={c}>{c}</li>)}</ul>}
      <details open>
        <summary>{tt("Objetivos")}</summary>
        {adv.objectives.map((o) => <div key={o.side} className="gm-adv-obj"><strong>{o.side}</strong><ul>{o.text.map((t) => <li key={t}>{t}</li>)}</ul></div>)}
      </details>
      <details>
        <summary>{tt("Regras especiais")}</summary>
        <dl className="gm-adv-rules">{adv.specialRules.map((r) => <div key={r.title}><dt>{r.title}</dt><dd>{r.text}</dd></div>)}</dl>
      </details>
      <details>
        <summary>{tt("No simulador")}</summary>
        <ul>{scenarioNotes(sc.slug).map((n) => <li key={n}>{n}</li>)}</ul>
      </details>
    </section>
  );
}
