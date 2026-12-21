import { ramp } from '../postcard/routeColor';

type Pt = [number, number];

// Stałe do strojenia.
const CELL_M = 20; // komórka siatki; z sąsiednimi komórkami biegi do 20-40 m od siebie to to samo miejsce
const CELL_UNITS = 2; // na ogromnym obszarze komórka rośnie: co najmniej tyle jednostek płótna
const SPOT_CELLS = 6; // cieplejszy odcinek krótszy niż tyle komórek (120 m) to skrzyżowanie, nie wspólna trasa
const BLEND_CELLS = 8; // kolor przechodzi w następny na tylu komórkach (co najmniej 160 m) w każdą stronę, bez ostrych granic
export const MAX_LEVELS = 16;
const WARMTH = 0.7; // < 1: ulubione trasy są ciepłe mimo wspólnego startu, przez który przechodzi każdy bieg (1 = równo)

// Od rzadko do często bieganych; pełne nasycenie bez bieli i czerni, żeby było je widać na mapie.
export const PALETTES = {
  // Domyślna: jeden żar od ciemnego do jasnego, żeby kolory czytało się jako natężenie, a nie jako osobne biegi.
  heat: { label: 'Heat', stops: ['#a81c10', '#e0400f', '#ff7f1a', '#ffb62b', '#ffe45c'] },
  thermal: { label: 'Thermal', stops: ['#2f7bff', '#12b5c9', '#4cc552', '#ffc21f', '#ff7a1f', '#ff2d3f'] },
  magma: { label: 'Magma', stops: ['#8a4dff', '#d43bb0', '#ff4b5c', '#ff8a2b', '#ffc233'] },
  sunset: { label: 'Sunset', stops: ['#4f7cf0', '#9b62e0', '#ec5494', '#ff8f45'] },
  aurora: { label: 'Aurora', stops: ['#5a6bff', '#1f9fe0', '#17b89a', '#8bcf3a', '#ffcf33'] },
} satisfies Record<string, { label: string; stops: string[] }>;
// Na jasnej mapie jasny kolor ginie, więc żar idzie odwrotnie: im częściej, tym ciemniej.
const HEAT_ON_LIGHT = ['#ffa83a', '#ff7a1a', '#e8390f', '#b01212', '#6b0a14'];
export type PaletteId = keyof typeof PALETTES;

type Line = {
  n: number; // odcinki równej długości; próbka j leży na j/n długości trasy
  at: Pt[]; // n + 1 próbek
  mid: { s: number; p: Pt }[][]; // wierzchołki trasy wewnątrz odcinka j (s: ich położenie w odcinkach)
  cell: Int32Array; // komórka próbki
  seen: Int32Array; // komórki, w których bieg się liczy, każda raz, w kolejności dotarcia…
  when: Int32Array; // …i próbka, przy której dotarł
};
export type Heat = { lines: Line[]; cells: number; max: number; levels: number };

// Siatka w metrach nad wszystkimi trasami (punkty w jednostkach płótna, mpu: metry na jednostkę).
export function buildHeat(paths: Pt[][], mpu: number): Heat {
  const cell = Math.max(CELL_M, CELL_UNITS * mpu) / mpu;
  const ids = new Map<string, number>();
  const id = (cx: number, cy: number) => {
    const key = `${cx}:${cy}`;
    let v = ids.get(key);
    if (v === undefined) ids.set(key, (v = ids.size));
    return v;
  };
  const lines = paths.map((points): Line => {
    const cum = [0];
    for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    const total = cum[cum.length - 1];
    const n = Math.max(1, Math.ceil(total / (cell / 2)));
    const at: Pt[] = [];
    const mid: Line['mid'] = Array.from({ length: n }, () => []);
    for (let j = 0, i = 1; j <= n; j++) {
      const s = (total * j) / n;
      while (i < points.length - 1 && cum[i] < s) i++;
      const [a, b] = [points[i - 1], points[i]];
      const f = Math.min(1, Math.max(0, (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)));
      at.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    }
    for (let i = 1; i < points.length - 1; i++) {
      const s = (cum[i] / (total || 1)) * n;
      mid[Math.min(n - 1, Math.floor(s))].push({ s, p: points[i] });
    }
    const first = new Map<number, number>();
    const own = Int32Array.from(at, ([x, y], j) => {
      const cx = Math.floor(x / cell);
      const cy = Math.floor(y / cell);
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++) {
          const c = id(cx + dx, cy + dy);
          if (!first.has(c)) first.set(c, j);
        }
      return id(cx, cy);
    });
    return { n, at, mid, cell: own, seen: Int32Array.from(first.keys()), when: Int32Array.from(first.values()) };
  });
  const heat: Heat = { lines, cells: ids.size, max: 1, levels: 1 };
  const counts = countsAt(heat, lines.map(() => 1));
  for (const line of lines) for (const c of blend(line, counts, line.n - 1)) heat.max = Math.max(heat.max, c);
  heat.levels = heat.max > 1 ? MAX_LEVELS : 1;
  return heat;
}

// Ile biegów dotarło już do każdej komórki.
function countsAt({ lines, cells }: Heat, progress: number[]): Uint16Array {
  const counts = new Uint16Array(cells);
  lines.forEach(({ n, seen, when }, r) => {
    const head = progress[r] * n;
    for (let k = 0; k < seen.length && when[k] <= head; k++) counts[seen[k]]++;
  });
  return counts;
}

// Liczba biegów w próbkach 0..last bez wyskoków krótszych niż SPOT_CELLS (otwarcie: minimum, potem maksimum w oknie).
// Liczy też próbki przed czołem trasy, więc przy rosnących licznikach wynik nigdy nie maleje (kolory tylko cieplieją).
function smooth({ n, cell }: Line, counts: Uint16Array, last: number): Uint16Array {
  const h = SPOT_CELLS; // próbki co pół komórki, więc okno ±h ma SPOT_CELLS komórek
  const low = new Uint16Array(Math.min(n, last + h) + 1);
  for (let j = 0; j < low.length; j++) {
    let v = Infinity;
    for (let k = Math.max(0, j - h), e = Math.min(n, j + h); k <= e; k++) v = Math.min(v, counts[cell[k]]);
    low[j] = v;
  }
  const out = new Uint16Array(last + 1);
  for (let j = 0; j <= last; j++) {
    let v = 1;
    for (let k = Math.max(0, j - h), e = Math.min(low.length - 1, j + h); k <= e; k++) v = Math.max(v, low[k]);
    out[j] = v;
  }
  return out;
}

// Średnia w oknie ±BLEND_CELLS: też nigdy nie maleje, bo okno nie zależy od czoła trasy.
function blend(line: Line, counts: Uint16Array, last: number): Float32Array {
  const h = BLEND_CELLS * 2; // próbki co pół komórki
  const src = smooth(line, counts, Math.min(line.n, last + h));
  const sum = [0];
  for (const c of src) sum.push(sum[sum.length - 1] + c);
  return Float32Array.from({ length: last + 1 }, (_, j) => {
    const [a, b] = [Math.max(0, j - h), Math.min(src.length, j + h + 1)];
    return (sum[b] - sum[a]) / (b - a);
  });
}

const xy = ([x, y]: Pt) => `${x.toFixed(1)} ${y.toFixed(1)}`;

// Klatka: po jednej ścieżce na poziom (od najchłodniejszego, więc ciepłe rysuje się na wierzchu) i czoło każdej trasy.
// progress: ułamek przebiegniętej trasy każdego biegu.
export function heatFrame(heat: Heat, progress: number[]): { paths: string[]; heads: { at: Pt; level: number }[] } {
  const { lines, max, levels } = heat;
  const counts = countsAt(heat, progress);
  const levelOf = (c: number) => (max > 1 ? Math.round(((c - 1) / (max - 1)) * (levels - 1)) : 0);
  const out: string[][] = Array.from({ length: levels }, () => []);
  const heads = lines.map((line, r) => {
    const { n, at, mid } = line;
    const head = Math.min(1, Math.max(0, progress[r])) * n;
    const last = Math.min(n - 1, Math.floor(head));
    const smoothed = blend(line, counts, last);
    let level = levelOf(smoothed[0]);
    out[level].push(`M${xy(at[0])}`);
    for (let j = 0; j <= last; j++) {
      const next = levelOf(smoothed[j]);
      if (next !== level) {
        // Oba poziomy mają punkt zmiany, więc linia nie ma przerwy.
        out[level].push(`L${xy(at[j])}`);
        out[next].push(`M${xy(at[j])}`);
        level = next;
      }
      for (const { s, p } of mid[j]) if (s < head) out[level].push(`L${xy(p)}`);
    }
    const f = head - last;
    const end: Pt = [at[last][0] + (at[last + 1][0] - at[last][0]) * f, at[last][1] + (at[last + 1][1] - at[last][1]) * f];
    out[level].push(`L${xy(end)}`);
    return { at: end, level };
  });
  return { paths: out.map((parts) => parts.join('')), heads };
}

export const heatColor = (palette: PaletteId, level: number, levels: number, light = false) =>
  ramp(light && palette === 'heat' ? HEAT_ON_LIGHT : PALETTES[palette].stops, levels > 1 ? (level / (levels - 1)) ** WARMTH : 0);
