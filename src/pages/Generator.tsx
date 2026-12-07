import { useEffect, useState } from 'react';
import { PageHead } from '../ui/PageHead';
import { useNavigate, useSearchParams } from '../ui/router';
import { ENUM_ELEMENTS, encodeLegion } from '../engine/engine';
import { generateLegions, storyTerms, type AlignmentPick, type Context, type Focus, type GeneratedLegion, type Play, type Style, type Synergy } from '../engine/generator';
import { catalog, useStore } from '../store';
import { ALIGN_LABEL, GameIcon, SLOT_LABEL } from '../ui/bits';
import { Shell } from '../ui/Shell';
import { CreatureCard, UpgradeCard } from '../ui/Cards';
import { WithOfficialCard } from '../ui/OfficialCard';
import { InsightView } from '../ui/InsightView';
import { PrintDialog, PrintSheet } from '../ui/Print';
import { analyzeLegion } from '../engine/analyzer';
import { siteUrl, tt } from '../i18n/t';

const POINTS = [60, 90, 120, 150, 180, 200, 240, 300];
const STYLES: [Style, string, string][] = [
  ['elite', tt("Poucos e fortes"), tt("2 ou 3 criaturas grandes, bem equipadas")],
  ['equilibrada', tt("Equilibrada"), tt("3 a 6 criaturas, pontos divididos")],
  ['enxame', tt("Muitas criaturas"), tt("tropas e criaturas baratas em número")],
];
const PLAYS: [Play, string, string][] = [
  ['agressivo', tt("Ataque direto"), tt("criaturas com muitos dados de ataque")],
  ['defensivo', tt("Resistir"), tt("agilidade, armadura e vida altas")],
  ['distancia', tt("À distância"), tt("ataques de longe, sem encostar")],
  ['sopros', tt("Sopros em área"), tt("dragões com sopros que pegam vários alvos")],
  ['magia', tt("Magia"), tt("slots de feitiços arcanos e divinos")],
];
const FOCUS: [Focus, string][] = [['dragao', tt("Dragões")], ['tropa', tt("Tropas")], ['heroi', tt("Heróis e montarias")], ['monstro', tt("Monstros")]];
const SYN: [Synergy, string, string][] = [
  ['livre', tt("Sem regra"), tt("qualquer combinação")],
  ['elemento', tt("Mesmo elemento"), tt("criaturas do elemento da primeira escolhida")],
  ['alinhamento', tt("Mesmo alinhamento"), tt("todas Boas, Más ou Neutras")],
];
const CTX: [Context, string, string][] = [
  ['aberto', tt("Campo aberto"), tt("batalha direta")],
  ['objetivos', tt("Objetivos"), tt("segurar pontos no solo, muitas ativações")],
  ['obstaculos', tt("Muitos obstáculos"), tt("voadoras passam por cima")],
];
const STORY_EX = [tt("O Culto do Dragão prepara a volta de Tiamat"), tt("Anões e dragões metálicos defendem a montanha"), tt("Mortos-vivos e sombras no pântano"), tt("Elfos da floresta e um dragão verde")];
const ALIGNS: [AlignmentPick, string][] = [
  ['qualquer', tt("Qualquer")],
  ['Good', tt("Bom")],
  ['Evil', tt("Mau")],
  ['Neutral', tt("Neutro")],
];

export function Generator() {
  const { replace, notify, settings } = useStore();
  const navigate = useNavigate();
  // Os filtros vivem no endereço, para que um resultado possa ser compartilhado: ?pontos=200&estilo=elite&semente=123
  const [params, setParams] = useSearchParams();
  const qp = Number(params.get('pontos')) || 120;
  const [points, setPoints] = useState(POINTS.includes(qp) ? qp : 120);
  const [custom, setCustom] = useState(POINTS.includes(qp) ? '' : String(qp));
  const [style, setStyle] = useState<Style>((['elite', 'equilibrada', 'enxame'] as Style[]).find((x) => x === params.get('estilo')) ?? 'equilibrada');
  const [alignment, setAlignment] = useState<AlignmentPick>((['qualquer', 'Good', 'Evil', 'Neutral'] as AlignmentPick[]).find((x) => x === params.get('alinhamento')) ?? 'qualquer');
  const [element, setElement] = useState(params.get('elemento') ?? '');
  const [dragonsOnly, setDragonsOnly] = useState(params.get('dragoes') === '1');
  const [ownedOnly, setOwnedOnly] = useState(params.get('colecoes') === '1');
  const [initiative, setInitiative] = useState(params.get('iniciativa') === '1');
  const [seed, setSeed] = useState(() => Number(params.get('semente')) || Date.now() % 100000);
  const [play, setPlay] = useState<Play | ''>((params.get('jogo') as Play) ?? '');
  const [focus, setFocus] = useState<Focus[]>(params.get('foco') ? (params.get('foco')!.split(',') as Focus[]) : []);
  const [synergy, setSynergy] = useState<Synergy>((params.get('sinergia') as Synergy) ?? 'livre');
  const [context, setContext] = useState<Context>((params.get('cenario') as Context) ?? 'aberto');
  const [story, setStory] = useState(params.get('historia') ?? '');
  const [results, setResults] = useState<GeneratedLegion[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [printIdx, setPrintIdx] = useState<number | null>(null);
  const [dialog, setDialog] = useState(false);

  useEffect(() => {
    document.title = tt("Gerador de legião · Attack Wing");
    if (params.get('semente')) run(seed);
  }, []);

  const limit = custom.trim() ? Math.max(20, Math.min(400, Number(custom) || 0)) : points;
  const nStrat = (play ? 1 : 0) + (focus.length ? 1 : 0) + (synergy !== 'livre' ? 1 : 0) + (context !== 'aberto' ? 1 : 0);
  const nStory = story.trim() ? 1 : 0;
  const nFilt = (alignment !== 'qualquer' ? 1 : 0) + (element ? 1 : 0) + (dragonsOnly ? 1 : 0) + (ownedOnly ? 1 : 0) + (initiative ? 1 : 0);
  const [acc, setAcc] = useState(() => ({ strat: nStrat > 0, story: nStory > 0, filt: nFilt > 0 }));
  const owned = Object.values(settings.sets).filter((v) => v !== false).length;

  const run = (nextSeed = seed) => {
    setBusy(true);
    setSeed(nextSeed);
    const q: Record<string, string> = { pontos: String(limit), estilo: style, semente: String(nextSeed) };
    if (alignment !== 'qualquer') q.alinhamento = alignment;
    if (element) q.elemento = element;
    if (dragonsOnly) q.dragoes = '1';
    if (ownedOnly) q.colecoes = '1';
    if (initiative) q.iniciativa = '1';
    if (play) q.jogo = play;
    if (focus.length) q.foco = focus.join(',');
    if (synergy !== 'livre') q.sinergia = synergy;
    if (context !== 'aberto') q.cenario = context;
    if (story.trim()) q.historia = story.trim();
    setParams(q, { replace: true });
    // Deixa o navegador pintar o estado "gerando" antes do cálculo.
    window.setTimeout(() => {
      const out = generateLegions(catalog, {
        points: limit,
        style,
        alignment,
        element,
        dragonsOnly,
        sets: ownedOnly ? settings.sets : null,
        initiative,
        seed: nextSeed,
        profile: { play: play || undefined, focus, synergy, context, story },
      });
      setResults(out);
      setBusy(false);
    }, 30);
  };

  const open = (g: GeneratedLegion, i: number) => {
    replace(g.legion, tt("Legião gerada {0} pts ({1})", limit, i + 1));
    notify('ok', tt("Legião aberta no construtor. Ajuste o que quiser."));
    navigate('/construtor');
  };

  const copy = async (g: GeneratedLegion) => {
    const url = siteUrl(`/link/${encodeLegion(g.legion)}`);
    try {
      await navigator.clipboard.writeText(url);
      notify('ok', tt("Link da legião copiado."));
    } catch {
      window.prompt(tt("Copie o link:"), url);
    }
  };

  return (
    <Shell>
      <div className="gen">
        <PageHead group="Montar" title={tt("Gerador de legião")}>
          
          {tt("Escolha os pontos, o estilo de jogo e a história. O gerador monta legiões completas dentro das regras de Construção de Legiões, com custos, slots, nomes únicos e artefatos conferidos carta a carta.")}
        </PageHead>

        <form
          className="gen-form"
          onSubmit={(e) => {
            e.preventDefault();
            run(Date.now() % 100000);
          }}
        >
          <fieldset className="gen-field">
            <legend>{tt("Pontos de legião")}</legend>
            <div className="seg">
              {POINTS.map((p) => (
                <button type="button" key={p} className={!custom && points === p ? 'is-on' : ''} aria-pressed={!custom && points === p} onClick={() => { setPoints(p); setCustom(''); }}>
                  {p}
                </button>
              ))}
              <input
                aria-label={tt("Outro total de pontos")}
                className={custom ? 'is-on' : ''}
                inputMode="numeric"
                placeholder={tt("Outro")}
                value={custom}
                onChange={(e) => setCustom(e.target.value.replace(/\D/g, '').slice(0, 3))}
              />
            </div>
            <p className="gen-hint">{tt("O livro recomenda 120 ou 200; 60 com só a caixa básica.")}</p>
          </fieldset>

          <fieldset className="gen-field gen-style">
            <legend>{tt("Estilo")}</legend>
            <div className="style-cards">
              {STYLES.map(([v, l, d]) => (
                <label key={v} className={style === v ? 'style-card is-on' : 'style-card'}>
                  <input type="radio" name="style" value={v} checked={style === v} onChange={() => setStyle(v)} />
                  <strong>{l}</strong>
                  <span>{d}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <details className="gen-acc gen-wide" open={acc.strat} onToggle={(e) => { const o = (e.currentTarget as HTMLDetailsElement).open; setAcc((a) => (a.strat === o ? a : { ...a, strat: o })); }}>
            <summary>
              <span className="gen-acc-title">{tt("Estratégia (opcional)")}</span>
              <span className="gen-acc-hint">{nStrat > 0 ? tt("{0} ajuste(s) ativo(s)", nStrat) : tt("Como vencer, tipos de criatura, sinergia e cenário")}</span>
            </summary>
            <div className="gen-acc-body">
              <fieldset className="gen-field gen-wide">
                <legend>{tt("Como você quer vencer?")}</legend>
                <div className="style-cards style-cards-5">
                  {PLAYS.map(([v, l, d]) => (
                    <label key={v} className={play === v ? 'style-card is-on' : 'style-card'}>
                      <input type="radio" name="play" checked={play === v} onChange={() => setPlay(v)} onClick={() => play === v && setPlay('')} />
                      <strong>{l}</strong><span>{d}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="gen-field">
                <legend>{tt("Que criaturas você quer ver na mesa?")}</legend>
                <div className="seg seg-wrap">
                  {FOCUS.map(([v, l]) => <button type="button" key={v} className={focus.includes(v) ? 'is-on' : ''} aria-pressed={focus.includes(v)} onClick={() => setFocus((f) => (f.includes(v) ? f.filter((x) => x !== v) : [...f, v]))}>{l}</button>)}
                </div>
                <p className="gen-hint">{tt("Pode marcar mais de um. Sem marcar, vale qualquer tipo.")}</p>
              </fieldset>

              <fieldset className="gen-field">
                <legend>{tt("Sinergia")}</legend>
                <div className="seg seg-wrap">
                  {SYN.map(([v, l, d]) => <button type="button" key={v} title={d} className={synergy === v ? 'is-on' : ''} aria-pressed={synergy === v} onClick={() => setSynergy(v)}>{l}</button>)}
                </div>
                <p className="gen-hint">{SYN.find((x) => x[0] === synergy)![2]}</p>
              </fieldset>

              <fieldset className="gen-field">
                <legend>{tt("Cenário da partida")}</legend>
                <div className="seg seg-wrap">
                  {CTX.map(([v, l, d]) => <button type="button" key={v} title={d} className={context === v ? 'is-on' : ''} aria-pressed={context === v} onClick={() => setContext(v)}>{l}</button>)}
                </div>
                <p className="gen-hint">{CTX.find((x) => x[0] === context)![2]}</p>
              </fieldset>
            </div>
          </details>

          <details className="gen-acc gen-wide" open={acc.story} onToggle={(e) => { const o = (e.currentTarget as HTMLDetailsElement).open; setAcc((a) => (a.story === o ? a : { ...a, story: o })); }}>
            <summary>
              <span className="gen-acc-title">{tt("História da legião (opcional)")}</span>
              <span className="gen-acc-hint">{nStory > 0 ? tt("{0} ajuste(s) ativo(s)", nStory) : tt("Descreva o tema e o gerador procura cartas que combinem")}</span>
            </summary>
            <div className="gen-acc-body">
              <fieldset className="gen-field gen-wide">
                <legend>{tt("A história da sua legião")}</legend>
                <textarea className="gen-story" rows={3} value={story} onChange={(e) => setStory(e.target.value)} placeholder={tt("Conte em poucas palavras quem são e o que querem. Ex.: um bando de mortos-vivos servindo um dragão negro no pântano.")} />
                <div className="gen-story-ex">
                  {STORY_EX.map((x) => <button type="button" key={x} onClick={() => setStory(x)}>{x}</button>)}
                </div>
                {story.trim() && <p className="gen-hint">{tt("Termos reconhecidos:")} {storyTerms(story).slice(0, 10).join(', ') || tt("nenhum ainda; tente citar cores de dragão, raças, elementos ou nomes de cartas")}.</p>}
              </fieldset>
            </div>
          </details>

          <details className="gen-acc gen-wide" open={acc.filt} onToggle={(e) => { const o = (e.currentTarget as HTMLDetailsElement).open; setAcc((a) => (a.filt === o ? a : { ...a, filt: o })); }}>
            <summary>
              <span className="gen-acc-title">{tt("Filtros de cartas (opcional)")}</span>
              <span className="gen-acc-hint">{nFilt > 0 ? tt("{0} ajuste(s) ativo(s)", nFilt) : tt("Alinhamento, elemento, só dragões, coleções e iniciativa")}</span>
            </summary>
            <div className="gen-acc-body">
              <fieldset className="gen-field">
                <legend>{tt("Alinhamento")}</legend>
                <div className="seg">
                  {ALIGNS.map(([v, l]) => (
                    <button type="button" key={v} className={alignment === v ? 'is-on' : ''} aria-pressed={alignment === v} onClick={() => setAlignment(v)}>
                      {v !== 'qualquer' && <GameIcon type={v} color size={18} title={ALIGN_LABEL[v]} />} {l}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="gen-field">
                <legend>{tt("Elemento")}</legend>
                <select value={element} onChange={(e) => setElement(e.target.value)}>
                  <option value="">{tt("Qualquer")}</option>
                  {ENUM_ELEMENTS.map((e) => <option key={e} value={e}>{e}</option>)}
                </select>
              </fieldset>

              <div className="gen-checks">
                <label className="check"><input type="checkbox" checked={dragonsOnly} onChange={(e) => setDragonsOnly(e.target.checked)} /><span>{tt("Só dragões")}</span></label>
                <label className="check"><input type="checkbox" checked={ownedOnly} onChange={(e) => setOwnedOnly(e.target.checked)} /><span>{tt("Só as minhas coleções (")}{owned})</span></label>
                <label className="check"><input type="checkbox" checked={initiative} onChange={(e) => setInitiative(e.target.checked)} /><span>{tt("Ficar 1 a 3 pontos abaixo para disputar a iniciativa")}</span></label>
              </div>
            </div>
          </details>

          <div className="gen-go">
            <button className="btn btn-primary btn-lg" disabled={busy}>{busy ? tt("Montando legiões…") : results ? tt("Gerar outras") : tt("Gerar legiões")}</button>
            {results && <span className="gen-seed">{tt("Semente")} {seed}</span>}
          </div>
        </form>

        <section className="gen-results" aria-label={tt("Legiões geradas")} aria-busy={busy}>
          {!results && !busy && (
            <div className="gen-rules">
              <h2>{tt("As regras que o gerador segue")}</h2>
              <ul>
                <li>{tt("A soma dos custos de criaturas e melhorias fica igual ou abaixo do total combinado.")}</li>
                <li>{tt("Cada carta de nome único aparece uma só vez na legião, criatura ou melhoria.")}</li>
                <li>{tt("Nenhuma criatura equipa duas cópias da mesma melhoria.")}</li>
                <li>{tt("Cada ícone da faixa de melhorias recebe uma melhoria daquele tipo, com restrições, nível mínimo de feitiço e penalidades de custo aplicadas.")}</li>
                <li>{tt("Um artefato por legião, salvo cartas que liberam mais.")}</li>
                <li>{tt("Alinhamentos podem ser misturados. Quem gasta menos pontos decide a iniciativa.")}</li>
              </ul>
              <p className="muted">{tt("Livro de regras de D&D Attack Wing, Construção de Legiões, páginas 28 e 29.")} <a className="text-link" href="/manual/attack-wing-livro-de-regras.pdf" target="_blank" rel="noopener">{tt("Abrir o livro")}</a></p>
            </div>
          )}
          {busy && <p className="gen-busy">{tt("Testando dezenas de combinações…")}</p>}
          {results && !busy && results.length === 0 && (
            <div className="empty-block">{tt("Nenhuma legião cabe nesses filtros. Tente mais pontos, outro alinhamento ou desmarque Só dragões.")}</div>
          )}
          {results && !busy && results.map((g, i) => (
            <article key={i} className="gen-card">
              <header className="gen-card-head">
                <span className="seal"><span className="seal-label">{tt("Total")}</span><span className="seal-value">{g.total}</span></span>
                <div>
                  <h2>{tt("Opção")} {i + 1}</h2>
                  <p>{g.legion.creatures.length}  {tt("criaturas ·")} {g.slotsFilled}  {tt("de")} {g.slotsTotal} slots</p>
                </div>
              </header>
              <ol className="gen-list">
                {g.legion.creatures.map((c) => (
                  <li key={c.key} className="gen-row">
                    <div className="gen-creature">
                      <span className="gen-cost num">{c.totalCost(g.legion)}</span>
                      <span className="gen-cname">{c.name}</span>
                      <GameIcon type={c.alignment} color size={18} title={ALIGN_LABEL[c.alignment]} />
                    </div>
                    <div className="gen-cards">
                      <div className="gen-cslot"><WithOfficialCard kind="creature" uid={c.uid} name={c.name}><CreatureCard data={c.data} /></WithOfficialCard></div>
                      {c.equippedUpgrades().map((u) => (
                        <figure key={u.key} className="gen-ufig">
                          <WithOfficialCard kind="upgrade" uid={u.uid} name={u.name}><UpgradeCard data={u.data} /></WithOfficialCard>
                          <figcaption>
                            <GameIcon type={c.upgrades[c.equipped.indexOf(u)]} size={14} title={SLOT_LABEL[c.upgrades[c.equipped.indexOf(u)]]} />
                            <span>{u.name}</span>
                            <b className="num">{u.costForCreature(c, g.legion)}</b>
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  </li>
                ))}
              </ol>
              {(() => {
                const a = analyzeLegion(g.legion, limit);
                if (!a) return null;
                return (
                  <details className="gen-analysis" open={i === 0}>
                    <summary>
                      <span className={`gen-score${a.score >= 68 ? ' is-good' : a.score >= 55 ? ' is-mid' : ' is-low'}`}>{a.score}</span>
                      <span><b>{a.verdict}</b> · {a.archetype}</span>
                    </summary>
                    <ul className="gen-metrics">
                      {a.metrics.map((m) => <li key={m.id}><span>{m.label}</span><i style={{ width: `${m.score}%` }} /><b className="num">{m.score}</b></li>)}
                    </ul>
                    <InsightView insight={a.insight} />
                    <section className="ins-block"><h3>{tt("Como jogar com ela")}</h3><ol>{a.strategy.map((x) => <li key={x}>{x}</li>)}</ol></section>
                  </details>
                );
              })()}
              <ul className="gen-notes">
                {g.notes.map((n, k) => <li key={k}>{n}</li>)}
              </ul>
              <footer className="gen-card-foot">
                <button className="btn btn-primary" onClick={() => open(g, i)}>{tt("Abrir no construtor")}</button>
                <button className="btn btn-secondary" onClick={() => copy(g)}>{tt("Copiar link")}</button>
                <button className="btn btn-secondary" onClick={() => { setPrintIdx(i); setDialog(true); }}>{tt("Imprimir")}</button>
                <button className="btn btn-secondary" onClick={() => navigate(`/arena?legiao=${encodeLegion(g.legion)}&nome=${encodeURIComponent(tt("Legião gerada {0} pts (opção {1})", limit, i + 1))}`)}>{tt("Jogar contra a IA")}</button>
              </footer>
            </article>
          ))}
        </section>
      </div>
      {dialog && results && printIdx !== null && results[printIdx] && <PrintDialog onClose={() => setDialog(false)} legion={results[printIdx].legion} name={`Legião gerada ${limit} pts (opção ${printIdx + 1})`} subtitle={tt("D&D Attack Wing · legião do gerador")} />}
      {results && printIdx !== null && results[printIdx] && <PrintSheet legion={results[printIdx].legion} name={`Legião gerada ${limit} pts (opção ${printIdx + 1})`} subtitle={tt("D&D Attack Wing · legião do gerador")} />}
    </Shell>
  );
}
