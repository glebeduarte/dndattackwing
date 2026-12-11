import { useEffect } from 'react';
import { Link, useNavigate, useParams } from '../ui/router';
import { OP_ADVENTURES, OP_SERIES, OP_SIDES, OP_TOURNAMENT, opBySlug, type OpAdventure } from '../data/organizedPlay';
import { AdventureMap } from '../ui/AdventureMap';
import { Shell } from '../ui/Shell';
import { tt } from '../i18n/t';

/* Seção do mural com as aventuras do Organized Play, agrupadas por evento. */
export function OpSection({ term = '' }: { term?: string }) {
  const navigate = useNavigate();
  const t = term.trim().toLowerCase();
  const match = (a: OpAdventure) => !t || [a.code, a.title, a.original, a.theme ?? '', ...(a.story ?? [])].join(' ').toLowerCase().includes(t);
  const groups = OP_SERIES.map((s) => ({ s, list: OP_ADVENTURES.filter((a) => a.series === s.slug && match(a)) })).filter((g) => g.list.length);
  if (!groups.length) return null;
  const done = OP_ADVENTURES.filter((a) => a.available).length;
  return (
    <section className="mv-camp" aria-labelledby="c-op">
      <div className="mv-camp-head">
        <div>
          <h2 id="c-op">{tt("Organized Play")}</h2>
          <p>{tt("Os cenários dos kits mensais que a WizKids mandava para as lojas entre 2014 e 2016. Cada um é jogado em 3 rodadas de 60 minutos, com Pontos de Campanha e de Cenário, e traz o mapa e o PDF original para baixar.")}</p>
        </div>
        <span className="mv-prog">{done} / {OP_ADVENTURES.length}  {tt("cenários com guia")}</span>
      </div>
      {groups.map(({ s, list }) => (
        <div key={s.slug} className="mv-stage">
          <h3>{s.title} <span>{s.original !== s.title && <>{s.original} · </>}{s.years}</span></h3>
          <p>{s.summary}</p>
          <div className="mv-wall">
            {list.map((a) => (
              <button key={a.slug} className={`mv-poster${a.cover ? '' : ' no-img'}`} style={a.available ? undefined : { opacity: 0.55 }} onClick={() => navigate(`/aventuras/op/${a.slug}`)}>
                {a.cover && <img src={a.cover} alt="" loading="lazy" style={a.coverPos ? { objectPosition: a.coverPos } : undefined} />}
                <span className="mv-n">{a.code}</span>
                {a.available && a.points && <span className="mv-pts">{a.points.split(',')[0]}</span>}
                <span className="mv-c">
                  <b>{a.title}</b>
                  {a.original !== a.title && <small>{a.original}</small>}
                  <span className="mv-h">{a.available ? a.theme ?? a.month : tt("Cenário ainda não encontrado")}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="adv-campaign op-tour">
        <div>
          <h2>{OP_TOURNAMENT.title}</h2>
          <p>{OP_TOURNAMENT.intro}</p>
          <h3>{OP_TOURNAMENT.tyranny.title}</h3>
          <ul>{OP_TOURNAMENT.tyranny.text.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </div>
        <dl className="adv-rules">
          {OP_TOURNAMENT.rules.map((r) => <div key={r.title}><dt>{r.title}</dt><dd>{r.text}</dd></div>)}
        </dl>
      </div>
    </section>
  );
}

const List = ({ items }: { items?: string[] }) => (items?.length ? <ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : null);

export function OpPage() {
  const { slug = '' } = useParams();
  const a = opBySlug(slug);
  useEffect(() => {
    document.title = a ? tt("{0} · Organized Play · Attack Wing", a.title) : tt("Aventura não encontrada · Attack Wing");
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
  const s = OP_SERIES.find((x) => x.slug === a.series);
  const sib = OP_ADVENTURES.filter((x) => x.available);
  const i = sib.indexOf(a);
  return (
    <Shell>
      <article className="adv adv-detail op-page">
        <header className="adv-hero adv-hero-sm">
          <img src={a.cover ?? '/home/keyart.webp'} alt="" aria-hidden />
          <div className="adv-hero-copy">
            <nav className="adv-crumbs" aria-label={tt("Trilha")}>
              <Link to="/aventuras">{tt("Aventuras")}</Link> / {tt("Organized Play")} / {s?.title}
            </nav>
            <h1>{a.code} · {a.title}</h1>
            <p className="adv-orig-light">{a.original}{a.month && <> · {a.month}</>} · WizKids</p>
          </div>
        </header>
        <div className="adv-body">
          <div className="adv-main">
            {!a.available ? (
              <section className="adv-block">
                <h2>{tt("Cenário ainda não encontrado")}</h2>
                <p>{a.missing}</p>
                {s && <p><a className="text-link" href={s.page} target="_blank" rel="noopener">{tt("Página do evento no site da WizKids")}</a></p>}
              </section>
            ) : (
              <>
                {a.missing && <p className="muted"><b>{tt("Cenário incompleto:")}</b> {a.missing}</p>}
                <section className="adv-block"><h2>{tt("A história")}</h2>{a.story?.map((p, k) => <p key={k}>{p}</p>)}</section>
                <section className="adv-block">
                  <h2>{tt("Preparação")}</h2>
                  <p><b>{tt("Jogadores:")}</b> 2 · <b>{tt("Pontos:")}</b> {a.points}</p>
                  <p><b>{tt("Componentes especiais:")}</b></p><List items={a.components} />
                  {a.legion && <><p><b>{tt("Restrições da legião:")}</b></p><List items={a.legion} /></>}
                  <ol>{a.setup?.map((x, k) => <li key={k}>{x}</li>)}</ol>
                </section>
                <section className="adv-block">
                  <h2>{tt("Mapa")}</h2>
                  {a.map && <AdventureMap map={a.map} sides={OP_SIDES} className="op-map" />}
                  <p className="muted op-map-note">{tt("Desenhado a partir do diagrama do PDF original da WizKids. Mesa de 90 x 90 cm, com o norte no topo.")}</p>
                </section>
                {a.rules && <section className="adv-block">
                  <h2>{tt("Regras especiais")}</h2>
                  {a.rules?.map((r) => <div key={r.title}><h3>{r.title}</h3>{r.text.map((x, k) => <p key={k}>{x}</p>)}</div>)}
                </section>}
                {a.tables?.map((tb) => (
                  <section key={tb.title} className="adv-block">
                    <h2>{tb.title}</h2>
                    {tb.note && <p className="muted">{tb.note}</p>}
                    <table className="op-table"><tbody>{tb.rows.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody></table>
                  </section>
                ))}
                {a.end && <>
                <section className="adv-block">
                  <h2>{tt("Fim da aventura")}</h2>
                  <p>{tt("A aventura acaba quando acontece uma destas condições:")}</p>
                  <List items={a.end} />
                </section>
                <section className="adv-block">
                  <h2>{tt("Pontuação e vitória")}</h2>
                  <List items={a.victory} />
                  <p><b>{tt("Pontos de Cenário:")}</b> {a.scenario}</p>
                  <p className="muted">{tt("O que sobrou da legião inclui as melhorias guardadas debaixo de criaturas sobreviventes; melhorias com desconto contam pelo valor com desconto. Empate em Pontos de Cenário: cada um rola 5 dados e vence quem tirar mais acertos.")}</p>
                  <List items={a.campaign} />
                </section>
                </>}
              </>
            )}
            <section className="adv-block">
              <h2>{tt("Instruções do Organized Play")}</h2>
              <p className="muted">{tt("Estas instruções vêm em todos os PDFs de OP, logo depois do cenário. O PDF também traz a ficha de montagem de legião para imprimir.")}</p>
              {OP_TOURNAMENT.rules.map((r) => <div key={r.title}><h3>{r.title}</h3><p>{r.text}</p></div>)}
            </section>
            <section className="adv-block">
              <h2>{tt("Arquivo original")}</h2>
              {a.pdf ? (
                <p><a className="btn btn-secondary" href={a.pdf} download={`DDAW-${a.code}-${a.original.replace(/[^A-Za-z0-9]+/g, '-')}.pdf`}>{tt("Baixar o PDF original")}</a>{a.code === 'OP3' && <span className="muted"> {tt("Só a página 1 do cenário.")}</span>}</p>
              ) : <p className="muted">{tt("A WizKids não mantém mais um link público para este PDF.")}{s && <> <a className="text-link" href={s.page} target="_blank" rel="noopener">{tt("Página do evento")}</a>.</>}</p>}
            </section>
            <nav className="adv-block" style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span>{i > 0 && <Link className="text-link" to={`/aventuras/op/${sib[i - 1].slug}`}>← {sib[i - 1].code} · {sib[i - 1].title}</Link>}</span>
              <span>{i >= 0 && i < sib.length - 1 && <Link className="text-link" to={`/aventuras/op/${sib[i + 1].slug}`}>{sib[i + 1].code} · {sib[i + 1].title} →</Link>}</span>
            </nav>
          </div>
          <aside>
            <section className="adv-facts">
              <h2>{tt("Em resumo")}</h2>
              <dl>
                <dt>{tt("Evento")}</dt><dd>{s?.title} ({s?.original})</dd>
                {a.month && <><dt>{tt("Kit")}</dt><dd>{a.month}</dd></>}
                {a.points && <><dt>{tt("Pontos")}</dt><dd>{a.points}</dd></>}
                <dt>{tt("Formato")}</dt><dd>{tt("3 rodadas de 60 minutos")}</dd>
              </dl>
              {s && <p><a className="text-link" href={s.page} target="_blank" rel="noopener">{tt("Página oficial do evento")}</a></p>}
            </section>
          </aside>
        </div>
      </article>
    </Shell>
  );
}
