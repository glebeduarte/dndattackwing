import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import { availableManeuvers, COLOR_NAME, maneuverLabel, swooping, type Maneuver, type Unit } from '../engine/opponent';
import {
  ARC_HALF, BOARD, RANGE_BAND, TEMPLATE_W, applyManeuver, band, baseDistance, fwd, inArc, sizeOf, type Pose, type Pt,
} from '../engine/table';
import { avatarFor } from '../data/avatars';
import type { ScState, ScToken } from '../engine/scenarioHooks';
import { tt } from '../i18n/t';

/* Mesa de 90 x 90 cm desenhada em escala: bases, arcos, régua de alcance e gabaritos de manobra. */

const SIDE_COLOR = { ai: '#8c2b22', me: '#2f6b3a' } as const;
const REAR_COLOR = '#3a56b0';
const ptsAttr = (pts: Pt[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
const GLYPH = ['↰', '↖', '↑', '↗', '↱', '⤺'];

function Base({ u, p, selected, ghost }: { u: Unit; p: Pose; selected?: boolean; ghost?: boolean }) {
  const s = sizeOf(u);
  const c = SIDE_COLOR[u.side];
  const img = avatarFor(u.uid);
  const r = s * 0.34;
  const clip = `av-${u.id}`;
  return (
    <g transform={`translate(${p.x} ${p.y}) rotate(${p.a})`} opacity={ghost ? 0.45 : u.alive ? 1 : 0.25} pointerEvents={ghost ? 'none' : undefined}>
      <rect x={-s / 2} y={-s / 2} width={s} height={s} rx={u.obj ? 2 : 3} fill={ghost ? 'none' : u.obj === 'wagon' ? '#d8c3a0' : u.obj && u.obj !== 'ballista' ? '#cfc6b6' : '#fbf8f3'} stroke={c} strokeWidth={selected ? 3.5 : 2} strokeDasharray={ghost ? '6 4' : undefined} />
      {(!u.obj || u.obj === 'wagon') && <path d={`M0 0 L${-s / 2} ${-s / 2} L${s / 2} ${-s / 2} Z`} fill={c} opacity={ghost ? 0.25 : u.obj ? 0.35 : 0.85} />}
      {!u.obj && u.attacks.some((a) => a.arc === 'Rear') && <path d={`M0 0 L${-s / 2} ${s / 2} L${s / 2} ${s / 2} Z`} fill={REAR_COLOR} opacity={ghost ? 0.15 : 0.45}><title>{tt("Arco traseiro (Cauda)")}</title></path>}
      {u.obj === 'ballista' && <circle r={s / 2 - 4} fill="none" stroke={c} strokeDasharray="3 3" />}
      {!ghost && img && (
        <g transform={`rotate(${-p.a})`} style={{ pointerEvents: 'none' }}>
          <clipPath id={clip}><circle r={r} /></clipPath>
          <circle r={r + 1.5} fill="#fbf8f3" />
          <image href={img} x={-r} y={-r} width={2 * r} height={2 * r} clipPath={tt("url(#{0})", clip)} preserveAspectRatio={tt("xMidYMid slice")} />
          <circle r={r} fill="none" stroke={c} strokeWidth={1.6} />
        </g>
      )}
      {!ghost && (
        <g transform={`rotate(${-p.a})`}>
          <text y={img ? s / 2 + 13 : s / 2 - 6 > 8 ? 10 : 6} textAnchor="middle" fontSize={Math.max(9, Math.min(13, s / 5))} fontWeight={600} fill="#1d1815" style={{ pointerEvents: 'none' }}>
            {u.name.length > 14 ? `${u.name.slice(0, 13)}…` : u.name}
          </text>
          {u.flyer && <text y={-s / 2 - 4} textAnchor="middle" fontSize={11} fill={swooping(u) && u.air ? '#a0521d' : '#5d554c'} fontWeight={swooping(u) && u.air ? 700 : 400} style={{ pointerEvents: 'none' }}>{!u.air ? tt("no solo") : swooping(u) ? tt("rasante") : tt("no ar")}</text>}
        </g>
      )}
    </g>
  );
}

const TOKEN_STYLE: Record<string, { fill: string; stroke: string }> = {
  tesouro: { fill: '#e7c15a', stroke: '#8a6a12' }, geiser: { fill: '#c9c2b6', stroke: '#6c645a' }, arvore: { fill: '#5d8a4e', stroke: '#2f5426' },
  escombro: { fill: '#9b8a74', stroke: '#5b4c3a' }, fogueira: { fill: '#f08a24', stroke: '#9a3d0c' }, coluna: { fill: '#7d7468', stroke: '#3d362f' }, corpo: { fill: '#e9dcc4', stroke: '#6b5a3c' }, agulha: { fill: '#8f9aa6', stroke: '#3d4652' }, pulso: { fill: '#f4e9a8', stroke: '#8a7a2a' }, protecao: { fill: '#c9b8e8', stroke: '#5b3a8a' }, parapeito: { fill: '#b7ab97', stroke: '#5d554c' }, rocha: { fill: '#8a7a64', stroke: '#4a3e2e' }, armadilha: { fill: '#e9a27a', stroke: '#8a2b22' }, arco: { fill: '#55505a', stroke: '#1d1815' }, pico: { fill: '#c7d3de', stroke: '#566a80' }, pista: { fill: '#f3e08a', stroke: '#8a7a2a' }, centro: { fill: '#1d1815', stroke: '#1d1815' },
};
const ZONE_COLOR = { ai: '#8c2b22', me: '#2f6b3a' } as const;
const RECT_TONE: Record<string, { fill: string; stroke: string; op: number }> = {
  fort: { fill: '#b7ab97', stroke: '#5d554c', op: 0.35 }, chasm: { fill: '#1d1815', stroke: '#1d1815', op: 0.55 }, eye: { fill: '#5b7fc4', stroke: '#3a56b0', op: 0.07 }, light: { fill: '#f2c14e', stroke: '#c98a12', op: 0.13 }, exit: { fill: '#3f8a4a', stroke: '#2f6b3a', op: 0.12 }, line: { fill: '#1d1815', stroke: '#1d1815', op: 0.5 },
};
const EDGE_TONE: Record<string, string> = { wall: '#b4467a', cliff: '#3f8a4a', exit: '#2f6b3a' };

function Token({ t, showNum }: { t: ScToken; showNum: boolean }) {
  const st = TOKEN_STYLE[t.kind] ?? { fill: '#ddd', stroke: '#555' };
  const active = t.kind === 'geiser' && t.up;
  const num = t.num !== undefined && (t.up || showNum);
  return (
    <g pointerEvents="none" opacity={t.kind === 'arvore' && t.up && (t.num ?? 0) <= 6 ? 0.75 : 1}>
      <title>{t.label ?? t.kind}{num ? ` ${t.num}` : ''}</title>
      {t.kind === 'centro' ? (
        <g stroke={st.stroke} strokeWidth={2}><line x1={t.x - 10} y1={t.y} x2={t.x + 10} y2={t.y} /><line x1={t.x} y1={t.y - 10} x2={t.x} y2={t.y + 10} /></g>
      ) : (
        <>
          {t.level && <circle cx={t.x} cy={t.y} r={t.r + 6} fill="none" stroke={active ? '#c0392b' : st.stroke} strokeOpacity={0.35} strokeWidth={2} strokeDasharray="4 3" />}
          <circle cx={t.x} cy={t.y} r={t.r} fill={active ? '#e0612c' : st.fill} stroke={active ? '#8c2b22' : st.stroke} strokeWidth={2} />
          {t.a !== undefined && <line x1={t.x} y1={t.y} x2={t.x + Math.sin((t.a * Math.PI) / 180) * t.r} y2={t.y - Math.cos((t.a * Math.PI) / 180) * t.r} stroke={st.stroke} strokeWidth={3} />}
          {t.label && t.kind === 'pulso' && <text x={t.x} y={t.y + t.r + 12} textAnchor="middle" fontSize={11} fill="#3d362f">{t.label}</text>}
          {num && <text x={t.x} y={t.y + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill="#1d1815">{t.num}</text>}
          {!num && t.kind === 'tesouro' && <text x={t.x} y={t.y + 5} textAnchor="middle" fontSize={13} fontWeight={700} fill="#5b4610">?</text>}
        </>
      )}
    </g>
  );
}

function Scene({ sc, under }: { sc: ScState; under: boolean }) {
  if (under) {
    return (
      <g pointerEvents="none">
        {sc.zones.map((z, i) => (
          <g key={`z${i}`}>
            <rect x={z.x} y={z.y} width={z.w} height={z.h} fill={ZONE_COLOR[z.side]} opacity={0.08} stroke={ZONE_COLOR[z.side]} strokeOpacity={0.5} strokeDasharray="8 6" />
            <text x={z.x + 6} y={z.y + 15} fontSize={12} fill={ZONE_COLOR[z.side]} fontWeight={600}>{z.label.length > 48 ? `${z.label.slice(0, 47)}…` : z.label}</text>
          </g>
        ))}
        {sc.rects.map((r, i) => {
          const t = RECT_TONE[r.tone] ?? RECT_TONE.exit;
          if (r.tone === 'eye') return <circle key={`r${i}`} cx={r.x + r.w / 2} cy={r.y + r.h / 2} r={r.w / 2} fill={t.fill} fillOpacity={t.op} stroke={t.stroke} strokeDasharray="10 6" />;
          return (
            <g key={`r${i}`}>
              <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={t.fill} opacity={t.op} stroke={t.stroke} strokeDasharray={r.tone === 'line' ? '10 8' : undefined} />
              {r.tone !== 'line' && <text x={r.x + r.w / 2} y={r.y + r.h - 8} textAnchor="middle" fontSize={12} fill="#3d362f" fontWeight={600}>{r.label}</text>}
            </g>
          );
        })}
        {sc.edges.map((e, i) => {
          const c = EDGE_TONE[e.tone] ?? '#555';
          const L = { N: [0, 0, 900, 0], S: [0, 900, 900, 900], W: [0, 0, 0, 900], E: [900, 0, 900, 900] }[e.edge];
          return <line key={`e${i}`} x1={L[0]} y1={L[1]} x2={L[2]} y2={L[3]} stroke={c} strokeWidth={7} strokeOpacity={0.55} />;
        })}
      </g>
    );
  }
  return <g>{sc.tokens.filter((t) => !t.gone).map((t) => <Token key={t.id} t={t} showNum={t.kind === 'arvore' && sc.flags.known === 'me'} />)}</g>;
}

function Rings({ p, s }: { p: Pose; s: number }) {
  return (
    <g transform={`translate(${p.x} ${p.y}) rotate(${p.a})`} pointerEvents="none">
      {[1, 2, 3, 4].map((n) => {
        const r = n * RANGE_BAND;
        return (
          <g key={n}>
            <rect x={-s / 2 - r} y={-s / 2 - r} width={s + 2 * r} height={s + 2 * r} rx={r} fill="none" stroke="#b9a57b" strokeWidth={1.4} strokeDasharray={n === 4 ? '2 6' : '8 6'} />
            <text x={0} y={-s / 2 - r + 13} textAnchor="middle" fontSize={12} fill="#8a7a55">{n}</text>
          </g>
        );
      })}
    </g>
  );
}

function Arcs({ p, s, rear }: { p: Pose; s: number; rear: boolean }) {
  const R = s / 2 + RANGE_BAND * 4;
  const wedge = (center: number) => {
    const a1 = ((center - ARC_HALF) * Math.PI) / 180, a2 = ((center + ARC_HALF) * Math.PI) / 180;
    return `M0 0 L${R * Math.sin(a1)} ${-R * Math.cos(a1)} A${R} ${R} 0 0 1 ${R * Math.sin(a2)} ${-R * Math.cos(a2)} Z`;
  };
  return (
    <g transform={`translate(${p.x} ${p.y}) rotate(${p.a})`} pointerEvents="none">
      <path d={wedge(0)} fill="#8c2b22" opacity={0.08} stroke="#8c2b22" strokeOpacity={0.35} />
      {rear && <path d={wedge(180)} fill={REAR_COLOR} opacity={0.08} stroke={REAR_COLOR} strokeOpacity={0.4} />}
    </g>
  );
}

/** Duração da animação de movimento na mesa, em ms (sem a pausa final). */
export function moveDuration(path: Pt[], to: Pose): number {
  const pts = [...path, { x: to.x, y: to.y }];
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return 900 + Math.min(1300, total * 3);
}

export function TableBoard({ units, poses, setPoses, onAltitude, mode = 'free', movable, selected, onSelect, ghosts, ghostPoses, hideSide, highlight, anim, scene, arcsFor, zones }: {
  units: Unit[];
  poses: Record<string, Pose>;
  setPoses?(next: Record<string, Pose>): void;
  onAltitude?(id: string, air: boolean): void;
  /** free: arrasta tudo; place: arrasta só o que movable deixar; view: só olha. */
  mode?: 'free' | 'place' | 'view';
  movable?(id: string): boolean;
  selected?: string | null;
  onSelect?(id: string | null): void;
  /** Manobras já escolhidas, desenhadas como gabarito e base fantasma. */
  ghosts?: { id: string; m: Maneuver }[];
  /** Posições alternativas de uma criatura (tracejadas), como parar na frente ou passar por cima. */
  ghostPoses?: { id: string; p: Pose; label?: string }[];
  hideSide?: boolean;
  highlight?: string[];
  /** Movimento a animar ao longo do gabarito (muda o seq para tocar de novo). */
  anim?: { id: string; from: Pose; path: Pt[]; to: Pose; seq: number } | null;
  /** Aventura em jogo: áreas, paredes e fichas desenhadas na mesa. */
  scene?: ScState | null;
  /** Criatura da vez (combate ou ação): mostra os arcos dela mesmo sem estar selecionada. */
  arcsFor?: string | null;
  /** Fichas de estouro de magias na mesa. */
  zones?: { id: string; name: string; x: number; y: number; reach: number; left: number }[] | null;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [selInner, setSelInner] = useState<string | null>(null);
  const sel = selected !== undefined ? selected : selInner;
  const setSel = (id: string | null) => { setSelInner(id); onSelect?.(id); };
  const [preview, setPreview] = useState<Maneuver | null>(null);
  const [measure, setMeasure] = useState<string | null>(null);
  const [showRings, setShowRings] = useState(true);
  const drag = useRef<{ id: string; mode: 'move' | 'rotate'; dx: number; dy: number } | null>(null);
  const [live, setLive] = useState<Record<string, Pose> | null>(null);
  const [animPose, setAnimPose] = useState<{ id: string; p: Pose; trail: Pt[] } | null>(null);
  useLayoutEffect(() => {
    if (!anim || anim.path.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setAnimPose(null); return; }
    const pts = [...anim.path, { x: anim.to.x, y: anim.to.y }];
    const seg = pts.slice(1).map((q, i) => Math.hypot(q.x - pts[i].x, q.y - pts[i].y));
    const total = seg.reduce((a, b) => a + b, 0) || 1;
    let da = anim.to.a - anim.from.a; da = ((da + 540) % 360) - 180;
    const dur = moveDuration(anim.path, anim.to);
    let frame = 0; const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      let d = e * total, i = 0;
      while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
      const f = seg[i] ? Math.min(1, d / seg[i]) : 1;
      const x = pts[i].x + (pts[i + 1].x - pts[i].x) * f, y = pts[i].y + (pts[i + 1].y - pts[i].y) * f;
      setAnimPose({ id: anim.id, p: { x, y, a: anim.from.a + da * e }, trail: [...pts.slice(0, i + 1), { x, y }] });
      if (k < 1) frame = requestAnimationFrame(tick); else setTimeout(() => setAnimPose(null), 500);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim?.seq]);
  const view = animPose ? { ...(live ?? poses), [animPose.id]: animPose.p } : live ?? poses;
  const placed = units.filter((u) => u.alive && view[u.id]);
  const su = units.find((u) => u.id === sel);
  const sp = su ? view[su.id] : undefined;

  const toBoard = (e: RPE<SVGElement>): Pt => {
    const el = svg.current!;
    const pt = el.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const r = pt.matrixTransform(el.getScreenCTM()!.inverse());
    return { x: r.x, y: r.y };
  };
  const down = (e: RPE<SVGElement>, id: string, dmode: 'move' | 'rotate') => {
    e.stopPropagation();
    if (mode === 'view' || (mode === 'place' && !movable?.(id))) { setSel(id); return; }
    const mode2 = dmode;
    if (measure && mode2 === 'move' && id !== measure) { setSel(id); return; }
    const p = view[id], b = toBoard(e);
    drag.current = { id, mode: mode2, dx: b.x - p.x, dy: b.y - p.y };
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setSel(id);
    setPreview(null);
  };
  const move = (e: RPE<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    const b = toBoard(e);
    const p = (live ?? poses)[d.id];
    const next = { ...(live ?? poses) };
    if (d.mode === 'move') next[d.id] = { ...p, x: Math.max(0, Math.min(BOARD, b.x - d.dx)), y: Math.max(0, Math.min(BOARD, b.y - d.dy)) };
    else next[d.id] = { ...p, a: Math.round((Math.atan2(b.x - p.x, -(b.y - p.y)) * 180) / Math.PI / 5) * 5 };
    setLive(next);
  };
  const up = () => {
    if (drag.current && live) setPoses?.(live);
    drag.current = null;
    setLive(null);
  };
  const rotate = (deg: number) => { if (su && sp) setPoses?.({ ...poses, [su.id]: { ...sp, a: ((sp.a + deg + 540) % 360) - 180 } }); };
  const ghost = su && sp && preview ? applyManeuver(sp, preview, sizeOf(su)) : null;
  const execute = () => { if (su && ghost) { setPoses?.({ ...poses, [su.id]: ghost.pose }); setPreview(null); } };

  const meas = useMemo(() => {
    if (!measure || !sel || measure === sel) return null;
    const a = units.find((u) => u.id === measure), b = units.find((u) => u.id === sel);
    if (!a || !b || !view[a.id] || !view[b.id]) return null;
    const d = baseDistance(view[a.id], sizeOf(a), view[b.id], sizeOf(b));
    return { a, b, d, r: band(d), front: inArc(view[a.id], view[b.id], sizeOf(b), 'F'), rear: inArc(view[a.id], view[b.id], sizeOf(b), 'B') };
  }, [measure, sel, view, units]);

  const maneuvers = su ? availableManeuvers(su) : [];
  const speeds = [...new Set(maneuvers.map((m) => m.speed))].sort((a, b) => b - a);

  return (
    <div className="tb">
      <div className="tb-board">
        <svg ref={svg} viewBox="-12 -12 924 924" onPointerMove={move} onPointerUp={up} onPointerLeave={up} onPointerDown={() => { setSel(null); setPreview(null); }} role="img" aria-label={tt("Mesa de 90 por 90 centímetros")}>
          <rect x={0} y={0} width={BOARD} height={BOARD} fill="#e9e2d4" stroke="#5d554c" strokeWidth={2} />
          {Array.from({ length: 11 }, (_, i) => (i + 1) * RANGE_BAND).map((v) => (
            <g key={v} stroke="#d8cfbf" strokeWidth={1}><line x1={v} y1={0} x2={v} y2={BOARD} /><line x1={0} y1={v} x2={BOARD} y2={v} /></g>
          ))}
          {scene ? <Scene sc={scene} under /> : (
            <>
              <rect x={0} y={0} width={BOARD} height={RANGE_BAND * 2} fill={SIDE_COLOR.ai} opacity={0.06} />
              <rect x={0} y={BOARD - RANGE_BAND * 2} width={BOARD} height={RANGE_BAND * 2} fill={SIDE_COLOR.me} opacity={0.06} />
            </>
          )}
          {scene && <Scene sc={scene} under={false} />}
          {(zones ?? []).map((z) => (
            <g key={z.id} pointerEvents="none">
              <circle cx={z.x} cy={z.y} r={20.5 + z.reach * RANGE_BAND} fill="#6b4fa0" fillOpacity={0.12} stroke="#6b4fa0" strokeDasharray="7 5" strokeWidth={2} />
              <circle cx={z.x} cy={z.y} r={20.5} fill="#6b4fa0" fillOpacity={0.45} stroke="#4b3577" />
              <text x={z.x} y={z.y - 20.5 - z.reach * RANGE_BAND - 6} textAnchor="middle" fontSize={13} fontWeight={700} fill="#4b3577">{z.name} · {z.left}</text>
            </g>
          ))}
          {su && sp && <Arcs p={sp} s={sizeOf(su)} rear={su.attacks.some((a) => a.arc === 'Rear')} />}
          {(() => { const au = arcsFor && arcsFor !== su?.id ? units.find((u) => u.id === arcsFor && u.alive) : undefined; const ap = au && view[au.id]; return au && ap ? <Arcs p={ap} s={sizeOf(au)} rear={au.attacks.some((a) => a.arc === 'Rear')} /> : null; })()}
          {su && sp && showRings && <Rings p={sp} s={sizeOf(su)} />}
          {ghost && ghost.path.length > 1 && (
            <polyline points={ptsAttr(ghost.path)} fill="none" stroke={preview?.color === 'r' ? '#c0392b' : preview?.color === 'g' ? '#3f8a4a' : '#5d554c'} strokeOpacity={0.45} strokeWidth={TEMPLATE_W} strokeLinecap="butt" strokeLinejoin="round" pointerEvents="none" />
          )}
          {animPose && animPose.trail.length > 1 && (
            <polyline points={ptsAttr(animPose.trail)} fill="none" stroke="#e0a400" strokeOpacity={0.45} strokeWidth={TEMPLATE_W} strokeLinejoin="round" pointerEvents="none" />
          )}
          {(ghostPoses ?? []).map((g, i) => {
            const gu = units.find((u) => u.id === g.id);
            if (!gu) return null;
            return (
              <g key={`gp${g.id}-${i}`} pointerEvents="none">
                <Base u={gu} p={g.p} ghost />
                {g.label && <text x={g.p.x} y={g.p.y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#5d554c">{g.label}</text>}
              </g>
            );
          })}
          {(ghosts ?? []).map((g) => {
            const gu = units.find((u) => u.id === g.id);
            const gp = gu && view[g.id];
            if (!gu || !gp) return null;
            const res = applyManeuver(gp, g.m, sizeOf(gu));
            return (
              <g key={`gh${g.id}`} pointerEvents="none">
                {res.path.length > 1 && <polyline points={ptsAttr(res.path)} fill="none" stroke={g.m.color === 'r' ? '#c0392b' : g.m.color === 'g' ? '#3f8a4a' : '#5d554c'} strokeOpacity={0.35} strokeWidth={TEMPLATE_W} strokeLinejoin="round" />}
                <Base u={gu} p={res.pose} ghost />
              </g>
            );
          })}
          {(highlight ?? []).map((id) => { const hu = units.find((u) => u.id === id); const hp = hu && view[id]; if (!hu || !hp) return null; const s2 = sizeOf(hu) + 18; return <rect key={`hl${id}`} x={hp.x - s2 / 2} y={hp.y - s2 / 2} width={s2} height={s2} rx={8} fill="none" stroke="#e0a400" strokeWidth={4} transform={`rotate(${hp.a} ${hp.x} ${hp.y})`} pointerEvents="none" />; })}
          {placed.map((u) => (
            <g key={u.id} onPointerDown={(e) => down(e, u.id, 'move')} style={{ cursor: mode === 'view' || (mode === 'place' && !movable?.(u.id)) ? 'pointer' : 'grab', touchAction: 'none' }}>
              <Base u={u} p={view[u.id]} selected={u.id === sel} />
            </g>
          ))}
          {ghost && su && <Base u={su} p={ghost.pose} ghost />}
          {su && sp && (mode === 'free' || (mode === 'place' && movable?.(su.id))) && (() => { const h = { x: sp.x + fwd(sp.a).x * (sizeOf(su) / 2 + 22), y: sp.y + fwd(sp.a).y * (sizeOf(su) / 2 + 22) }; return (
            <circle cx={h.x} cy={h.y} r={10} fill="#fff" stroke="#1d1815" strokeWidth={2} style={{ cursor: 'grab', touchAction: 'none' }} onPointerDown={(e) => down(e, su.id, 'rotate')}><title>{tt("Arraste para girar")}</title></circle>
          ); })()}
          {meas && (() => {
            const pa = view[meas.a.id], pb = view[meas.b.id];
            return (
              <g pointerEvents="none">
                <line x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} stroke="#1d1815" strokeWidth={2} strokeDasharray="10 6" />
                <rect x={(pa.x + pb.x) / 2 - 62} y={(pa.y + pb.y) / 2 - 16} width={124} height={30} rx={8} fill="#1d1815" />
                <text x={(pa.x + pb.x) / 2} y={(pa.y + pb.y) / 2 + 5} textAnchor="middle" fontSize={15} fill="#fff" fontWeight={600}>{meas.r ? tt("Alcance {0}", meas.r) : tt("Fora de alcance")}</text>
              </g>
            );
          })()}
          <text x={BOARD / 2} y={-2} textAnchor="middle" fontSize={11} fill="#5d554c">{scene ? `N${scene.edges.find((e) => e.edge === 'N') ? ` · ${scene.edges.find((e) => e.edge === 'N')!.label}` : ''}` : tt("N · área inicial da IA")}</text>
          <text x={BOARD / 2} y={BOARD + 11} textAnchor="middle" fontSize={11} fill="#5d554c">{scene ? `S${scene.edges.find((e) => e.edge === 'S') ? ` · ${scene.edges.find((e) => e.edge === 'S')!.label}` : ''}` : tt("S · sua área inicial")}</text>
          {scene?.edges.filter((e) => e.edge === 'W' || e.edge === 'E').map((e) => (
            <text key={e.edge} x={e.edge === 'W' ? -3 : BOARD + 3} y={BOARD / 2} textAnchor="middle" fontSize={11} fill="#5d554c" transform={`rotate(${e.edge === 'W' ? -90 : 90} ${e.edge === 'W' ? -3 : BOARD + 3} ${BOARD / 2})`}>{e.edge === 'W' ? 'O' : 'L'} · {e.label}</text>
          ))}
        </svg>
      </div>

      {!hideSide && <div className="tb-side">
        {!su && <p className="muted">{tt("Toque numa base para selecionar. Arraste para mover; arraste o círculo branco à frente dela para girar. A régua mostra os quatro alcances a partir da borda da base.")}</p>}
        {su && sp && (
          <>
            <h3 className={`tb-name side-${su.side}`}>{su.name}</h3>
            <p className="muted">{tt("Base")} {su.base === 'Large' ? 'grande' : su.base === 'Huge' ? 'enorme' : 'pequena'} · {Math.round(sizeOf(su))}  {tt("mm · nível")} {su.level}</p>
            <div className="tb-row">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => rotate(-45)}>↺ 45°</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => rotate(-15)}>↺ 15°</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => rotate(15)}>15° ↻</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => rotate(45)}>45° ↻</button>
            </div>
            <div className="tb-row">
              <button type="button" className={`btn btn-sm ${measure === su.id ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setMeasure(measure === su.id ? null : su.id)}>{measure === su.id ? tt("Toque no alvo…") : tt("Medir a partir dela")}</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowRings((v) => !v)}>{showRings ? tt("Esconder régua") : tt("Mostrar régua")}</button>
              {su.flyer && onAltitude && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onAltitude(su.id, !su.air)}>{su.air ? tt("Pousar") : tt("Decolar")}</button>}
            </div>
            {maneuvers.length > 0 && (
              <>
                <h4>{tt("Manobras (")}{su.flyer && su.air ? tt('voo') : tt('solo')})</h4>
                <table className="tb-dial">
                  <tbody>
                    {speeds.map((sp2) => (
                      <tr key={sp2}>
                        <th className="num">{Math.abs(sp2)}</th>
                        {[0, 1, 2, 3, 4, 5].map((col) => {
                          const mv = maneuvers.find((m) => m.speed === sp2 && m.col === col);
                          return (
                            <td key={col}>
                              {mv && (
                                <button type="button" className={`tb-mv mv-${mv.color}${preview === mv || (preview && preview.speed === mv.speed && preview.col === mv.col) ? ' is-on' : ''}`} title={`${maneuverLabel(mv)}, ${COLOR_NAME[mv.color]}`} onClick={() => setPreview(mv)}>
                                  {sp2 === 0 ? '●' : sp2 === -1 ? '↓' : GLYPH[col]}
                                </button>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preview && (
                  <div className="tb-row">
                    <span className="tb-prev">{maneuverLabel(preview)}</span>
                    <button type="button" className="btn btn-primary btn-sm" onClick={execute}>{tt("Executar")}</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreview(null)}>{tt("Cancelar")}</button>
                  </div>
                )}
              </>
            )}
          </>
        )}
        {meas && (
          <div className="tb-meas">
            <p><strong>{meas.a.name}</strong>  {tt("até")} <strong>{meas.b.name}</strong></p>
            <p className="tb-big">{meas.r ? tt("Alcance {0}", meas.r) : tt("Fora de alcance")} <span className="muted">· {(meas.d / 10).toFixed(1)} cm</span></p>
            <p>{meas.front ? tt("Dentro do arco frontal.") : meas.rear ? tt("No arco traseiro.") : tt("Fora dos arcos.")}</p>
          </div>
        )}
      </div>}
    </div>
  );
}

