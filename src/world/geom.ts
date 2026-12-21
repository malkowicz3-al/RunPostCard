import type { Pt } from './grid';

const BUCKET = 64;

function segDist(px: number, py: number, [ax, ay]: Pt, [bx, by]: Pt): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

// Jedna linia albo kilka osobnych (wiele tras naraz).
export const linesOf = (points: Pt[] | Pt[][]): Pt[][] => (typeof points[0]?.[0] === 'number' ? [points as Pt[]] : (points as Pt[][]));

// Indeks kubełkowy odcinków trasy poszerzonych o korytarz: nearRoute sprawdza tylko odcinki z kubełka punktu.
export function routeIndex(lines: Pt[][], corridor: number): (x: number, y: number) => boolean {
  const buckets = new Map<string, number[]>();
  const segs = lines.flatMap((points) => points.slice(1).map((b, i): [Pt, Pt] => [points[i], b]));
  for (let s = 0; s < segs.length; s++) {
    const [a, b] = segs[s];
    const bx0 = Math.floor((Math.min(a[0], b[0]) - corridor) / BUCKET);
    const bx1 = Math.floor((Math.max(a[0], b[0]) + corridor) / BUCKET);
    const by0 = Math.floor((Math.min(a[1], b[1]) - corridor) / BUCKET);
    const by1 = Math.floor((Math.max(a[1], b[1]) + corridor) / BUCKET);
    for (let bx = bx0; bx <= bx1; bx++)
      for (let by = by0; by <= by1; by++) {
        const key = `${bx}:${by}`;
        const list = buckets.get(key);
        if (list) list.push(s);
        else buckets.set(key, [s]);
      }
  }
  return (x, y) => {
    const list = buckets.get(`${Math.floor(x / BUCKET)}:${Math.floor(y / BUCKET)}`);
    return !!list?.some((s) => segDist(x, y, ...segs[s]) < corridor);
  };
}

// Linie i pierścienie warstwy z buildMapLayers ('M x yLx y…' sklejone, liczby ujemne i ułamkowe; Z poligonów pomijamy).
export function parseLines(d = ''): Pt[][] {
  return d
    .replace(/Z/g, '')
    .split('M')
    .filter(Boolean)
    .map((sub) => sub.split('L').map((p) => p.trim().split(/[ ,]+/).map(Number) as Pt));
}
