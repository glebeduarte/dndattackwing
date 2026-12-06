// Detecção da carta numa foto e recorte com correção de perspectiva.
// Sem bibliotecas: reduz a imagem, separa a carta do fundo pela cor das bordas,
// pega a maior mancha, ajusta uma reta a cada lado (ignorando os cantos
// arredondados) e cruza as retas para achar os 4 cantos reais.

export type Pt = { x: number; y: number };
export type Quad = [Pt, Pt, Pt, Pt]; // sup-esq, sup-dir, inf-dir, inf-esq

export interface Detection {
  quad: Quad; // em pixels da imagem original
  score: number; // 0..1, quão retangular e proporcional é a forma achada
}

const CARD_RATIO = 7 / 5; // altura / largura

/** Procura a carta. `data` é RGBA de uma imagem w x h (de preferência já reduzida, ~320 px). */
export function detectCard(data: Uint8ClampedArray, w: number, h: number): Detection | null {
  const n = w * h;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) lum[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];

  // Cor do fundo: mediana dos pixels da moldura externa (4% de cada borda).
  const bw = Math.max(2, Math.round(Math.min(w, h) * 0.04));
  const rs: number[] = [], gs: number[] = [], bs: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x >= bw && x < w - bw && y >= bw && y < h - bw) continue;
      const i = (y * w + x) * 4;
      rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]);
    }
  const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1];
  const bg = [med(rs), med(gs), med(bs)];

  // Distância de cada pixel ao fundo + gradiente: carta = diferente do fundo.
  const diff = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const dr = data[i * 4] - bg[0], dg = data[i * 4 + 1] - bg[1], db = data[i * 4 + 2] - bg[2];
    diff[i] = Math.sqrt(dr * dr + dg * dg + db * db);
  }
  const thr = otsu(diff);
  let mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) mask[i] = diff[i] > Math.max(28, thr) ? 1 : 0;
  mask = close(mask, w, h, 2);

  const blob = largestBlob(mask, w, h);
  if (!blob || blob.size < n * 0.06) return null;
  const filled = fillHoles(blob.mask, w, h);

  // Contorno: pixels da mancha com vizinho fora.
  const edge: Pt[] = [];
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!filled[i]) continue;
      if (!filled[i - 1] || !filled[i + 1] || !filled[i - w] || !filled[i + w]) edge.push({ x, y });
    }
  if (edge.length < 40) return null;

  // Cantos iniciais pelos extremos de x+y e x-y.
  let tl = edge[0], tr = edge[0], br = edge[0], bl = edge[0];
  for (const p of edge) {
    if (p.x + p.y < tl.x + tl.y) tl = p;
    if (p.x + p.y > br.x + br.y) br = p;
    if (p.x - p.y > tr.x - tr.y) tr = p;
    if (p.x - p.y < bl.x - bl.y) bl = p;
  }
  let quad: Quad = [tl, tr, br, bl];

  // Refina: reta por mínimos quadrados em cada lado, usando só o miolo (sem os cantos arredondados).
  for (let pass = 0; pass < 2; pass++) {
    const lines = [0, 1, 2, 3].map((k) => {
      const a = quad[k], b = quad[(k + 1) % 4];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
      const pts = edge.filter((p) => {
        const t = (p.x - a.x) * ux + (p.y - a.y) * uy;
        const d = Math.abs((p.x - a.x) * uy - (p.y - a.y) * ux);
        return t > len * 0.15 && t < len * 0.85 && d < Math.max(4, len * 0.06);
      });
      return pts.length >= 6 ? fitLine(pts) : null;
    });
    if (lines.some((l) => !l)) break;
    const next = [0, 1, 2, 3].map((k) => intersect(lines[(k + 3) % 4]!, lines[k]!)) as (Pt | null)[];
    if (next.some((p) => !p)) break;
    quad = next as Quad;
  }

  const score = quadScore(quad, filled, w, h);
  return { quad, score };
}

function quadScore(q: Quad, mask: Uint8Array, w: number, h: number) {
  const side = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);
  const top = side(q[0], q[1]), right = side(q[1], q[2]), bottom = side(q[2], q[3]), left = side(q[3], q[0]);
  const wAvg = (top + bottom) / 2, hAvg = (left + right) / 2;
  const ratio = Math.max(wAvg, hAvg) / Math.min(wAvg, hAvg);
  const ratioOk = Math.max(0, 1 - Math.abs(ratio - CARD_RATIO) / 0.5);
  const parallel = Math.min(top, bottom) / Math.max(top, bottom) * (Math.min(left, right) / Math.max(left, right));
  // Fração da área do quadrilátero preenchida pela mancha.
  const area = Math.abs(polyArea(q));
  let inside = 0;
  for (let i = 0; i < mask.length; i++) inside += mask[i];
  const fill = area > 0 ? Math.min(inside / area, area / inside) : 0;
  const big = Math.min(1, area / (w * h * 0.15));
  return Math.max(0, Math.min(1, ratioOk * 0.35 + parallel * 0.25 + fill * 0.3 + big * 0.1));
}

function polyArea(q: Pt[]) {
  let s = 0;
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

type Line = { a: number; b: number; c: number }; // ax + by = c

function fitLine(pts: Pt[]): Line {
  let mx = 0, my = 0;
  for (const p of pts) { mx += p.x; my += p.y; }
  mx /= pts.length; my /= pts.length;
  let sxx = 0, sxy = 0, syy = 0;
  for (const p of pts) {
    const dx = p.x - mx, dy = p.y - my;
    sxx += dx * dx; sxy += dx * dy; syy += dy * dy;
  }
  // Direção principal (autovetor de maior autovalor); normal é perpendicular.
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const a = -Math.sin(th), b = Math.cos(th);
  return { a, b, c: a * mx + b * my };
}

function intersect(l1: Line, l2: Line): Pt | null {
  const det = l1.a * l2.b - l2.a * l1.b;
  if (Math.abs(det) < 1e-6) return null;
  return { x: (l1.c * l2.b - l2.c * l1.b) / det, y: (l1.a * l2.c - l2.a * l1.c) / det };
}

function otsu(v: Float32Array) {
  const hist = new Float64Array(256);
  for (let i = 0; i < v.length; i++) hist[Math.min(255, v[i] | 0)]++;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, thr = 0;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = v.length - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; thr = t; }
  }
  return thr;
}

function close(m: Uint8Array, w: number, h: number, r: number) {
  return erode(dilate(m, w, h, r), w, h, r);
}
function dilate(m: Uint8Array, w: number, h: number, r: number) {
  const o = new Uint8Array(m.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let dy = -r; dy <= r && !v; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          if (xx >= 0 && xx < w && m[yy * w + xx]) { v = 1; break; }
        }
      }
      o[y * w + x] = v;
    }
  return o;
}
function erode(m: Uint8Array, w: number, h: number, r: number) {
  const inv = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) inv[i] = m[i] ? 0 : 1;
  const d = dilate(inv, w, h, r);
  for (let i = 0; i < m.length; i++) d[i] = d[i] ? 0 : 1;
  return d;
}

function largestBlob(m: Uint8Array, w: number, h: number) {
  const lab = new Int32Array(m.length);
  let best = 0, bestSize = 0, id = 0;
  const stack: number[] = [];
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || lab[s]) continue;
    id++;
    let size = 0;
    stack.push(s);
    lab[s] = id;
    while (stack.length) {
      const i = stack.pop()!;
      size++;
      const x = i % w, y = (i / w) | 0;
      if (x > 0 && m[i - 1] && !lab[i - 1]) { lab[i - 1] = id; stack.push(i - 1); }
      if (x < w - 1 && m[i + 1] && !lab[i + 1]) { lab[i + 1] = id; stack.push(i + 1); }
      if (y > 0 && m[i - w] && !lab[i - w]) { lab[i - w] = id; stack.push(i - w); }
      if (y < h - 1 && m[i + w] && !lab[i + w]) { lab[i + w] = id; stack.push(i + w); }
    }
    if (size > bestSize) { bestSize = size; best = id; }
  }
  if (!best) return null;
  const mask = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) mask[i] = lab[i] === best ? 1 : 0;
  return { mask, size: bestSize };
}

/** Preenche buracos: tudo que não é alcançável do fundo pela borda vira carta. */
function fillHoles(m: Uint8Array, w: number, h: number) {
  const out = new Uint8Array(m.length).fill(1);
  const stack: number[] = [];
  const push = (i: number) => { if (!m[i] && out[i]) { out[i] = 0; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (y > 0) push(i - w);
    if (y < h - 1) push(i + w);
  }
  return out;
}

/** Ordena os cantos para que a carta saia em pé (lado menor em cima). */
export function uprightQuad(q: Quad): Quad {
  const top = Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y);
  const left = Math.hypot(q[3].x - q[0].x, q[3].y - q[0].y);
  // Carta deitada: o lado "de cima" é o maior. Gira a ordem um passo.
  return top > left ? [q[3], q[0], q[1], q[2]] : q;
}

/** Homografia que leva o retângulo de saída (0..W, 0..H) para o quadrilátero na imagem. */
function homography(q: Quad, W: number, H: number) {
  const src = [[0, 0], [W, 0], [W, H], [0, H]];
  const A: number[][] = [];
  const B: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const { x: u, y: v } = q[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v);
  }
  const h = solve(A, B);
  return [...h, 1];
}

function solve(A: number[][], b: number[]) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/**
 * Recorta a carta: mapeia o quadrilátero para um retângulo W x H.
 * `inset` corta uma fração de cada borda para não pegar fundo (a carta tem cantos arredondados).
 */
export function warpCard(
  src: { data: Uint8ClampedArray; width: number; height: number },
  q: Quad,
  W: number,
  H: number,
  inset = 0.004,
): ImageData {
  const hm = homography(q, W, H);
  const out = new ImageData(W, H);
  const { data, width: sw, height: sh } = src;
  const ix = W * inset, iy = H * inset;
  const kx = (W - 2 * ix) / W, ky = (H - 2 * iy) / H;
  for (let y = 0; y < H; y++) {
    const yy = iy + y * ky;
    for (let x = 0; x < W; x++) {
      const xx = ix + x * kx;
      const d = hm[6] * xx + hm[7] * yy + 1;
      const u = (hm[0] * xx + hm[1] * yy + hm[2]) / d;
      const v = (hm[3] * xx + hm[4] * yy + hm[5]) / d;
      const o = (y * W + x) * 4;
      const x0 = Math.floor(u), y0 = Math.floor(v);
      if (x0 < 0 || y0 < 0 || x0 >= sw - 1 || y0 >= sh - 1) {
        out.data[o] = out.data[o + 1] = out.data[o + 2] = 255;
        out.data[o + 3] = 255;
        continue;
      }
      const fx = u - x0, fy = v - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
      for (let c = 0; c < 3; c++) {
        const top = data[i00 + c] * (1 - fx) + data[i10 + c] * fx;
        const bot = data[i01 + c] * (1 - fx) + data[i11 + c] * fx;
        out.data[o + c] = top * (1 - fy) + bot * fy;
      }
      out.data[o + 3] = 255;
    }
  }
  return out;
}

export function scaleQuad(q: Quad, k: number): Quad {
  return q.map((p) => ({ x: p.x * k, y: p.y * k })) as Quad;
}
