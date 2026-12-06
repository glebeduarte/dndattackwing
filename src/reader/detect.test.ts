import { describe, expect, it } from 'vitest';
import { detectCard } from './detect';

// Desenha uma carta 5:7 girada sobre fundo liso com ruído e confere os cantos achados.
function scene(w: number, h: number, cx: number, cy: number, cw: number, ang: number, cardColor: number[], bg: number[]) {
  const ch = cw * 1.4;
  const data = new Uint8ClampedArray(w * h * 4);
  const c = Math.cos(ang), s = Math.sin(ang);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 20;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x - cx, dy = y - cy;
      const u = dx * c + dy * s, v = -dx * s + dy * c;
      const inCard = Math.abs(u) < cw / 2 && Math.abs(v) < ch / 2;
      // miolo da carta com "arte" escura variando
      const art = inCard && Math.abs(u) < cw * 0.42 && Math.abs(v) < ch * 0.44;
      const col = inCard ? (art ? [40 + ((x * 3) % 90), 30, 60 + ((y * 5) % 80)] : cardColor) : bg;
      const i = (y * w + x) * 4;
      data[i] = col[0] + rnd(); data[i + 1] = col[1] + rnd(); data[i + 2] = col[2] + rnd(); data[i + 3] = 255;
    }
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
    const u = (a * cw) / 2, v = (b * ch) / 2;
    return { x: cx + u * c - v * s, y: cy + u * s + v * c };
  });
  return { data, corners };
}

describe('detectCard', () => {
  for (const [ang, card, bg] of [
    [0.2, [235, 230, 220], [90, 110, 90]],
    [-0.15, [30, 30, 35], [200, 200, 195]],
    [0, [240, 240, 240], [120, 80, 60]],
  ] as const) {
    it(`acha os cantos (giro ${ang})`, () => {
      const { data, corners } = scene(320, 240, 165, 118, 120, ang, [...card], [...bg]);
      const det = detectCard(data, 320, 240)!;
      expect(det).toBeTruthy();
      expect(det.score).toBeGreaterThan(0.7);
      for (const p of corners) {
        const d = Math.min(...det.quad.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
        expect(d).toBeLessThan(3);
      }
    });
  }
  it('não acha carta em fundo liso', () => {
    const { data } = scene(200, 150, -500, -500, 10, 0, [0, 0, 0], [128, 128, 128]);
    expect(detectCard(data, 200, 150)).toBeNull();
  });
});

import { nameInText, normName, rankByText } from './identify';
describe('identify', () => {
  it('casa nome com erro de OCR', () => {
    expect(nameInText('Balagos', normName('BALAG0S  ANCIENT RED'))).toBeGreaterThan(0.8);
    const r = rankByText(['Red Dragon', 'Balagos', 'Fire Breath'], (s) => s, '| BaIagos |');
    expect(r[0].item).toBe('Balagos');
  });
});
