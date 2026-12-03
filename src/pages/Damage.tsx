import { useEffect, useState } from 'react';
import { Shell } from '../ui/Shell';
import { DAMAGE_CARDS, KIND_LABEL, damageById, deckSize, shuffledDeck, type DamageCard } from '../data/damage';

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

export function DamageCardView({ card, big }: { card: DamageCard; big?: boolean }) {
  return (
    <article className={`dmg-card${big ? ' is-big' : ''}`} data-kind={card.kind}>
      <h3>{card.name}</h3>
      <p className="dmg-pt">{card.pt}</p>
      <div className="dmg-rule"><span>✦</span></div>
      <div className="dmg-text">
        {card.tokens ? <p>Coloque {card.tokens} ⧗ nesta carta. Quando o último marcador sair, vire a carta para baixo.</p> : null}
        {card.now ? <p>{card.now}</p> : null}
        {card.effect ? <p><b>Efeito contínuo:</b> {card.effect}</p> : null}
        {card.action ? <p><b>Ação:</b> {card.action}</p> : null}
      </div>
      <footer>{KIND_LABEL[card.kind]}</footer>
    </article>
  );
}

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
        <header className="dmg-head">
          <div>
            <h1>Cartas de dano</h1>
            <p>Compre uma carta quando um ataque causar dano crítico. O baralho tem as 33 cartas da caixa e cada compra sai sem reposição, como na mesa. Quando acabar, ele é embaralhado de novo.</p>
          </div>
          <div className="dmg-count"><span className="num">{s.deck.length}</span> de {deckSize()} no baralho</div>
        </header>

        <section className="dmg-stage">
          <div className="dmg-controls">
            <label className="field"><span>Criatura atingida (opcional)</span><input value={who} onChange={(e) => setWho(e.target.value)} placeholder="Ex.: Galadaeros" /></label>
            <div className="dmg-buttons">
              <button className="btn btn-primary dmg-draw" onClick={draw}>Comprar carta de dano</button>
              <button className="btn btn-secondary" onClick={reset}>Embaralhar tudo</button>
            </div>
            {!s.deck.length && <p className="muted">O baralho acabou. A próxima compra embaralha as 33 cartas de novo.</p>}
          </div>
          <div className="dmg-slot">
            {last ? <div key={anim} className="dmg-reveal"><DamageCardView card={last} big /></div> : <div className="dmg-back" aria-label="Baralho de dano">⚔</div>}
          </div>
        </section>

        <section className="dmg-active">
          <div className="dmg-sec-head">
            <h2>Em jogo ({s.active.length})</h2>
            {s.active.some((a) => a.tokens) && <button className="btn btn-secondary" onClick={tickAll}>Fim da rodada: tirar 1 ⧗ de cada</button>}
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
                      <button className="btn btn-secondary" onClick={() => tick(a.key)} title="Tirar um marcador">{'⧗'.repeat(a.tokens)} −1</button>
                    ) : (
                      <button className="btn btn-secondary" onClick={() => flip(a.key)}>Virar para baixo</button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : <p className="muted">Nenhuma carta de efeito contínuo ou de ampulheta está ativa. As de efeito imediato resolvem e saem na hora.</p>}
        </section>

        {s.drawn.length > 0 && (
          <section className="dmg-history">
            <h2>Compradas ({s.drawn.length})</h2>
            <p>{s.drawn.map((id, i) => <span key={i} className="dmg-chip">{damageById(id).pt}</span>)}</p>
          </section>
        )}

        <section className="dmg-all">
          <h2>O baralho completo</h2>
          <div className="dmg-grid">
            {DAMAGE_CARDS.map((c) => (
              <div key={c.id} className="dmg-cell"><DamageCardView card={c} /><span className="muted">{c.copies} cópia(s)</span></div>
            ))}
          </div>
        </section>
      </div>
    </Shell>
  );
}
