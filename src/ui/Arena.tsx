import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from './router';
import { DIFFICULTY, left, winner, type Game } from '../engine/match';
import { CreatureArt } from './CombatScene';
import { sfxCrit, sfxDefeat } from './sfx';
import { tt } from '../i18n/t';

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
  music: <><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></>,
  musicOff: <><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /><path d="M3 3l18 18" /></>,
};
const Icon = ({ d }: { d: keyof typeof I }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{I[d]}</svg>
);

const PHASES: [Game['phase'], string][] = [['posicionar', tt("Posicionar")], ['planejar', tt("Planejamento")], ['ativar', tt("Ativação")], ['combate', tt("Combate")]];

export function ArenaBar(p: {
  g: Game | null; fs: ReturnType<typeof useFullscreen>; canUndo: boolean; onUndo(): void; onNew(): void; onLog(): void;
  sound: boolean; onSound(): void; dice: boolean; onDice(): void;
  music: boolean; onMusic(): void; musicVol: number; onMusicVol(v: number): void;
}) {
  const { g } = p;
  return (
    <header className="arena-bar">
      <Link className="arena-exit" to="/" aria-label={tt("Portal")}><Icon d="back" /><span className="arena-exit-t">{tt("Portal")}</span></Link>
      <span className="arena-logo">{tt("ARENA")}</span>
      {g && <span className="arena-round">{tt("Rodada")} {g.round}  {tt("· iniciativa")} {g.initiative === 'me' ? tt('sua') : tt("da IA")}{g.diff && g.diff !== 'normal' ? tt(" · IA {0}", DIFFICULTY[g.diff].label) : ''}</span>}
      {g && (
        <ol className="arena-phases" aria-label={tt("Fases")}>
          {PHASES.map(([ph, l]) => <li key={ph} className={g.phase === ph ? 'is-on' : ''} aria-current={g.phase === ph ? 'step' : undefined}>{l}</li>)}
        </ol>
      )}
      <div className="arena-tools">
        {g && <button type="button" className="arena-ic" onClick={p.onUndo} disabled={!p.canUndo} aria-label={tt("Desfazer")} title={tt("Desfazer")}><Icon d="undo" /></button>}
        <MusicControl on={p.music} onToggle={p.onMusic} vol={p.musicVol} onVol={p.onMusicVol} />
        <button type="button" className="arena-ic" onClick={p.onSound} aria-pressed={p.sound} aria-label={p.sound ? tt("Desligar o som") : tt("Ligar o som")} title={p.sound ? tt("Som ligado") : tt("Som desligado")}><Icon d={p.sound ? 'sound' : 'mute'} /></button>
        <button type="button" className="arena-ic" onClick={p.onDice} aria-pressed={p.dice} aria-label={tt("Animação dos dados")} title={p.dice ? tt("Dados animados") : tt("Dados sem animação")}><Icon d="dice" /></button>
        {g && <button type="button" className="arena-ic" onClick={p.onLog} aria-label={tt("Histórico da partida")} title={tt("Histórico")}><Icon d="log" /></button>}
        {p.fs.can && <button type="button" className="arena-ic" onClick={p.fs.toggle} aria-label={p.fs.on ? tt("Sair da tela cheia") : tt("Tela cheia")} title={p.fs.on ? tt("Sair da tela cheia") : tt("Tela cheia")}><Icon d={p.fs.on ? 'exitFull' : 'full'} /></button>}
        {g && <button type="button" className="arena-ic" onClick={p.onNew} aria-label={tt("Nova partida")} title={tt("Nova partida")}><Icon d="plus" /></button>}
      </div>
    </header>
  );
}

/** Botão das músicas da Arena (abertura e partida): abre um painel com liga/desliga e volume. */
function MusicControl({ on, onToggle, vol, onVol }: { on: boolean; onToggle(): void; vol: number; onVol(v: number): void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', out);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="arena-music" ref={box}>
      <button type="button" className="arena-ic" aria-pressed={on} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((v) => !v)}
        aria-label={tt("Música")} title={on ? tt("Música ligada") : tt("Música desligada")}><Icon d={on ? 'music' : 'musicOff'} /></button>
      {open && (
        <div className="arena-music-pop" role="dialog" aria-label={tt("Música")}>
          <div className="arena-music-row">
            <span className="arena-music-t">{tt("Música")}</span>
            <button type="button" className={`arena-switch${on ? ' is-on' : ''}`} role="switch" aria-checked={on} onClick={onToggle}>
              <span className="arena-switch-k" aria-hidden="true" />{on ? tt("Ligada") : tt("Desligada")}
            </button>
          </div>
          <label className="arena-music-vol">
            <span>{tt("Volume")}</span>
            <input type="range" min={0} max={100} step={5} value={vol} disabled={!on} onChange={(e) => onVol(Number(e.target.value))} aria-valuetext={`${vol}%`} />
            <output>{vol}%</output>
          </label>
          <p className="arena-music-note">{tt("Uma música na escolha da partida e outra durante a batalha. Os efeitos sonoros têm um botão próprio.")}</p>
        </div>
      )}
    </div>
  );
}

export function ArenaEnd({ g, pts, onAgain }: { g: Game; pts: { byMe: number; byAi: number }; onAgain(): void }) {
  const res = g.sc?.result?.win;
  const meUp = g.units.filter((u) => u.side === 'me' && u.alive).length;
  const aiUp = g.units.filter((u) => u.side === 'ai' && u.alive).length;
  const verdict = res ?? (meUp && !aiUp ? 'me' : aiUp && !meUp ? 'ai' : 'draw');
  const title = verdict === 'me' ? tt("VITÓRIA") : verdict === 'ai' ? tt("DERROTA") : tt("EMPATE");
  useEffect(() => { if (verdict === 'me') sfxCrit(); else if (verdict === 'ai') sfxDefeat(); }, [verdict]);
  const st = g.stats;
  const best = st ? Object.entries(st.weapons).filter(([k]) => k.startsWith('me|')).sort((a, b) => b[1] - a[1])[0] : undefined;
  const mine = g.units.filter((u) => u.side === 'me');
  return (
    <div className={`arena-end is-${verdict}`} role="dialog" aria-modal="true" aria-labelledby="arena-end-t">
      <div className="arena-end-in">
        <p className="arena-end-kicker">{tt("Rodada")} {g.round}  {tt("· fim")} {g.sc ? tt("da aventura") : tt("da partida")}</p>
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
          <div><dt>{tt("dano causado")}</dt><dd>{st?.dealt.me ?? 0}</dd></div>
          <div><dt>{tt("dano sofrido")}</dt><dd>{st?.dealt.ai ?? 0}</dd></div>
          <div><dt>{tt("críticos")}</dt><dd className="is-gold">{st?.crits.me ?? 0}</dd></div>
          <div><dt>{tt("pontos destruídos")}</dt><dd>{pts.byMe} × {pts.byAi}</dd></div>
          {best && <div className="is-wide"><dt>{tt("golpe que mais feriu")}</dt><dd>{best[0].slice(3)} · {best[1]}</dd></div>}
        </dl>
        <div className="arena-end-go">
          <button type="button" className="arena-cta" onClick={onAgain} autoFocus>{tt("JOGAR DE NOVO")}</button>
          <Link className="btn btn-ghost" to="/">{tt("Voltar ao portal")}</Link>
        </div>
      </div>
    </div>
  );
}
