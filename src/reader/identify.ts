// Identificação da carta pelo nome: OCR (tesseract.js, carregado só quando o leitor usa)
// e comparação aproximada com os nomes do catálogo.

export interface Candidate<T> {
  item: T;
  score: number; // 0..1
}

export const normName = (s: string) =>
  s.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]/g, '');

function lev(a: string, b: string) {
  const m = a.length, n = b.length;
  let prev = new Array(n + 1), cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}

/** Semelhança do nome com o melhor trecho do texto lido (0..1). */
export function nameInText(name: string, text: string) {
  const n = normName(name);
  if (n.length < 3 || !text) return 0;
  if (text.includes(n)) return 1;
  let best = Infinity;
  for (let len = Math.max(1, n.length - 2); len <= n.length + 2; len++)
    for (let i = 0; i + len <= text.length; i++) {
      const d = lev(n, text.slice(i, i + len));
      if (d < best) best = d;
      if (!best) return 1;
    }
  return Math.max(0, 1 - best / n.length);
}

/** Ordena o catálogo pela semelhança com o texto. Nomes longos ganham um pouco (são mais específicos). */
export function rankByText<T>(items: T[], nameOf: (t: T) => string, text: string, limit = 6): Candidate<T>[] {
  const t = normName(text);
  const scored = items.map((item) => {
    const s = nameInText(nameOf(item), t);
    const len = normName(nameOf(item)).length;
    return { item, score: s, adj: s + Math.min(len, 20) * 0.002 };
  });
  scored.sort((a, b) => b.adj - a.adj);
  return scored.slice(0, limit).map(({ item, score }) => ({ item, score }));
}

type Worker = { recognize: (img: HTMLCanvasElement) => Promise<{ data: { text: string; confidence: number } }> };
let workerP: Promise<Worker> | null = null;

/** Cria o leitor de texto uma vez e reaproveita. */
export function ocrWorker(): Promise<Worker> {
  if (!workerP) {
    workerP = import('tesseract.js').then(async (T) => {
      const w = await T.createWorker('eng');
      return w as unknown as Worker;
    });
    workerP.catch(() => (workerP = null));
  }
  return workerP;
}

/** Lê o texto de uma faixa da carta recortada (frações da altura), ampliada e em tons de cinza. */
export async function readBand(card: HTMLCanvasElement, from: number, to: number) {
  const w = await ocrWorker();
  const c = document.createElement('canvas');
  const sy = Math.round(card.height * from), sh = Math.round(card.height * (to - from));
  const k = card.height * (to - from) > 500 ? 1.4 : 2;
  c.width = card.width * k;
  c.height = sh * k;
  const g = c.getContext('2d')!;
  g.filter = 'grayscale(1) contrast(1.4)';
  g.drawImage(card, 0, sy, card.width, sh, 0, 0, c.width, c.height);
  const r = await w.recognize(c);
  return r.data.text;
}
