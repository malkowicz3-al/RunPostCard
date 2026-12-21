import type { GeoProjection } from 'd3-geo';
import type { Activity } from '../strava/api';
import { ROUTE_BOX } from '../postcard/Route';
import { buildHeat, type Heat } from './heat';
import type { PaletteId } from './heatScale';
import { metersPerUnit } from './mapTiles';
import { decodePolyline } from './polyline';
import { fitRoutes, type FittedRoute } from './routePath';
import type { Range } from './week';

export type CrowdLook = {
  colors: 'heat' | 'run';
  palette: PaletteId;
  timing: 'together' | 'real';
  numbers: 'fixed' | 'up'; // fixed: pełne sumy w każdej klatce
};
export const DEFAULT_CROWD_LOOK: CrowdLook = { colors: 'heat', palette: 'style', timing: 'together', numbers: 'fixed' };

type Pts = [number, number][];
export type Crowd = {
  // points: wszystkie trasy jedna za drugą, tylko do obrysu; do rysowania d albo paths (inaczej wyjdą fałszywe łączniki).
  fit: ({ projection: GeoProjection } & FittedRoute) | null;
  paths: Pts[];
  lines: { d: string; points: Pts; time: number }[];
  runs: { distance: number; time: number }[]; // wszystkie biegi, także bez trasy i dalekie
  maxTime: number;
  hidden: number; // biegi za daleko od reszty
  heat: Heat;
};

const FAR_SPAN_KM = 50;
const FAR_KM = FAR_SPAN_KM / 2;

// Układ geograficzny: gdy środki biegów rozciągają się na ponad 50 km, ukrywamy te dalej niż 25 km od mediany
// środków (jeden bieg w innym mieście zmniejszyłby resztę do kropek). Przybliżenie równoodległościowe wystarcza.
// Biegi bez trasy odpadają od razu i nie liczą się do hidden.
export function nearRuns(all: Activity[]): { kept: Activity[]; hidden: number } {
  const decoded = all.map((r) => ({ run: r, pts: decodePolyline(r.map.summary_polyline) })).filter(({ pts }) => pts.length > 1);
  const runs = decoded.map(({ run }) => run);
  if (runs.length === 0) return { kept: [], hidden: 0 };
  const centres = decoded.map(({ pts }) => pts.reduce(([la, lo], [a, b]) => [la + a / pts.length, lo + b / pts.length], [0, 0]));
  const median = (v: number[]) => {
    const s = [...v].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
  const mid = [median(centres.map(([la]) => la)), median(centres.map(([, lo]) => lo))];
  const km = ([la, lo]: number[], [la2, lo2]: number[]) =>
    Math.hypot((lo - lo2) * 111.32 * Math.cos((mid[0] * Math.PI) / 180), (la - la2) * 110.57);
  const lats = centres.map(([la]) => la);
  const lngs = centres.map(([, lo]) => lo);
  const span = km([Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]);
  if (span <= FAR_SPAN_KM) return { kept: runs, hidden: 0 };
  const kept = runs.filter((_, i) => km(centres[i], mid) <= FAR_KM);
  return kept.length ? { kept, hidden: runs.length - kept.length } : { kept: runs, hidden: 0 };
}

// Kolor biegu: złoty kąt odcieni, więc sąsiednie biegi się różnią, a kolor zależy tylko od pozycji.
export const runColor = (i: number) => `hsl(${Math.round((i * 137.508) % 360)}, 85%, 60%)`;

// Postęp biegu przy postępie animacji P: „real” = wspólny zegar (krótsze kończą wcześniej), „together” = meta razem.
export function runProgress(P: number, movingTime: number, maxTime: number, timing: CrowdLook['timing']): number {
  if (timing === 'together' || !(movingTime > 0)) return P;
  return Math.min(1, (P * maxTime) / movingTime);
}

// Jaka część sumy (km albo czasu) jest już przebiegnięta przy postępie P.
export function crowdShare({ runs, maxTime }: Crowd, P: number, timing: CrowdLook['timing'], by: 'distance' | 'time'): number {
  let done = 0;
  let total = 0;
  for (const r of runs) {
    done += r[by] * runProgress(P, r.time, maxTime, timing);
    total += r[by];
  }
  return total > 0 ? done / total : P;
}

// Wszystkie biegi jako jedna aktywność z sumami, więc dane, układy i eksport działają jak przy jednym biegu.
// range: zakres dat do pokazania (tydzień); bez niego od pierwszego do ostatniego biegu.
export function groupActivity(runs: Activity[], range?: Range): Activity {
  const sum = (f: (a: Activity) => number) => runs.reduce((s, a) => s + f(a), 0);
  // Średnia ważona czasem ruchu, tylko z biegów, które mają tę wartość.
  const mean = (f: (a: Activity) => number | undefined) => {
    const have = runs.filter((a) => f(a) && a.moving_time > 0);
    const time = have.reduce((s, a) => s + a.moving_time, 0);
    return time > 0 ? have.reduce((s, a) => s + f(a)! * a.moving_time, 0) / time : undefined;
  };
  const max = (f: (a: Activity) => number | undefined) => Math.max(0, ...runs.map((a) => f(a) ?? 0)) || undefined;
  const dates = runs.map((a) => a.start_date_local).sort();
  const distance = sum((a) => a.distance);
  const moving = sum((a) => a.moving_time);
  return {
    id: runs[0]?.id ?? 0,
    name: runs.length === 1 ? '1 run' : `${runs.length} runs`,
    sport_type: 'Run',
    distance,
    moving_time: moving,
    elapsed_time: sum((a) => a.elapsed_time ?? a.moving_time),
    total_elevation_gain: sum((a) => a.total_elevation_gain ?? 0),
    average_heartrate: mean((a) => a.average_heartrate),
    max_heartrate: max((a) => a.max_heartrate),
    average_speed: moving > 0 ? distance / moving : undefined,
    max_speed: max((a) => a.max_speed),
    average_cadence: mean((a) => a.average_cadence),
    start_date_local: range ? new Date(range.start).toISOString() : (dates[0] ?? ''),
    // Tylko miniatury w panelu; mapa i trasy biorą się z buildCrowd.
    map: { summary_polyline: nearRuns(runs).kept[0]?.map.summary_polyline ?? '' },
    group: {
      count: runs.length,
      longest: Math.max(0, ...runs.map((a) => a.distance)),
      end: range ? new Date(range.end - 1).toISOString() : (dates[dates.length - 1] ?? ''),
    },
  };
}

// Trasy wszystkich biegów w jednej projekcji.
export function buildCrowd(runs: Activity[]): Crowd {
  const { kept, hidden } = nearRuns(runs);
  const fitted = fitRoutes(kept.map((r) => r.map.summary_polyline), ROUTE_BOX);
  // Trasa w jednym punkcie jako jedyna daje nieskończoną skalę: wtedy jak bez trasy.
  const ok = fitted && Number.isFinite(fitted.projection.scale()) ? fitted : null;
  const lines = (ok?.routes ?? []).flatMap((r, i) => (r ? [{ d: r.d, points: r.points, time: kept[i].moving_time }] : []));
  const paths = lines.map((l) => l.points);
  const points = paths.flat();
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const least = (v: number[]) => v.reduce((m, n) => Math.min(m, n), Infinity);
  const most = (v: number[]) => v.reduce((m, n) => Math.max(m, n), -Infinity);
  return {
    fit: ok && { projection: ok.projection, d: lines.map((l) => l.d).join(''), points, bounds: [[least(xs), least(ys)], [most(xs), most(ys)]] },
    paths,
    lines,
    runs: runs.map((r) => ({ distance: r.distance, time: r.moving_time })),
    maxTime: Math.max(0, ...runs.map((r) => r.moving_time)),
    hidden,
    heat: buildHeat(paths, ok ? metersPerUnit(ok.projection) : 1),
  };
}
