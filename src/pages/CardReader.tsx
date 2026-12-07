import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageHead } from '../ui/PageHead';
import { Link, useSearchParams } from '../ui/router';
import { deleteImage, exportPack, imageKey, importPack, putImage, useCardImage, useImageKeys, type CardKind } from '../cardImages';
import { catalog, useStore } from '../store';
import { SLOT_LABEL } from '../ui/bits';
import { Shell } from '../ui/Shell';
import { detectCard, refineQuad, scaleQuad, uprightQuad, warpCard, type Quad } from '../reader/detect';
import { normName, rankByText, readBand, type Candidate } from '../reader/identify';
import { tt } from '../i18n/t';

const OUT_W = 600;
const OUT_H = 840; // proporção 5:7 das cartas
const SCAN_W = 320; // largura da imagem reduzida usada para achar a carta
const SURE = 0.8; // semelhança do nome a partir da qual a carta é escolhida sozinha

interface Pick {
  kind: CardKind;
  uid: number;
  name: string;
  sub: string;
}

const ALL: Pick[] = [
  ...catalog.creatures.map((c) => ({ kind: 'creature' as const, uid: c.uid, name: c.name, sub: `${c.classtype} · ${c.set}` })),
  ...catalog.upgrades.map((u) => ({ kind: 'upgrade' as const, uid: u.uid, name: u.name, sub: `${SLOT_LABEL[u.upgrade] ?? u.upgrade} · ${u.set}` })),
];

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

type Src = HTMLCanvasElement;

function toCanvas(img: CanvasImageSource, w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(img, 0, 0, w, h);
  return c;
}

/** Acha a carta numa imagem grande, trabalhando numa cópia reduzida. */
function findQuad(src: Src) {
  const k = SCAN_W / src.width;
  const small = toCanvas(src, SCAN_W, Math.round(src.height * k));
  const id = small.getContext('2d')!.getImageData(0, 0, small.width, small.height);
  const det = detectCard(id.data, small.width, small.height);
  if (!det) return null;
  // Ajuste fino numa cópia de 960 px: acerta a borda da carta (e não a da capa plástica).
  const RW = Math.min(960, src.width);
  const kr = RW / src.width;
  const mid = toCanvas(src, RW, Math.round(src.height * kr));
  const mi = mid.getContext('2d')!.getImageData(0, 0, mid.width, mid.height);
  const fine = refineQuad(mi.data, mid.width, mid.height, scaleQuad(det.quad, kr / k), Math.round(RW * 0.04));
  return { quad: uprightQuad(scaleQuad(fine, 1 / kr)), score: det.score };
}

/** Quadrilátero padrão (imagem inteira com folga) quando a detecção falha. */
function fullQuad(src: Src): Quad {
  const m = 0.05;
  const w = src.width, h = src.height;
  return [
    { x: w * m, y: h * m },
    { x: w * (1 - m), y: h * m },
    { x: w * (1 - m), y: h * (1 - m) },
    { x: w * m, y: h * (1 - m) },
  ];
}

function cropCard(src: Src, quad: Quad) {
  const g = src.getContext('2d')!;
  const id = g.getImageData(0, 0, src.width, src.height);
  const out = document.createElement('canvas');
  out.width = OUT_W;
  out.height = OUT_H;
  out.getContext('2d')!.putImageData(warpCard(id, quad, OUT_W, OUT_H), 0, 0);
  return out;
}

const rot180 = (q: Quad): Quad => [q[2], q[3], q[0], q[1]];

export function CardReaderPage() {
  const [params, setParams] = useSearchParams();
  const { notify } = useStore();
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<Pick | null>(() => {
    const kind = params.get('tipo') as CardKind | null;
    const uid = Number(params.get('uid'));
    return ALL.find((p) => p.kind === kind && p.uid === uid) ?? null;
  });
  const lockedPick = useRef(!!pick); // carta escolhida pelo link: não troca pelo reconhecimento
  const [source, setSource] = useState<Src | null>(null);
  const [quad, setQuad] = useState<Quad | null>(null);
  const [found, setFound] = useState(false);
  const [cands, setCands] = useState<Candidate<Pick>[]>([]);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [autoSave, setAutoSave] = useState(true);
  const [adjust, setAdjust] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const keys = useImageKeys();
  const saved = useMemo(() => new Set(keys), [keys]);

  useEffect(() => {
    document.title = tt("Leitor de cartas · Attack Wing");
  }, []);

  const results = useMemo(() => {
    const n = norm(q.trim());
    if (!n) return [];
    return ALL.filter((p) => norm(p.name).includes(n)).slice(0, 12);
  }, [q]);

  const crop = useMemo(() => (source && quad ? cropCard(source, quad) : null), [source, quad]);

  const choose = (p: Pick) => {
    setPick(p);
    setQ('');
    setParams({ tipo: p.kind, uid: String(p.uid) }, { replace: true });
  };

  /** Lê o nome no topo da carta. Se não reconhecer, tenta a carta de cabeça para baixo e depois o texto todo. */
  const identify = useCallback(async (src: Src, qd: Quad) => {
    if (lockedPick.current) return null;
    setReading(true);
    setCands([]);
    try {
      // Lê a carta inteira: o nome muda de lugar entre criaturas e melhorias.
      // O tipo (ex.: Adult Green Dragon) desempata cartas de mesmo nome.
      const rank = async (c: HTMLCanvasElement) => {
        const text = await readBand(c, 0, 1);
        const t = normName(text);
        return rankByText(ALL, (p) => p.name, text, 12)
          .map((c) => ({ ...c, score: Math.min(1, c.score + (c.score > 0.7 && t.includes(normName(c.item.sub.split(' · ')[0])) ? 0.05 : 0)) }))
          .sort((x, y) => y.score - x.score)
          .slice(0, 6);
      };
      let best = await rank(cropCard(src, qd));
      let bestQuad = qd;
      if ((best[0]?.score ?? 0) < SURE) {
        const flipped = rot180(qd);
        const other = await rank(cropCard(src, flipped));
        if ((other[0]?.score ?? 0) > (best[0]?.score ?? 0)) { best = other; bestQuad = flipped; }
      }
      if (bestQuad !== qd) setQuad(bestQuad);
      setCands(best.filter((c) => c.score >= 0.65));
      const top = best[0];
      if (top && top.score >= SURE) {
        choose(top.item);
        const runnerUp = best.find((c) => c.item !== top.item)?.score ?? 0;
        return { pick: top.item, quad: bestQuad, score: top.score, margin: top.score - runnerUp };
      }
      return null;
    } catch {
      notify('error', tt("Não consegui carregar o leitor de texto. Escolha a carta pelo nome."));
      return null;
    } finally {
      setReading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const store = async (p: Pick, src: Src, qd: Quad) => {
    setSaving(true);
    const out = cropCard(src, qd);
    const blob: Blob | null = await new Promise((r) => out.toBlob(r, 'image/webp', 0.88));
    if (blob) {
      await putImage(imageKey(p.kind, p.uid), blob);
      notify('ok', tt("Foto de {0} salva. Ela aparece no construtor.", p.name));
    }
    setSaving(false);
    return !!blob;
  };

  const reset = () => {
    setSource(null);
    setQuad(null);
    setCands([]);
    setAdjust(false);
    if (!lockedPick.current) setPick(null);
  };

  /** Recebe uma imagem (da câmera ou de arquivo), acha a carta, recorta e identifica. */
  const ingest = async (src: Src, fromCam: boolean) => {
    const det = findQuad(src);
    const qd = det && det.score > 0.45 ? det.quad : fullQuad(src);
    setSource(src);
    setQuad(qd);
    setFound(!!det && det.score > 0.45);
    setAdjust(!det || det.score <= 0.45);
    const r = await identify(src, qd);
    const p = r?.pick ?? (lockedPick.current ? pick : null);
    if (fromCam && autoSave && p && (lockedPick.current || (r && r.score >= 0.85 && r.margin >= 0.04))) {
      if (await store(p, src, r?.quad ?? qd)) {
        if (lockedPick.current) { setCamOn(false); reset(); }
        else { reset(); setCamOn(true); } // próxima carta
      }
    }
  };

  const loadFile = async (file: File) => {
    if (!file.type.startsWith('image/')) return notify('error', tt("Escolha uma imagem."));
    const bmp = await createImageBitmap(file);
    const max = 2000;
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    setCamOn(false);
    ingest(toCanvas(bmp, Math.round(bmp.width * k), Math.round(bmp.height * k)), false);
  };

  const save = async () => {
    if (!pick || !source || !quad) return;
    if (await store(pick, source, quad)) reset();
  };

  return (
    <Shell>
      <div className="rd">
        <PageHead group="Consultar" title={tt("Leitor de cartas")}>
          
          {tt("Aponte a câmera para uma carta original. O leitor acha as bordas da carta, corrige a perspectiva, lê o nome para saber qual carta é e guarda a foto neste navegador. O construtor passa a mostrar a carta original no lugar da ficha desenhada.")}
        </PageHead>

        <div className="rd-work">
          <section className="rd-step rd-step-photo" aria-labelledby="rd-1">
            <h2 id="rd-1"><span>1</span>  {tt("A carta")}</h2>
            <div
              className={`rd-drop${source || camOn ? ' has-image' : ''}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files[0];
                if (f) loadFile(f);
              }}
            >
              {camOn && !source ? (
                <Camera onCapture={(c) => { setCamOn(false); ingest(c, true); }} onClose={() => setCamOn(false)} />
              ) : source && quad && crop ? (
                <>
                  {adjust ? (
                    <CornerEditor src={source} quad={quad} onChange={setQuad} />
                  ) : (
                    <CropView crop={crop} />
                  )}
                  <div className="rd-tools">
                    <button className="btn btn-secondary btn-sm" onClick={() => setAdjust((a) => !a)}>{adjust ? tt("Ver recorte") : tt("Ajustar cantos")}</button>
                    <button className="btn btn-secondary btn-sm" onClick={() => setQuad(rot180(quad))}>{tt("Girar 180°")}</button>
                    <button className="btn btn-text btn-sm" onClick={() => identify(source, quad)} disabled={reading}>{tt("Ler o nome de novo")}</button>
                    <button className="btn btn-text btn-sm" onClick={() => { reset(); setCamOn(true); }}>{tt("Outra foto")}</button>
                  </div>
                  <p className="rd-hint">
                    {found
                      ? tt("Bordas encontradas e perspectiva corrigida. Se o recorte pegou fundo ou cortou a carta, use Ajustar cantos.")
                      : tt("Não achei as bordas com segurança. Arraste os quatro cantos até os cantos da carta.")}
                  </p>
                </>
              ) : (
                <div className="rd-empty">
                  <button className="btn btn-primary" onClick={() => setCamOn(true)}>{tt("Abrir a câmera")}</button>
                  <button className="btn btn-secondary" onClick={() => fileRef.current?.click()}>{tt("Enviar uma imagem")}</button>
                  <p className="rd-hint">{tt("Coloque a carta sobre um fundo liso e de cor diferente da borda da carta, sem reflexo. A carta pode estar inclinada: o leitor endireita.")}</p>
                </div>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) loadFile(f);
                  e.target.value = '';
                }}
              />
            </div>
            <label className="rd-check">
              <input type="checkbox" checked={autoSave} onChange={(e) => setAutoSave(e.target.checked)} />
              
              {tt("Salvar sozinho quando reconhecer a carta pela câmera e voltar para a próxima")}
            </label>
          </section>

          <section className="rd-step" aria-labelledby="rd-2">
            <h2 id="rd-2"><span>2</span>  {tt("Qual carta")}</h2>
            {reading && <p className="rd-reading">{tt("Lendo o nome da carta…")}</p>}
            {pick ? (
              <div className="rd-picked">
                <div>
                  <strong>{pick.name}</strong>
                  <span>{pick.kind === 'creature' ? tt("Criatura") : tt("Melhoria")} · {pick.sub}</span>
                  {saved.has(imageKey(pick.kind, pick.uid)) && <span className="rd-has">{tt("Já tem foto; salvar de novo substitui.")}</span>}
                </div>
                <button className="btn btn-secondary btn-sm" onClick={() => { lockedPick.current = false; setPick(null); }}>{tt("Trocar")}</button>
              </div>
            ) : (
              <input className="rd-search" type="search" placeholder={tt("Nome da carta, ex.: Balagos, Fire Breath")} value={q} onChange={(e) => setQ(e.target.value)} />
            )}
            {!pick && results.length > 0 && <PickList items={results} saved={saved} onPick={choose} />}
            {cands.length > 0 && (
              <>
                <p className="rd-sub">{pick ? tt("Outras cartas com nome parecido") : tt("O leitor achou estas cartas; escolha a certa")}</p>
                <PickList items={cands.map((c) => c.item).filter((p) => p !== pick)} saved={saved} onPick={choose} scores={new Map(cands.map((c) => [c.item, c.score]))} />
              </>
            )}
          </section>

          <section className="rd-step" aria-labelledby="rd-3">
            <h2 id="rd-3"><span>3</span>  {tt("Salvar")}</h2>
            <button className="btn btn-primary btn-lg" disabled={!pick || !source || saving} onClick={save}>
              {saving ? tt("Salvando…") : pick ? tt("Salvar foto de {0}", pick.name) : tt("Falta a carta ou a foto")}
            </button>
            {pick && <PickedPreview pick={pick} />}
          </section>
        </div>

        <Gallery />
      </div>
    </Shell>
  );
}

function PickList({ items, saved, onPick, scores }: { items: Pick[]; saved: Set<string>; onPick: (p: Pick) => void; scores?: Map<Pick, number> }) {
  return (
    <ul className="rd-results">
      {items.map((p) => (
        <li key={`${p.kind}${p.uid}`}>
          <button onClick={() => onPick(p)}>
            <span className="rd-r-name">
              {p.name}
              {saved.has(imageKey(p.kind, p.uid)) && <span className="rd-dot" title={tt("Já tem foto")} />}
              {scores?.has(p) && <span className="rd-score">{Math.round(scores.get(p)! * 100)}%</span>}
            </span>
            <span className="rd-r-sub">{p.kind === 'creature' ? tt("Criatura") : tt("Melhoria")} · {p.sub}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function CropView({ crop }: { crop: HTMLCanvasElement }) {
  return (
    <canvas
      className="rd-crop"
      ref={(el) => {
        if (!el) return;
        el.width = crop.width;
        el.height = crop.height;
        el.getContext('2d')!.drawImage(crop, 0, 0);
      }}
    />
  );
}

/** Imagem inteira com os 4 cantos arrastáveis. */
function CornerEditor({ src, quad, onChange }: { src: Src; quad: Quad; onChange: (q: Quad) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(quad);
  const dragging = useRef<number | null>(null);
  useEffect(() => setLive(quad), [quad]);
  const maxW = 320, maxH = 440;
  const k = Math.min(maxW / src.width, maxH / src.height);
  const W = src.width * k, H = src.height * k;
  const toImg = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: Math.max(0, Math.min(src.width, (e.clientX - r.left) / k)), y: Math.max(0, Math.min(src.height, (e.clientY - r.top) / k)) };
  };
  return (
    <div
      ref={box}
      className="rd-corners"
      style={{ width: W, height: H }}
      onPointerMove={(e) => {
        if (dragging.current === null) return;
        const n = [...live] as Quad;
        n[dragging.current] = toImg(e);
        setLive(n);
      }}
      onPointerUp={() => { if (dragging.current !== null) onChange(live); dragging.current = null; }}
    >
      <canvas
        ref={(el) => {
          if (!el) return;
          el.width = Math.round(W);
          el.height = Math.round(H);
          el.getContext('2d')!.drawImage(src, 0, 0, el.width, el.height);
        }}
        style={{ width: W, height: H }}
      />
      <svg width={W} height={H}>
        <polygon points={live.map((p) => `${p.x * k},${p.y * k}`).join(' ')} />
      </svg>
      {live.map((p, i) => (
        <span
          key={i}
          className={`rd-handle${i === 0 ? ' is-top' : ''}`}
          style={{ left: p.x * k, top: p.y * k }}
          title={i === 0 ? tt("Canto superior esquerdo da carta") : undefined}
          onPointerDown={(e) => { (e.currentTarget.parentElement as HTMLElement).setPointerCapture(e.pointerId); dragging.current = i; }}
        />
      ))}
    </div>
  );
}

/** Câmera ao vivo: procura a carta a cada quadro e captura sozinha quando ela fica parada e bem enquadrada. */
function Camera({ onCapture, onClose }: { onCapture: (c: HTMLCanvasElement) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState(tt("Procurando a carta…"));
  const cb = useRef(onCapture);
  cb.current = onCapture;

  const grab = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    cb.current(toCanvas(v, v.videoWidth, v.videoHeight));
  };

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stop = false;
    let last: Quad | null = null;
    let steady = 0;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (stop) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
      } catch {
        setError(tt("Não consegui abrir a câmera. Confira a permissão do navegador ou envie uma imagem."));
        return;
      }
      const tick = () => {
        if (stop) return;
        const v = video.current, o = overlay.current;
        if (v && o && v.videoWidth) {
          const k = SCAN_W / v.videoWidth;
          const small = toCanvas(v, SCAN_W, Math.round(v.videoHeight * k));
          const id = small.getContext('2d')!.getImageData(0, 0, small.width, small.height);
          const det = detectCard(id.data, small.width, small.height);
          o.width = small.width;
          o.height = small.height;
          const g = o.getContext('2d')!;
          g.clearRect(0, 0, o.width, o.height);
          if (det && det.score > 0.7) {
            const moved = last ? Math.max(...det.quad.map((p, i) => Math.hypot(p.x - last![i].x, p.y - last![i].y))) : 99;
            steady = moved < small.width * 0.015 ? steady + 1 : 0;
            last = det.quad;
            g.strokeStyle = steady >= 2 ? '#4ade80' : '#facc15';
            g.lineWidth = 3;
            g.beginPath();
            det.quad.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
            g.closePath();
            g.stroke();
            setStatus(steady >= 2 ? tt("Segure firme…") : tt("Carta encontrada. Segure parado."));
            if (steady >= 5) {
              setStatus(tt("Capturando"));
              grab();
              return;
            }
          } else {
            steady = 0;
            last = null;
            setStatus(tt("Procurando a carta…"));
          }
        }
        timer = window.setTimeout(tick, 120);
      };
      tick();
    })();
    return () => {
      stop = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (error)
    return (
      <div className="rd-empty">
        <p>{error}</p>
        <button className="btn btn-secondary" onClick={onClose}>{tt("Voltar")}</button>
      </div>
    );
  return (
    <>
      <div className="rd-cam">
        <video ref={video} playsInline muted />
        <canvas ref={overlay} />
        <span className="rd-cam-status">{status}</span>
      </div>
      <div className="rd-tools">
        <button className="btn btn-primary btn-sm" onClick={grab}>{tt("Capturar agora")}</button>
        <button className="btn btn-text btn-sm" onClick={onClose}>{tt("Fechar a câmera")}</button>
      </div>
    </>
  );
}

function PickedPreview({ pick }: { pick: Pick }) {
  const url = useCardImage(pick.kind, pick.uid);
  if (!url) return null;
  return (
    <figure className="rd-current">
      <img src={url} alt={tt("Foto atual de {0}", pick.name)} />
      <figcaption>{tt("Foto salva agora")}</figcaption>
    </figure>
  );
}

function Thumb({ k }: { k: string }) {
  const [kind, uidS] = k.split(':') as [CardKind, string];
  const uid = Number(uidS);
  const url = useCardImage(kind, uid);
  const name = kind === 'creature' ? catalog.creatureByUid.get(uid)?.name : catalog.upgradeByUid.get(uid)?.name;
  return (
    <li>
      <Link to={`/card/${kind}/${uid}`}>{url ? <img src={url} alt={name ?? k} loading="lazy" /> : <span className="rd-thumb-empty" />}</Link>
      <span className="rd-thumb-name">{name ?? k}</span>
      <button className="text-btn" onClick={() => window.confirm(tt("Apagar a foto de {0}?", name)) && deleteImage(k)}>{tt("Apagar")}</button>
    </li>
  );
}

function Gallery() {
  const keys = useImageKeys();
  const { notify } = useStore();
  const importRef = useRef<HTMLInputElement>(null);
  const creatures = keys.filter((k) => k.startsWith('creature:')).length;

  const doExport = async () => {
    const blob = await exportPack();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = tt("attack-wing-cartas-{0}.json", new Date().toLocaleDateString(tt("sv-SE")));
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <section className="rd-gallery" aria-labelledby="rd-gal">
      <div className="rd-gal-head">
        <div>
          <h2 id="rd-gal">{tt("Cartas lidas")}</h2>
          <p>
            {keys.length}  {tt("de")} {catalog.creatures.length + catalog.upgrades.length}  {tt("cartas com foto:")} {creatures}  {tt("criaturas e")} {keys.length - creatures}  {tt("melhorias. As fotos ficam só neste navegador.")}
          </p>
        </div>
        <div className="rd-gal-actions">
          <button className="btn btn-secondary" onClick={doExport} disabled={!keys.length}>{tt("Exportar pacote")}</button>
          <button className="btn btn-secondary" onClick={() => importRef.current?.click()}>{tt("Importar pacote")}</button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                const n = await importPack(f);
                notify('ok', tt("{0} fotos de cartas importadas.", n));
              } catch (err) {
                notify('error', (err as Error).message);
              }
            }}
          />
        </div>
      </div>
      {keys.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">{tt("Nenhuma carta lida ainda")}</p>
          <p className="muted">{tt("São três passos: escolha a carta pelo nome, tire ou envie a foto e salve. Comece pelas criaturas que você mais usa, porque elas aparecem em destaque no construtor.")}</p>
          <div className="empty-actions">
            <button className="btn btn-primary" onClick={() => { const i = document.querySelector<HTMLInputElement>('.rd-search'); i?.scrollIntoView({ behavior: 'smooth', block: 'center' }); i?.focus(); }}>{tt("Escolher a primeira carta")}</button>
          </div>
        </div>
      ) : (
        <ul className="rd-thumbs">{keys.sort().map((k) => <Thumb key={k} k={k} />)}</ul>
      )}
      <p className="rd-note">{tt("Para levar as fotos a outro aparelho ou dividir com o grupo, exporte o pacote e importe no outro navegador. As imagens das cartas são da WizKids e da Wizards of the Coast; use as fotos para consulta pessoal.")}</p>
    </section>
  );
}
