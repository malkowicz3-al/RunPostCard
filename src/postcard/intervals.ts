import type { Lap, RunStreams } from '../strava/api';

// Odcinek treningu: okrążenie ze Stravy albo przedział wykryty z prędkości (gdy okrążeń brak).
export type Seg = { moving_time: number; average_speed: number };
export type Workout = { kind: 'intervals' | 'tempo'; work: Seg[]; rest: Seg[] };

const MIN_REP = 15; // s, krótsze odcinki nie są powtórzeniem
const TEMPO_MIN = 300; // s, ciągła praca, od której to tempówka
export const medianOf = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)] ?? 0;
};

// Rozgrzewka i wyciszenie: wolne odcinki z początku i końca (poniżej środka zakresu prędkości biegu).
// Interwały: co najmniej 3 bloki pracy (każdy ≥ 15 s), prędkość pracy wyraźnie wyższa niż odpoczynku.
// Tempo: jeden ciągły, równy odcinek ≥ 5 min, wyraźnie szybszy od rozgrzewki.
export function classify(segs: Seg[]): Workout | null {
  if (segs.length < 3) return null;
  const v = segs.map((s) => s.average_speed);
  const mid = (Math.max(...v) + Math.min(...v)) / 2;
  let a = 0;
  let b = segs.length;
  while (a < b && segs[a].average_speed < mid) a++;
  while (b > a && segs[b - 1].average_speed < mid) b--;
  const core = segs.slice(a, b);
  if (core.length < 1) return null;
  const warm = segs.slice(0, a);
  const hi = Math.max(...core.map((s) => s.average_speed));
  const lo = Math.min(...core.map((s) => s.average_speed));
  if (hi >= lo * 1.2) {
    const thr = (hi + lo) / 2;
    const fast = core.filter((s) => s.average_speed >= thr);
    // Rozgrzewka i wyciszenie potrafią być szybsze od progu (np. 1 km po 3,6 m/s): powtórzenie ma czas zbliżony do typowego.
    const typical = medianOf(fast.map((s) => s.moving_time));
    const work = fast.filter((s) => s.moving_time >= MIN_REP && s.moving_time >= typical / 3 && s.moving_time <= typical * 3);
    if (work.length >= 3) {
      const first = core.indexOf(work[0]);
      const last = core.indexOf(work[work.length - 1]);
      return { kind: 'intervals', work, rest: core.slice(first, last + 1).filter((s) => !work.includes(s)) };
    }
  }
  const total = core.reduce((t, s) => t + s.moving_time, 0);
  const warmSpeed = warm.length ? warm.reduce((t, s) => t + s.average_speed * s.moving_time, 0) / warm.reduce((t, s) => t + s.moving_time, 0) : 0;
  const coreSpeed = core.reduce((t, s) => t + s.average_speed * s.moving_time, 0) / total;
  if (total >= TEMPO_MIN && hi <= lo * 1.1 && warm.length && coreSpeed >= warmSpeed * 1.1) {
    return { kind: 'tempo', work: core, rest: [] };
  }
  return null;
}

// Bez okrążeń: odcinki z prędkości strumienia, próg w połowie między 10. a 90. percentylem tego biegu.
export function segmentsFromStream(s: RunStreams): Seg[] {
  const t = s.time;
  const v = s.velocity;
  if (!t || !v || v.length < 3) return [];
  const sorted = [...v].sort((x, y) => x - y);
  const thr = (sorted[Math.floor(sorted.length * 0.1)] + sorted[Math.floor(sorted.length * 0.9)]) / 2;
  const segs: Seg[] = [];
  let start = 0;
  for (let i = 1; i <= v.length; i++) {
    if (i === v.length || v[i] >= thr !== v[start] >= thr) {
      const n = i - start;
      const dur = t[i - 1] - t[start] || n;
      const avg = v.slice(start, i).reduce((x, y) => x + y, 0) / n;
      segs.push({ moving_time: dur, average_speed: avg });
      start = i;
    }
  }
  return segs.filter((x) => x.moving_time >= 5); // krótsze to szum GPS, nie odcinek
}

// Najpierw okrążenia, gdy nie układają się we wzorzec, wykrywanie z prędkości.
export function workoutOf(s: RunStreams): Workout | null {
  const fromLaps = s.laps && s.laps.length ? classify(s.laps.map((l: Lap) => ({ moving_time: l.moving_time, average_speed: l.average_speed }))) : null;
  return fromLaps ?? classify(segmentsFromStream(s));
}

