import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AtkFace, DefFace } from '../engine/opponent';
import type { AttackHit, AttackReport } from '../engine/match';
import { officialCardSrc } from './OfficialCard';
import { avatarFor } from '../data/avatars';
import { damageById } from '../data/damage';
import { DamageCardView } from './DamageCard';
import { sfxBlock, sfxCard, sfxCrit, sfxDefeat, sfxElement, sfxHit, sfxRoll, sfxTick, sfxTurn } from './sfx';
import { tt } from '../i18n/t';

/* Tela de combate: atacante contra defensor, com a arte das criaturas, o elemento do golpe,
   dados grandes e o dano saltando sobre quem foi atingido.
   Você só rola o que é seu: o seu ataque ou a sua defesa. A vez da IA corre sozinha, com aviso na tela. */

const FACE_ICON: Record<string, string | null> = { hit: 'hit', crit: 'critical', eye: 'concentrate', blank: null, dodge: 'dodge' };
const ATK_POOL: AtkFace[] = ['hit', 'hit', 'hit', 'crit', 'eye', 'eye', 'blank', 'blank'];
const DEF_POOL: DefFace[] = ['dodge', 'dodge', 'dodge', 'eye', 'eye', 'blank', 'blank', 'blank'];

const ELEMENT: Record<string, { icon: string; pt: string }> = {
  fire: { icon: 'fire', pt: tt("Fogo") }, cold: { icon: 'cold', pt: tt("Frio") }, lightning: { icon: 'lightning', pt: tt("Relâmpago") },
  thunder: { icon: 'thunder', pt: tt("Trovão") }, acid: { icon: 'acid', pt: tt("Ácido") }, poison: { icon: 'poison', pt: tt("Veneno") },
  disease: { icon: 'poison', pt: tt("Doença") }, negative: { icon: 'negative', pt: tt("Energia negativa") }, positive: { icon: 'positive', pt: tt("Energia positiva") },
};
export const elementInfo = (el?: string | null) => (el ? ELEMENT[el.toLowerCase()] : undefined);
const AREA_PT: Record<string, string> = { Line: tt('linha'), Cone: tt('cone'), Burst: tt('estouro') };

/** Recorte da ilustração da carta (canto superior direito), com o avatar e o nome como reserva. */
export function CreatureArt({ uid, name, side, className = '' }: { uid?: number; name: string; side: 'me' | 'ai'; className?: string }) {
  const card = uid != null ? officialCardSrc('creature', uid) : null;
  const av = uid != null ? avatarFor(uid) : undefined;
  return (
    <div className={`cb-art side-${side} ${className}`} role="img" aria-label={name}>
      {card ? <div className="cb-art-img" style={{ backgroundImage: tt("url({0})", card) }} />
        : av ? <img className="cb-art-av" src={av} alt="" />
        : <span className="cb-art-name">{name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>}
    </div>
  );
}

function count(faces: (AtkFace | DefFace)[]) {
  const n = (f: string) => faces.filter((x) => x === f).length;
  return { hit: n('hit'), crit: n('crit'), eye: n('eye'), dodge: n('dodge') };
}

function BigDice({ faces, kind, rolling, from, onDone }: { faces: (AtkFace | DefFace)[]; kind: 'atk' | 'def'; rolling?: boolean; from?: (AtkFace | DefFace)[]; onDone?(): void }) {
  const pool = kind === 'atk' ? ATK_POOL : DEF_POOL;
  const moving = faces.map((f, i) => !from || from[i] !== f || from[i] === 'blank' || from[i] === 'eye');
  const [shown, setShown] = useState<(AtkFace | DefFace)[]>(faces);
  const [spin, setSpin] = useState(!!rolling);
  const [landed, setLanded] = useState(0);
  useEffect(() => {
    if (!rolling) return;
    const n = moving.filter(Boolean).length;
    sfxRoll(n, 0.9);
    const t0 = performance.now(), dur = 950;
    const id = setInterval(() => {
      const el = performance.now() - t0;
      // os dados param um de cada vez, da esquerda para a direita
      const stopAt = (i: number) => dur * 0.55 + (i / Math.max(1, faces.length)) * dur * 0.45;
      const land = faces.filter((_, i) => el > stopAt(i)).length;
      setLanded(land);
      if (el > dur) {
        clearInterval(id); setShown(faces); setSpin(false);
        const good = faces.some((f) => f === 'hit' || f === 'crit' || f === 'dodge');
        sfxTick(good);
        setTimeout(() => onDone?.(), 450);
        return;
      }
      setShown(faces.map((f, i) => (moving[i] && el < stopAt(i) ? pool[Math.floor(Math.random() * pool.length)] : f)));
    }, 60);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!faces.length) return <p className="cb-nodice">{tt("nenhum dado")}</p>;
  return (
    <div className="cb-dice">
      {shown.map((f, i) => {
        const r = spin && moving[i] && i >= landed;
        return (
          <span key={i} className={`cb-die cb-die-${kind} is-${f}${r ? ' is-rolling' : ''}${!r && rolling ? ' is-landed' : ''}`} style={{ animationDelay: `${i * 35}ms` }}>
            {FACE_ICON[f] ? <img src={`/icons/${FACE_ICON[f]}.png`} alt={r ? '' : f} width={34} height={34} /> : null}
          </span>
        );
      })}
    </div>
  );
}

function Banner({ tone, children }: { tone: 'me' | 'ai' | 'good' | 'crit' | 'neutral'; children: ReactNode }) {
  return <div className={`cb-banner tone-${tone}`}><span>{children}</span></div>;
}

function HpBar({ hit, run }: { hit: AttackHit; run: boolean }) {
  if (hit.hpMax == null || hit.hpBefore == null || hit.hpAfter == null) return null;
  const val = run ? hit.hpAfter : hit.hpBefore;
  return (
    <div className="cb-hp" aria-label={tt("Vida {0} de {1}", val, hit.hpMax)}>
      <div className="cb-hp-bar"><span className="cb-hp-lost" style={{ width: `${(hit.hpBefore / hit.hpMax) * 100}%` }} /><span className="cb-hp-now" style={{ width: `${(val / hit.hpMax) * 100}%` }} /></div>
      <span className="num">{val}/{hit.hpMax}</span>
    </div>
  );
}

type Beat = 'atk-ready' | 'atk-roll' | 'reroll' | 'def-ready' | 'def-roll' | 'impact' | 'done';

export function CombatScene({ r, onDone, anim = true }: { r: AttackReport; onDone(): void; anim?: boolean }) {
  const [idx, setIdx] = useState(0);
  const h = r.hits[idx];
  const finished = !h;
  const mineAtk = r.side === 'me';
  const firstBeat = (x?: AttackHit): Beat => (!x || !anim || x.effect || (x.atk.length === 0 && x.first.length === 0) ? 'impact' : 'atk-ready');
  const [beat, setBeat] = useState<Beat>(() => firstBeat(h));
  const shakeRef = useRef<HTMLDivElement>(null);
  const el = elementInfo(r.element);

  useEffect(() => { if (finished) { if (r.drawn.length) sfxCard(); onDone(); } }, [finished, onDone, r.drawn.length]);

  // chamada de vez e rolagem automática da IA
  useEffect(() => {
    if (!h) return;
    if (beat === 'atk-ready') {
      sfxTurn(mineAtk);
      if (!mineAtk) { const t = setTimeout(() => setBeat('atk-roll'), 1100); return () => clearTimeout(t); }
    }
    if (beat === 'def-ready') {
      sfxTurn(!mineAtk);
      if (mineAtk) { const t = setTimeout(() => setBeat('def-roll'), 900); return () => clearTimeout(t); }
    }
    if (beat === 'impact') {
      const dmg = h.normal + h.crit;
      if (anim) sfxElement(r.element, r.kind);
      const t = setTimeout(() => {
        if (h.effect) { /* efeito sem dano */ }
        else if (h.defeated) { sfxCrit(); setTimeout(sfxDefeat, 250); }
        else if (h.crit > 0) sfxCrit();
        else if (dmg > 0) sfxHit(dmg);
        else if (h.atk.length) sfxBlock();
        if (dmg > 0 && shakeRef.current && anim) {
          shakeRef.current.classList.remove('is-shake'); void shakeRef.current.offsetWidth; shakeRef.current.classList.add('is-shake');
        }
        setBeat('done');
      }, anim ? 380 : 0);
      return () => clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat, idx]);

  const next = () => {
    const n = idx + 1;
    setIdx(n);
    setBeat(firstBeat(r.hits[n]));
  };

  if (!r.hits.length) {
    return (
      <div className="cb">
        <Banner tone={r.side}>{mineAtk ? tt("Sua vez de atacar") : tt("Vez da IA atacar")}</Banner>
        <div className="cb-solo">
          <CreatureArt uid={r.attackerUid} name={r.attacker} side={r.side} />
          <div><h3>{r.attacker}</h3><p>{r.text ?? tt("Sem ataque.")}</p></div>
        </div>
      </div>
    );
  }

  const target = h ?? r.hits[r.hits.length - 1];
  const rerolled = target.first.length > 0;
  const atkShown = beat === 'atk-ready' ? [] : beat === 'atk-roll' && rerolled ? target.first : target.atk;
  const showDef = ['def-roll', 'impact', 'done'].includes(beat);
  const c = count(target.atk);
  const dmg = target.normal + target.crit;
  const afterAtk: Beat = target.atk.some((f) => f === 'hit' || f === 'crit') ? 'def-ready' : 'impact';
  const struck = beat === 'done' && dmg > 0;
  const defSide: 'me' | 'ai' = target.targetSide ?? (mineAtk ? 'ai' : 'me');

  let banner: ReactNode;
  let tone: 'me' | 'ai' | 'good' | 'crit' | 'neutral' = r.side;
  if (beat === 'atk-ready' || beat === 'atk-roll' || beat === 'reroll') banner = mineAtk ? tt("Sua vez de atacar") : tt("Vez da IA atacar");
  else if (beat === 'def-ready' || beat === 'def-roll') { banner = mineAtk ? tt("A IA defende") : tt("Sua vez de defender"); tone = mineAtk ? 'ai' : 'me'; }
  else if (target.effect) { banner = tt("Efeito aplicado"); tone = 'neutral'; }
  else if (target.defeated) { banner = tt("{0} foi derrotada!", target.target); tone = 'crit'; }
  else if (target.crit > 0) { banner = tt("Dano crítico!"); tone = 'crit'; }
  else if (dmg > 0) { banner = tt("{0} de dano!", dmg); tone = r.side; }
  else if (!target.atk.some((f) => f === 'hit' || f === 'crit')) { banner = tt("O ataque errou"); tone = 'neutral'; }
  else { banner = tt("Defesa total!"); tone = 'good'; }

  return (
    <div className="cb">
      <Banner tone={tone}>{banner}</Banner>
      <div className={`cb-arena${beat === 'impact' ? ' is-clash' : ''}`}>
        <div className={`cb-fighter is-atk side-${r.side}${beat === 'impact' ? ' is-lunge' : ''}`}>
          <CreatureArt uid={r.attackerUid} name={r.attacker} side={r.side} />
          <p className="cb-who">{mineAtk ? tt("Você") : tt('IA')}  {tt("· ataca")}</p>
          <h3>{r.attacker}</h3>
        </div>
        <div className="cb-mid">
          {el ? <img className="cb-el" src={`/icons/${el.icon}.png`} alt="" width={56} height={56} /> : <span className={`cb-kind kind-${r.kind ?? 'Melee'}`} aria-hidden>{r.kind === 'Ranged' ? '➶' : '⚔'}</span>}
          <strong className="cb-weapon">{r.weapon}</strong>
          <span className="cb-tags">
            {r.kind && <span>{r.kind === 'Ranged' ? tt("à distância") : tt("corpo a corpo")}</span>}
            {el && <span className="is-el">{el.pt}</span>}
            {r.area && <span>{tt("área:")} {AREA_PT[r.area] ?? r.area}</span>}
          </span>
          {r.hits.length > 1 && <span className="cb-tags"><span>{tt("alvo")} {Math.min(idx + 1, r.hits.length)}  {tt("de")} {r.hits.length}</span></span>}
        </div>
        <div ref={shakeRef} className={`cb-fighter is-def side-${defSide}${struck ? ' is-struck' : ''}${target.defeated && beat === 'done' ? ' is-down' : ''}`}>
          <div className="cb-art-wrap">
            <CreatureArt uid={target.targetUid} name={target.target} side={defSide} />
            {beat === 'impact' && el && <img className="cb-burst" src={`/icons/${el.icon}.png`} alt="" />}
            {beat === 'done' && !target.effect && (
              dmg > 0
                ? <span className={`cb-pop${target.crit ? ' is-crit' : ''}`}>-{dmg}{target.crit ? <small>{tt("crítico")}</small> : null}</span>
                : target.atk.length ? <span className="cb-pop is-safe">0</span> : null
            )}
          </div>
          <p className="cb-who">{defSide === 'me' ? tt("Você") : tt('IA')}  {tt("· defende")}</p>
          <h3>{target.target}</h3>
          <HpBar hit={target} run={beat === 'done'} />
        </div>
      </div>

      {target.effect ? <p className="cb-effect">{target.effect}</p> : target.atk.length === 0 && target.first.length === 0 ? null : (
        <div className="cb-rolls">
          <div className="cb-roll is-atk">
            <p className="cb-label">{tt("Ataque ·")} {target.atk.length}  {tt("dado(s)")}{beat !== 'atk-ready' && beat !== 'atk-roll' && <b> {c.hit}  {tt("acerto(s)")}{c.crit ? tt(" · {0} crítico(s)", c.crit) : ''}</b>}</p>
            {beat === 'atk-ready' ? (
              mineAtk
                ? <button className="btn btn-primary cb-roll-btn" autoFocus onClick={() => setBeat('atk-roll')}>{tt("Rolar o ataque (")}{target.atk.length}  {tt("dados)")}</button>
                : <p className="cb-wait">{tt("A IA pega os dados…")}</p>
            ) : beat === 'atk-roll'
              ? <BigDice key={`a${idx}`} faces={atkShown} kind="atk" rolling onDone={() => setBeat(rerolled ? 'reroll' : afterAtk)} />
              : beat === 'reroll'
                ? <><p className="cb-note">{tt("Rerrolagem: os dados sem efeito voltam a rolar.")}</p><BigDice key={`r${idx}`} faces={target.atk} from={target.first} kind="atk" rolling onDone={() => setBeat(afterAtk)} /></>
                : <BigDice faces={target.atk} kind="atk" />}
          </div>
          <div className={`cb-roll is-def${showDef || beat === 'def-ready' ? '' : ' is-idle'}`}>
            <p className="cb-label">{tt("Defesa ·")} {target.def.length}  {tt("dado(s)")}{(beat === 'impact' || beat === 'done') && <b> {target.dodges}  {tt("esquiva(s)")}{target.blocked ? tt(" · Armadura parou {0}", target.blocked) : ''}</b>}</p>
            {beat === 'def-ready' ? (
              !mineAtk
                ? <button className="btn btn-primary cb-roll-btn" autoFocus onClick={() => setBeat('def-roll')}>{tt("Rolar a sua defesa (")}{target.def.length}  {tt("dados)")}</button>
                : <p className="cb-wait">{tt("A IA rola a defesa…")}</p>
            ) : beat === 'def-roll'
              ? <BigDice key={`d${idx}`} faces={target.def} kind="def" rolling onDone={() => setBeat('impact')} />
              : showDef ? <BigDice faces={target.def} kind="def" /> : <p className="cb-wait">{tt("aguardando")}</p>}
          </div>
        </div>
      )}

      {beat === 'done' && target.notes.length > 0 && (
        <div className="cb-abil">
          <p className="cb-label">{tt("Habilidades e efeitos que entraram neste ataque")}</p>
          <ul>{target.notes.map((n, k) => <li key={k} style={{ animationDelay: `${k * 90}ms` }}>✦ {n}</li>)}</ul>
        </div>
      )}
      {beat === 'done' && !target.effect && (
        <p className="cb-sum">{afterAtk === 'impact' && target.atk.length ? tt("Nenhum acerto: não há defesa a rolar. ") : ''}{dmg === 0 ? tt("{0} não sofre dano.", target.target) : tt("{0} sofre {1}.", target.target, [target.normal ? tt("{0} de dano normal", target.normal) : '', target.crit ? tt("{0} de dano crítico", target.crit) : ''].filter(Boolean).join(tt(' e ')))}{target.blocked ? tt(" A Armadura parou {0}.", target.blocked) : ''}{target.crit > 0 ? tt(" Compra carta de dano virada para cima.") : ''}</p>
      )}
      {beat === 'done' && h && (
        <div className="ai-actions"><button className="btn btn-primary" autoFocus onClick={next}>{idx + 1 < r.hits.length ? tt("Próximo alvo") : tt("Ver o resultado")}</button></div>
      )}

      {finished && r.drawn.length > 0 && (
        <div className="ai-drawn">
          <p className="ai-kicker">{tt("Cartas de dano compradas")}</p>
          <div className="ai-drawn-list">
            {r.drawn.map((x, i) => (
              <div key={i} className="ai-drawn-item"><DamageCardView card={damageById(x.card)} /><p><strong>{x.unit}</strong> · {x.note}</p></div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
