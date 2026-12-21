// Tylko dev (?mock=1): fałszywe biegi do podglądu listy i pocztówki. Dane są wymyślone.
import type { Activity, Lap, RunStreams } from '../strava/api';
import { decodePolyline } from '../lib/polyline';

// Koder Google encoded polyline (odwrotność src/lib/polyline.ts).
function encodeValue(value: number): string {
  let n = value < 0 ? ~(value << 1) : value << 1;
  let out = '';
  while (n >= 0x20) {
    out += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
    n >>= 5;
  }
  return out + String.fromCharCode(n + 63);
}

export function encodePolyline(points: [number, number][]): string {
  let prevLat = 0;
  let prevLng = 0;
  let out = '';
  for (const [lat, lng] of points) {
    const latE5 = Math.round(lat * 1e5);
    const lngE5 = Math.round(lng * 1e5);
    out += encodeValue(latE5 - prevLat) + encodeValue(lngE5 - prevLng);
    prevLat = latE5;
    prevLng = lngE5;
  }
  return out;
}

// Kształty w przedziale [-1, 1] x [-1, 1]; t od 0 do 1.
const SHAPES = {
  loop: (t: number): [number, number] => [Math.cos(2 * Math.PI * t), Math.sin(2 * Math.PI * t)],
  eight: (t: number): [number, number] => [Math.sin(2 * Math.PI * t), Math.sin(4 * Math.PI * t) / 2],
  line: (t: number): [number, number] => [2 * t - 1, 0],
  zigzag: (t: number): [number, number] => [2 * t - 1, Math.abs(((t * 6) % 2) - 1) * 2 - 1],
};

const CENTER: [number, number] = [50.0647, 19.945];
const POINTS = 80;

function route(shape: keyof typeof SHAPES, center = CENTER, span = 1): string {
  const points = Array.from({ length: POINTS }, (_, i) => {
    const [x, y] = SHAPES[shape](i / (POINTS - 1));
    return [center[0] + y * 0.01 * span, center[1] + x * 0.015 * span] as [number, number];
  });
  return encodePolyline(points);
}

const RUNS: {
  name: string;
  shape: keyof typeof SHAPES;
  km: number;
  minutes: number;
  hr?: number;
  elev: number;
  cad?: number;
  date: string;
  center?: [number, number];
  type?: number; // workout_type: 1 zawody, 2 długi, 3 trening jakościowy
  sport?: string;
  trainer?: boolean; // bieżnia: bez GPS
  noRoute?: boolean;
  span?: number; // ile razy większa trasa niż zwykle (ok. 2 km)
}[] = [
  { name: 'Morning loop', shape: 'loop', km: 5.0, minutes: 27, hr: 152, elev: 32, cad: 86, date: '2026-11-10T07:12:00Z', type: 1 },
  { name: 'Intervals at the park', shape: 'zigzag', km: 8.2, minutes: 40, hr: 168, elev: 18, cad: 89, date: '2026-11-12T17:30:00Z', type: 3 },
  { name: 'Long run by the river', shape: 'line', km: 20.1, minutes: 120, hr: 141, elev: 64, cad: 84, date: '2026-11-14T09:00:00Z', type: 2 },
  { name: 'Lunch 🏃🏻‍♀️ figure eight', shape: 'eight', km: 3.1, minutes: 19, elev: 7, date: '2026-11-15T12:45:00Z' },
  { name: 'Hill repeats', shape: 'zigzag', km: 6.4, minutes: 38, hr: 161, elev: 240, cad: 85, date: '2026-11-16T18:05:00Z' },
  // W Tatrach (prawdziwe góry pod kafelkami terenu): rozpiętość wysokości ≥ 300 m włącza teren automatycznie.
  { name: 'Mountain loop', shape: 'loop', km: 9.4, minutes: 75, hr: 150, elev: 820, cad: 80, date: '2026-11-16T08:00:00Z', center: [49.232, 19.982], sport: 'TrailRun', type: 1 },
  { name: 'A very long title to check how the tile wraps onto two lines', shape: 'loop', km: 21.1, minutes: 115, hr: 158, elev: 41, cad: 87, date: '2026-11-17T06:50:00Z', type: 1 },
];

// Dodatkowe biegi do stronicowania i zaznaczania wielu (deterministyczne, starsze od powyższych, wokół Krakowa).
const NAMES = ['Easy run', 'Tempo run', 'Recovery jog', 'Park loop', 'Evening run', 'River run'];
const SHAPE_IDS = Object.keys(SHAPES) as (keyof typeof SHAPES)[];
const EXTRA: typeof RUNS = Array.from({ length: 33 }, (_, i) => {
  const km = 4 + ((i * 37) % 13);
  return {
    name: `${NAMES[i % NAMES.length]} ${i + 1}`,
    shape: SHAPE_IDS[i % SHAPE_IDS.length],
    km,
    minutes: Math.round((km * (280 + ((i * 53) % 100))) / 60),
    hr: i % 5 === 4 ? undefined : 135 + ((i * 7) % 30),
    elev: 10 + ((i * 29) % 90),
    cad: i % 5 === 4 ? undefined : 82 + (i % 8),
    date: new Date(Date.UTC(2026, 10, 9, 7) - (i + 1) * 2 * 86400000).toISOString().replace('.000', ''),
    // Tempo run = trening jakościowy; jeden bieg 10 km jako zawody (widać wariant 10K).
    type: i % NAMES.length === 1 ? 3 : i === 10 ? 1 : undefined,
    center: [CENTER[0] + (((i * 13) % 11) - 5) * 0.006, CENTER[1] + (((i * 17) % 11) - 5) * 0.009],
  };
});

// Biegi dopisane na końcu (bieżnia bez GPS, długa trasa), żeby nie przesuwać indeksów innych biegów w testach.
const APPENDED: typeof RUNS = [
  { name: 'Treadmill 10k', shape: 'loop', km: 10.0, minutes: 52, hr: 149, elev: 0, cad: 88, date: '2026-12-06T18:20:00Z', trainer: true, noRoute: true },
  // Rozpiętość ok. 9 km: mapa w małej skali, budynki najmniejsze (szczegóły w pobranych plikach).
  { name: 'Across the city', shape: 'line', km: 10.0, minutes: 55, hr: 151, elev: 40, cad: 86, date: '2026-12-08T07:30:00Z', span: 4.2 },
];

export function mockActivities(): Activity[] {
  return [...RUNS, ...EXTRA, ...APPENDED].map((r, i) => {
    const speed = (r.km * 1000) / (r.minutes * 60);
    return {
      id: 1000000001 + i,
      name: r.name,
      sport_type: r.sport ?? 'Run',
      workout_type: r.type ?? 0,
      distance: r.km * 1000,
      moving_time: r.minutes * 60,
      elapsed_time: r.minutes * 60 + 90,
      total_elevation_gain: r.elev,
      average_heartrate: r.hr,
      max_heartrate: r.hr && r.hr + 20,
      average_speed: speed,
      max_speed: speed * 1.3,
      average_cadence: r.cad,
      start_date_local: r.date,
      trainer: r.trainer,
      map: { summary_polyline: r.noRoute ? '' : route(r.shape, r.center, r.span) },
    };
  });
}

// Strona listy jak z API (z krótkim opóźnieniem, żeby było widać ładowanie).
export async function mockPage(page: number, perPage: number): Promise<{ runs: Activity[]; done: boolean }> {
  await new Promise((r) => setTimeout(r, 400));
  const all = mockActivities();
  return { runs: all.slice((page - 1) * perPage, page * perPage), done: page * perPage >= all.length };
}

function haversine([lat1, lng1]: [number, number], [lat2, lng2]: [number, number]): number {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

function mockIntervalLaps(): Lap[] {
  const lap = (moving_time: number, average_speed: number) => ({ moving_time, elapsed_time: moving_time, distance: moving_time * average_speed, average_speed });
  return [lap(600, 2.5), ...Array.from({ length: 15 }, () => [lap(45, 4.5), lap(15, 2.0)]).flat(), lap(300, 2.5)];
}

// Syntetyczne strumienie (deterministyczne): wzgórze z sinusa, wolniej i wyższe tętno pod górę.
export function mockStreams(activity: Activity): RunStreams {
  const latlng = decodePolyline(activity.map.summary_polyline);
  const n = latlng.length;
  const D = activity.distance;
  const cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + haversine(latlng[i - 1], latlng[i]));
  const total = cum[n - 1];
  // Zdegenerowana trasa (wszystkie punkty w jednym miejscu): dystans liniowo.
  const distance = cum.map((c, i) => (total > 0 ? (c / total) * D : (i / Math.max(1, n - 1)) * D));
  const halves = /hill repeats/i.test(activity.name) ? 6 : 1;
  const amp = /mountain/i.test(activity.name) ? 400 : 40;
  const altitude = distance.map((d) => 200 + amp * Math.sin((halves * Math.PI * d) / D));
  // Nachylenie z pochodnej sinusa i jego maksimum (do normalizacji tętna).
  const maxGrade = (amp * halves * Math.PI) / D;
  const grade = distance.map((d) => maxGrade * Math.cos((halves * Math.PI * d) / D));
  const time = distance.map((d) => (d / D) * activity.moving_time);
  const speed = D / activity.moving_time;
  const velocity = grade.map((g) => Math.max(0.5, speed * (1 - 3 * g)));
  const streams: RunStreams = { latlng, distance, time, altitude, velocity };
  const hr = activity.average_heartrate;
  if (hr) streams.heartrate = distance.map((d, i) => Math.round(hr + 25 * (grade[i] / maxGrade) + 10 * (d / D - 0.5)));
  // Okrążenia (jak ze Stravy) dla biegu interwałowego: rozgrzewka, 15 × 45 s / 15 s, wyciszenie.
  if (/intervals/i.test(activity.name)) streams.laps = mockIntervalLaps();
  const cad = activity.average_cadence;
  if (cad) streams.cadence = grade.map((g, i) => Math.round(cad + 3 * (g / maxGrade) + 2 * Math.sin(i / 7)));
  return streams;
}
