import { useEffect, useState } from 'react';
import { PageHead } from '../ui/PageHead';
import { Shell } from '../ui/Shell';
import { DAMAGE_CARDS, damageById, deckSize, shuffledDeck } from '../data/damage';
import { DamageCardView } from '../ui/DamageCard';
import { tt } from '../i18n/t';

interface Active { key: number; id: string; tokens: number; who: string }
interface State { deck: string[]; drawn: string[]; active: Active[]; seq: number }

const KEY = 'aw:damage';
const fresh = (): State => ({ deck: shuffledDeck(), drawn: [], active: [], seq: 1 });
const load = (): State => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && Array.isArray(s.deck)) return s;
  } catch { /* sem armazenamento */ }
  return fresh();
};

export function DamagePage() {
  const [s, setS] = useState<State>(load);
  const [who, setWho] = useState('');
  const [anim, setAnim] = useState(0);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* */ } }, [s]);

  const last = s.drawn.length ? damageById(s.drawn[s.drawn.length - 1]) : null;

  const draw = () => {
    setS((p) => {
      let deck = p.deck;
      let drawn = p.drawn;
      if (!deck.length) { deck = shuffledDeck(); drawn = []; }
      const [id, ...rest] = deck;
      const c = damageById(id);
      const active = c.kind === 'imediata' ? p.active : [...p.active, { key: p.seq, id, tokens: c.tokens ?? 0, who: who.trim() }];
      return { deck: rest, drawn: [...drawn, id], active, seq: p.seq + 1 };
    });
    setAnim((a) => a + 1);
  };
  const reset = () => { setS(fresh()); setAnim(0); };
  const tick = (key: number) => setS((p) => ({ ...p, active: p.active.flatMap((a) => (a.key !== key ? [a] : a.tokens > 1 ? [{ ...a, tokens: a.tokens - 1 }] : [])) }));
  const flip = (key: number) => setS((p) => ({ ...p, active: p.active.filter((a) => a.key !== key) }));
  const tickAll = () => setS((p) => ({ ...p, active: p.active.flatMap((a) => (!a.tokens ? [a] : a.tokens > 1 ? [{ ...a, tokens: a.tokens - 1 }] : [])) }));

  return (
    <Shell>
      <div className="dmg-page">
        <PageHead group="Jogar" title={tt("Cartas de dano")} stats={[[s.deck.length, tt("no baralho (de {0})", deckSize())], [s.active.length, tt("em jogo")]]}>
          
          {tt("Compre uma carta quando um ataque causar dano crítico. Cada compra sai sem reposição, como na mesa, e o baralho é embaralhado de novo quando acaba.")}
        </PageHead>

        <section className="dmg-stage">
          <div className="dmg-controls">
            <label className="field"><span>{tt("Criatura atingida (opcional)")}</span><input value={who} onChange={(e) => setWho(e.target.value)} placeholder={tt("Ex.: Galadaeros")} /></label>
            <div className="dmg-buttons">
              <button className="btn btn-primary dmg-draw" onClick={draw}>{tt("Comprar carta de dano")}</button>
              <button className="btn btn-secondary" onClick={reset}>{tt("Embaralhar tudo")}</button>
            </div>
            {!s.deck.length && <p className="muted">{tt("O baralho acabou. A próxima compra embaralha as 33 cartas de novo.")}</p>}
          </div>
          <div className="dmg-slot">
            {last ? <div key={anim} className="dmg-reveal"><DamageCardView card={last} big /></div> : <div className="dmg-back" aria-label={tt("Baralho de dano")}>⚔</div>}
          </div>
        </section>

        <section className="dmg-active">
          <div className="dmg-sec-head">
            <h2>{tt("Em jogo (")}{s.active.length})</h2>
            {s.active.some((a) => a.tokens) && <button className="btn btn-secondary" onClick={tickAll}>{tt("Fim da rodada: tirar 1 ⧗ de cada")}</button>}
          </div>
          {s.active.length ? (
            <ul>
              {s.active.map((a) => {
                const c = damageById(a.id);
                return (
                  <li key={a.key} data-kind={c.kind}>
                    <div><strong>{c.pt}</strong> <span className="muted">{c.name}{a.who ? ` · ${a.who}` : ''}</span>
                      <p>{c.effect}</p>
                    </div>
                    {a.tokens ? (
                      <button className="btn btn-secondary" onClick={() => tick(a.key)} title={tt("Tirar um marcador")}>{'⧗'.repeat(a.tokens)} −1</button>
                    ) : (
                      <button className="btn btn-secondary" onClick={() => flip(a.key)}>{tt("Virar para baixo")}</button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : <p className="muted">{tt("Nenhuma carta de efeito contínuo ou de ampulheta está ativa. As de efeito imediato resolvem e saem na hora.")}</p>}
        </section>

        {s.drawn.length > 0 && (
          <section className="dmg-history">
            <h2>{tt("Compradas (")}{s.drawn.length})</h2>
            <p>{s.drawn.map((id, i) => <span key={i} className="dmg-chip">{damageById(id).pt}</span>)}</p>
          </section>
        )}

        <section className="dmg-all">
          <h2>{tt("O baralho completo")}</h2>
          <div className="dmg-grid">
            {DAMAGE_CARDS.map((c) => (
              <div key={c.id} className="dmg-cell"><DamageCardView card={c} /><span className="muted">{c.copies}  {tt("cópia(s)")}</span></div>
            ))}
          </div>
        </section>
      </div>
    </Shell>
  );
}
