import { trimAt } from '../postcard/routeColor';
import { easeInOutCubic } from './animate';
import { CAMERA_CENTER, MAX_ZOOM, applyCamera, unapplyCamera, type Camera } from './camera';
import type { Rect } from './mapTiles';

// Film „Follow”: zbliżenie na start, kamera jedzie za biegaczem, oddalenie na całą trasę, dochodzą pozostałe dane.
// Długość rośnie z dystansem (decyzja właściciela): 3 s + 0,4 s na km, razem 5..15 s.
const S_PER_KM = 0.4;
const IN_S = 0.8;
const OUT_S = 1;
const END_S = 1;
const REVEAL_S = 0.5; // pozostałe dane pojawiają się na początku oddalenia, więc w całości widać je ok. 1,5 s
const OVERLAP_S = 0.5; // bieg zaczyna się jeszcze w zbliżeniu i kończy już w oddaleniu: więcej czasu na trasę
const RAMP = 0.15; // rozpęd i hamowanie biegacza (ułamek czasu biegu)
// Krótki film i długa linia na ekranie = mniejsze zbliżenie, żeby mapa nie uciekała szybciej niż MAX_SPEED (px/s płótna).
const MAX_SPEED = 1200;
const MIN_ZOOM = 1.7;
const FULL_ZOOM = 2.6;
const TRACK = 200; // punkty toru kamery
const SMOOTH = 8; // średnia z ±8 punktów toru (±4% trasy): kamera nie powtarza drgań GPS i ścina ostre zakręty

// Równe tempo z łagodnym początkiem i końcem (prędkość rośnie i maleje liniowo).
const cruise = (t: number) => {
  const v = 1 / (1 - RAMP);
  if (t < RAMP) return (v * t * t) / (2 * RAMP);
  if (t > 1 - RAMP) return 1 - (v * (1 - t) ** 2) / (2 * RAMP);
  return v * (t - RAMP / 2);
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// near: 0 = kadr końcowy, 1 = pełne zbliżenie; reveal: krycie pól innych niż to, które rośnie (followSlot).
export type Shot = { camera: Camera; progress: number; reveal: number; near: number };
export type FollowFilm = { seconds: number; zoom: number; final: Camera; area: Rect; shot: (t: number) => Shot };

export const followSeconds = (meters: number) => 3 + clamp((meters / 1000) * S_PER_KM, 2, 12);

// final: kadr wybrany przez użytkownika, od niego film się zaczyna i na nim kończy. area: wszystko, co kamera pokaże (jednostki płótna).
export function followFilm(points: [number, number][], final: Camera, meters: number): FollowFilm {
  const seconds = followSeconds(meters);
  const start = IN_S - OVERLAP_S;
  const run = seconds - END_S - OUT_S + OVERLAP_S - start;
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const zoom = clamp(final.zoom * 1.3, clamp((MAX_SPEED * run) / cum[cum.length - 1], MIN_ZOOM, FULL_ZOOM), MAX_ZOOM);
  const raw = Array.from({ length: TRACK + 1 }, (_, i) => trimAt(points, i / TRACK, cum).pts(points).at(-1)!);
  const track = raw.map((_, i): [number, number] => {
    const near = raw.slice(Math.max(0, i - SMOOTH), i + SMOOTH + 1);
    return [near.reduce((s, p) => s + p[0], 0) / near.length, near.reduce((s, p) => s + p[1], 0) / near.length];
  });
  const at = (p: number): [number, number] => {
    const i = Math.min(TRACK - 1, Math.floor(p * TRACK));
    const f = p * TRACK - i;
    return [track[i][0] + (track[i + 1][0] - track[i][0]) * f, track[i][1] + (track[i + 1][1] - track[i][1]) * f];
  };

  const shot = (t: number): Shot => {
    const s = clamp(t, 0, 1) * seconds;
    const k = easeInOutCubic(clamp(Math.min(s / IN_S, (seconds - END_S - s) / OUT_S), 0, 1));
    const progress = cruise(clamp((s - start) / run, 0, 1));
    const reveal = clamp((s - (seconds - END_S - OUT_S)) / REVEAL_S, 0, 1);
    if (k <= 0) return { camera: final, progress, reveal, near: 0 };
    // Biegacz płynnie dojeżdża na ekranie ze swojego miejsca w kadrze końcowym na środek; zoom rośnie wykładniczo (równe tempo dla oka).
    const target = at(progress);
    const from = applyCamera(final, target);
    const z = final.zoom * (zoom / final.zoom) ** k;
    const [px, py] = applyCamera({ ...final, zoom: z, x: 0, y: 0 }, target);
    const [cx, cy] = CAMERA_CENTER;
    return { camera: { ...final, zoom: z, x: from[0] + (cx - from[0]) * k - px, y: from[1] + (cy - from[1]) * k - py }, progress, reveal, near: k };
  };

  const area: Rect = [Infinity, Infinity, -Infinity, -Infinity];
  const frames = Math.ceil(seconds * 30);
  for (let i = 0; i <= frames; i++) {
    const { camera } = shot(i / frames);
    for (const corner of [[0, 0], [1080, 0], [0, 1920], [1080, 1920]] as [number, number][]) {
      const [x, y] = unapplyCamera(camera, corner);
      area[0] = Math.min(area[0], x);
      area[1] = Math.min(area[1], y);
      area[2] = Math.max(area[2], x);
      area[3] = Math.max(area[3], y);
    }
  }
  return { seconds, zoom, final, area: [Math.floor(area[0]) - 2, Math.floor(area[1]) - 2, Math.ceil(area[2]) + 2, Math.ceil(area[3]) + 2], shot };
}
