import { useEffect, useState } from 'react';
import { PrintSheet } from '../ui/Print';
import { AdvDrawer, AdvFeature, AdvMural } from './AdventuresMural';
import { Link, useNavigate, useParams } from '../ui/router';
import { PLAYABLE_ADVENTURES } from '../data/playable';
import { CAMPAIGN_RULES, coverFor, adventureBySlug, campaignBySlug, campaignChapters, type Adventure } from '../data/adventures';
import { AdventureMap } from '../ui/AdventureMap';
import { Legion, loadLegionFromCode } from '../engine/engine';
import { catalog, useStore } from '../store';
import { Shell } from '../ui/Shell';
import { tt } from '../i18n/t';

const MANUAL = '/manual/attack-wing-livro-de-regras.pdf';

export function AdventuresPage() {
  const [open, setOpen] = useState<Adventure | null>(null);
  useEffect(() => {
    document.title = tt("Aventuras · Attack Wing");
  }, []);
  return (
    <Shell>
      <div className="adv mvw">
        <AdvFeature onOpen={setOpen} />
        <AdvMural onOpen={setOpen} />

        <section className="adv-campaign" aria-labelledby="camp-title">
          <div>
            <h2 id="camp-title">{CAMPAIGN_RULES.title}</h2>
            <p>{CAMPAIGN_RULES.intro}</p>
            <h3>{tt("Como jogar uma aventura")}</h3>
            <ol>
              {CAMPAIGN_RULES.howTo.map((t, i) => <li key={i}>{t}</li>)}
            </ol>
            <p className="muted">{CAMPAIGN_RULES.playArea}</p>
          </div>
          <dl className="adv-rules">
            {CAMPAIGN_RULES.rules.map((r) => (
              <div key={r.title}>
                <dt>{r.title}</dt>
                <dd>{r.text}</dd>
              </div>
            ))}
          </dl>
        </section>
        <p className="adv-source">
          
          {tt("Os capítulos da campanha são guias escritos a partir do livro de regras de D&D Attack Wing, páginas 34 a 38; o texto completo, com os parágrafos de história, está no")}{' '}
          <a className="text-link" href={MANUAL} target="_blank" rel="noopener">{tt("livro de regras em PDF")}</a>.
        </p>
      </div>
      <AdvDrawer a={open} onClose={() => setOpen(null)} onOpen={setOpen} />
    </Shell>
  );
}

export function AdventurePage() {
  const { slug = '' } = useParams();
  const a = adventureBySlug(slug);
  const { replace, notify, setSettings } = useStore();
  const navigate = useNavigate();
  const [printing, setPrinting] = useState<{ legion: Legion; name: string; subtitle: string } | null>(null);

  useEffect(() => {
    document.title = a ? tt("{0} · Aventuras · Attack Wing", a.title) : tt("Aventura não encontrada · Attack Wing");
    window.scrollTo(0, 0);
  }, [a]);

  if (!a) {
    return (
      <Shell>
        <div className="page">
          <h1 className="page-title">{tt("Aventura não encontrada")}</h1>
          <p><Link className="text-link" to="/aventuras">{tt("Ver todas as aventuras")}</Link></p>
        </div>
      </Shell>
    );
  }

  const build = (side: Adventure['sides'][number]) => {
    const l = new Legion();
    const d = side.creatureUid ? catalog.creatureByUid.get(side.creatureUid) : undefined;
    if (d) l.addCreature(d);
    replace(l, `${a.title}: ${side.name}`);
    setSettings({ target: side.points });
    notify('ok', d ? tt("Legião de {0} com limite de {1} pontos. Complete com criaturas e melhorias.", side.name, side.points) : tt("Limite de {0} pontos para {1}. {2}", side.points, side.name, side.requires ?? ''));
    navigate('/construtor');
  };

  const camp = campaignBySlug(a.campaign);
  const chapters = camp ? campaignChapters(camp.slug) : [];
  const idx = chapters.findIndex((x) => x.slug === a.slug);
  const next = camp ? chapters[idx + 1] : undefined;
  const prev = camp && idx > 0 ? chapters[idx - 1] : undefined;

  return (
    <Shell>
      {printing && <PrintSheet legion={printing.legion} name={printing.name} subtitle={printing.subtitle} mode="completa" />}
      <article className="adv adv-detail">
        <header className={`adv-hero adv-hero-sm${!a.hero && (a.cover ?? coverFor(a.chapter)) ? ' has-cover' : ''}`}>
          <img src={a.hero ?? (a.cover ?? coverFor(a.chapter)) ?? '/home/keyart.webp'} alt="" aria-hidden style={a.heroPosition ? { objectPosition: a.heroPosition } : undefined} />
          <div className="adv-hero-copy">
            <nav className="adv-crumbs" aria-label={tt("Trilha")}>
              <Link to="/aventuras">{tt("Aventuras")}</Link> / {camp ? tt("{0}, capítulo {1}", camp.title, a.chapter) : tt("Aventura do portal")}
            </nav>
            <h1>{a.title}</h1>
            <p className="adv-orig-light">{a.original !== a.title && <>{a.original} · </>}{a.source}</p>
          </div>
        </header>

        <div className="adv-body">
          <div className="adv-main">
            <section className="adv-block">
              <h2>{tt("A história")}</h2>
              {a.synopsis.map((p, i) => <p key={i}>{p}</p>)}
            </section>

            <section className="adv-block">
              <h2>{tt("Preparação")}</h2>
              <ol className="adv-steps">
                {a.setup.map((s, i) => <li key={i}>{s}</li>)}
              </ol>
            </section>

            <section className="adv-block">
              <h2>{tt("Regras especiais")}</h2>
              <p className="muted">{tt("Valem acima de qualquer outra regra ou habilidade.")}</p>
              <dl className="adv-special">
                {a.specialRules.map((r) => (
                  <div key={r.title}>
                    <dt>{r.title}</dt>
                    <dd>{r.text}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="adv-block">
              <h2>{tt("Objetivos")}</h2>
              <div className="adv-objectives">
                {a.objectives.map((o) => {
                  const side = a.sides.find((s) => s.name === o.side);
                  return (
                    <div key={o.side} className="adv-obj" style={side ? { borderColor: side.color } : undefined}>
                      <h3>{o.side}</h3>
                      <ul>{o.text.map((t, i) => <li key={i}>{t}</li>)}</ul>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="adv-block">
              <h2>{tt("Depois da batalha")}</h2>
              <ol className="adv-outcomes">
                {a.outcomes.map((o) => (
                  <li key={o.id}>
                    <span className="adv-out-n">{o.id}</span>
                    <div>
                      <h3>{o.title}</h3>
                      <p>{o.summary}</p>
                      <ul className="adv-rewards">{o.rewards.map((r) => <li key={r}>{r}</li>)}</ul>
                    </div>
                  </li>
                ))}
              </ol>
              {a.epilogue && <p className="adv-epilogue">{a.epilogue}</p>}
            </section>
          </div>

          <aside className="adv-side">
            <AdventureMap map={a.map} sides={a.sides} />
            <section className="adv-facts">
              <h2>{tt("Em resumo")}</h2>
              <dl>
                <div><dt>{tt("Jogadores")}</dt><dd>{a.players}</dd></div>
                <div><dt>{tt("Área")}</dt><dd>{a.playArea}</dd></div>
                <div><dt>{tt("Componentes")}</dt><dd>{a.components.join('; ')}{a.tokenSheet && <> <a className="text-link" href={a.tokenSheet} download>{tt("Baixar a folha de terrenos (PDF)")}</a></>}</dd></div>
              </dl>
            </section>
            {PLAYABLE_ADVENTURES.includes(a.slug) && (
              <section className="adv-build adv-play">
                <h2>{tt("Jogar contra a IA")}</h2>
                <p className="muted">{tt("O simulador monta as duas legiões com os pontos da aventura, arma a mesa como no mapa e aplica as regras especiais e os objetivos. Você escolhe o lado; a IA fica com o outro.")}</p>
                <Link className="btn btn-primary" to={`/arena?aventura=${a.slug}`}>{tt("Jogar esta aventura")}</Link>
              </section>
            )}
            <section className="adv-build">
              <h2>{tt("Montar a legião")}</h2>
              <p className="muted">{tt("Abre o construtor com o dragão do lado escolhido e o limite de pontos da aventura. Quando há uma legião sugerida, você pode abrir a sugestão e trocar criaturas e melhorias, desde que respeite os requisitos e o limite de pontos.")}</p>
              {a.sides.map((s) => (
                <div key={s.id} className="adv-side-opt">
                  <button className="adv-side-btn" onClick={() => build(s)}>
                    <span className="sw" style={{ background: s.color }} />
                    <span>{s.name}</span>
                    <span className="num">{s.points} pts</span>
                  </button>
                  {s.requires && <p className="adv-requires">{s.requires}</p>}
                  {s.suggested && (
                    <div className="adv-suggest">
                      <p className="adv-suggest-title">{tt("Legião sugerida ·")} <span className="num">{s.suggested.total} pts</span></p>
                      <ul>{s.suggested.list.map((x) => <li key={x}>{x}</li>)}</ul>
                      {s.suggested.note && <p className="muted">{s.suggested.note}</p>}
                      <button className="btn btn-ghost btn-sm" onClick={() => {
                        const { legion } = loadLegionFromCode(s.suggested!.code, catalog);
                        replace(legion, `${a.title}: ${s.name}`);
                        setSettings({ target: s.points });
                        notify('ok', tt("Legião sugerida de {0} aberta. Troque o que quiser, sem passar de {1} pontos e mantendo os requisitos.", s.name, s.points));
                        navigate('/construtor');
                      }}>{tt("Abrir a sugestão no construtor")}</button>
                      <button className="btn btn-ghost btn-sm adv-print-btn" onClick={() => {
                        setPrinting({ legion: loadLegionFromCode(s.suggested!.code, catalog).legion, name: tt("{0} · {1} pontos", s.name, s.suggested!.total), subtitle: tt("{0} · legião sugerida", a.title) });
                        setTimeout(() => window.print(), 80);
                      }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2M6 14h12v7H6Z" /></svg>
                        
                        {tt("Imprimir a lista")}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </section>
            {next && (
              <Link className="adv-next" to={`/aventuras/${next.slug}`}>
                
                {tt("Capítulo")} {next.chapter}: {next.title} →
              </Link>
            )}
            {prev && (
              <Link className="adv-prev" to={`/aventuras/${prev.slug}`}>
                
                {tt("← Capítulo")} {prev.chapter}: {prev.title}
              </Link>
            )}
            {camp && !next && camp.planned?.[0] && (
              <p className="adv-pending">
                
                {tt("Próximo na campanha: capítulo")} {camp.planned[0].code}, {camp.planned[0].title}  {tt("(expansão")} {camp.planned[0].expansion}{tt("). O guia entra aqui quando o texto da aventura estiver disponível.")}
              </p>
            )}
          </aside>
        </div>
      </article>
    </Shell>
  );
}
