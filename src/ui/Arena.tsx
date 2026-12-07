import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DIFFICULTY, left, winner, type Game } from '../engine/match';
import { CreatureArt } from './CombatScene';
import { sfxCrit, sfxDefeat } from './sfx';

/* Peças da Arena: o jogo contra a IA em tela cheia, fora do layout do site. */

// Fonte dos títulos da Arena, carregada só quando a Arena abre.
if (typeof document !== 'undefined' && !document.getElementById('arena-font')) {
  const l = document.createElement('link');
  l.id = 'arena-font'; l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@700;800&display=swap';
  document.head.appendChild(l);
}

export function useFullscreen() {
  const [on, setOn] = useState(() => typeof document !== 'undefined' && !!document.fullscreenElement);
  useEffect(() => {
    const f = () => setOn(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  const toggle = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, []);
  return { on, toggle, can: typeof document !== 'undefined' && !!document.documentElement.requestFullscreen };
}

const I = {
  back: <path d="M15 18l-6-6 6-6" />,
  undo: <><path d="M9 14L4 9l5-5" /><path d="M4 9h11a5 5 0 010 10h-3" /></>,
  sound: <><path d="M11 5L6 9H2v6h4l5 4V5z" /><path d="M15.5 8.5a5 5 0 010 7" /></>,
  mute: <><path d="M11 5L6 9H2v6h4l5 4V5z" /><path d="M22 9l-6 6M16 9l6 6" /></>,
  dice: <><rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="9" cy="9" r="1.2" /><circle cx="15" cy="15" r="1.2" /><circle cx="15" cy="9" r="1.2" /><circle cx="9" cy="15" r="1.2" /></>,
  log: <path d="M4 6h16M4 12h16M4 18h10" />,
  full: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  exitFull: <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />,
  plus: <path d="M12 5v14M5 12h14" />,
};
const Icon = ({ d }: { d: keyof typeof I }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{I[d]}</svg>
);

const PHASES: [Game['phase'], string][] = [['posicionar', 'Posicionar'], ['planejar', 'Planejamento'], ['ativar', 'Ativação'], ['combate', 'Combate']];

export function ArenaBar(p: {
  g: Game | null; fs: ReturnType<typeof useFullscreen>; canUndo: boolean; onUndo(): void; onNew(): void; onLog(): void;
  sound: boolean; onSound(): void; dice: boolean; onDice(): void;
}) {
  const { g } = p;
  return (
    <header className="arena-bar">
      <Link className="arena-exit" to="/jogar"><Icon d="back" />Sair</Link>
      <span className="arena-logo">ARENA</span>
      {g && <span className="arena-round">Rodada {g.round} · iniciativa {g.initiative === 'me' ? 'sua' : 'da IA'}{g.diff && g.diff !== 'normal' ? ` · IA ${DIFFICULTY[g.diff].label}` : ''}</span>}
      {g && (
        <ol className="arena-phases" aria-label="Fases">
          {PHASES.map(([ph, l]) => <li key={ph} className={g.phase === ph ? 'is-on' : ''} aria-current={g.phase === ph ? 'step' : undefined}>{l}</li>)}
        </ol>
      )}
      <div className="arena-tools">
        {g && <button type="button" className="arena-ic" onClick={p.onUndo} disabled={!p.canUndo} aria-label="Desfazer" title="Desfazer"><Icon d="undo" /></button>}
        <button type="button" className="arena-ic" onClick={p.onSound} aria-pressed={p.sound} aria-label={p.sound ? 'Desligar o som' : 'Ligar o som'} title={p.sound ? 'Som ligado' : 'Som desligado'}><Icon d={p.sound ? 'sound' : 'mute'} /></button>
        <button type="button" className="arena-ic" onClick={p.onDice} aria-pressed={p.dice} aria-label="Animação dos dados" title={p.dice ? 'Dados animados' : 'Dados sem animação'}><Icon d="dice" /></button>
        {g && <button type="button" className="arena-ic" onClick={p.onLog} aria-label="Histórico da partida" title="Histórico"><Icon d="log" /></button>}
        {p.fs.can && <button type="button" className="arena-ic" onClick={p.fs.toggle} aria-label={p.fs.on ? 'Sair da tela cheia' : 'Tela cheia'} title={p.fs.on ? 'Sair da tela cheia' : 'Tela cheia'}><Icon d={p.fs.on ? 'exitFull' : 'full'} /></button>}
        {g && <button type="button" className="arena-ic" onClick={p.onNew} aria-label="Nova partida" title="Nova partida"><Icon d="plus" /></button>}
      </div>
    </header>
  );
}

export function ArenaEnd({ g, pts, onAgain }: { g: Game; pts: { byMe: number; byAi: number }; onAgain(): void }) {
  const res = g.sc?.result?.win;
  const meUp = g.units.filter((u) => u.side === 'me' && u.alive).length;
  const aiUp = g.units.filter((u) => u.side === 'ai' && u.alive).length;
  const verdict = res ?? (meUp && !aiUp ? 'me' : aiUp && !meUp ? 'ai' : 'draw');
  const title = verdict === 'me' ? 'VITÓRIA' : verdict === 'ai' ? 'DERROTA' : 'EMPATE';
  useEffect(() => { if (verdict === 'me') sfxCrit(); else if (verdict === 'ai') sfxDefeat(); }, [verdict]);
  const st = g.stats;
  const best = st ? Object.entries(st.weapons).filter(([k]) => k.startsWith('me|')).sort((a, b) => b[1] - a[1])[0] : undefined;
  const mine = g.units.filter((u) => u.side === 'me');
  return (
    <div className={`arena-end is-${verdict}`} role="dialog" aria-modal="true" aria-labelledby="arena-end-t">
      <div className="arena-end-in">
        <p className="arena-end-kicker">Rodada {g.round} · fim {g.sc ? 'da aventura' : 'da partida'}</p>
        <h1 id="arena-end-t">{title}</h1>
        <p className="arena-end-sub">{winner(g)}</p>
        <div className="arena-end-team">
          {mine.map((u) => (
            <div key={u.id} className={`arena-end-unit${u.alive ? '' : ' is-down'}`}>
              <CreatureArt uid={u.uid} name={u.name} side="me" />
              <strong>{u.name}</strong>
              <span>{u.alive ? `${left(u)}/${u.health} Vida` : 'derrotada'}</span>
            </div>
          ))}
        </div>
        <dl className="arena-end-stats">
          <div><dt>dano causado</dt><dd>{st?.dealt.me ?? 0}</dd></div>
          <div><dt>dano sofrido</dt><dd>{st?.dealt.ai ?? 0}</dd></div>
          <div><dt>críticos</dt><dd className="is-gold">{st?.crits.me ?? 0}</dd></div>
          <div><dt>pontos destruídos</dt><dd>{pts.byMe} × {pts.byAi}</dd></div>
          {best && <div className="is-wide"><dt>golpe que mais feriu</dt><dd>{best[0].slice(3)} · {best[1]}</dd></div>}
        </dl>
        <div className="arena-end-go">
          <button type="button" className="arena-cta" onClick={onAgain} autoFocus>JOGAR DE NOVO</button>
          <Link className="btn btn-ghost" to="/jogar">Voltar ao portal</Link>
        </div>
      </div>
    </div>
  );
}
