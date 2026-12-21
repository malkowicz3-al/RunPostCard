import { RUN_TAGS, runKind } from './runType';

const pad = (n: number) => String(n).padStart(2, '0');

export const EMPTY = '–';

// Dystans w metrach -> km z dwoma miejscami po przecinku.
export function formatDistanceKm(meters: number): string {
  return (meters / 1000).toFixed(2);
}

// Sekundy -> m:ss, a od godziny h:mm:ss.
export function formatDuration(seconds: number): string {
  const total = Math.round(seconds);
  if (total < 3600) {
    return `${Math.floor(total / 60)}:${pad(total % 60)}`;
  }
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  return `${h}:${pad(m)}:${pad(total % 60)}`;
}

// Tempo min/km; zaokrąglamy łączny wynik w sekundach, żeby nie wyszło "5:60".
export function formatPace(meters: number, seconds: number): string {
  if (!(meters > 0) || !(seconds > 0)) return EMPTY;
  const total = Math.round((seconds * 1000) / meters);
  return `${Math.floor(total / 60)}:${pad(total % 60)}`;
}

// Data z start_date_local: Strava podaje czas lokalny z sufiksem Z, więc nie przeliczamy strefy.
export function formatDate(iso: string): string {
  if (Number.isNaN(Date.parse(iso))) return EMPTY;
  return new Date(iso).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

// Zakres dat bez powtórzeń: 14–20 Dec 2026, 28 Nov – 4 Dec 2026, 28 Dec 2026 – 3 Jan 2027.
export function formatDateRange(from: string, to: string): string {
  const [a, b] = [formatDate(from), formatDate(to)];
  if (a === b || a === EMPTY || b === EMPTY) return a;
  const [d, m, y] = a.split(' ');
  const [, m2, y2] = b.split(' ');
  return y !== y2 ? `${a} – ${b}` : m !== m2 ? `${d} ${m} – ${b}` : `${d}–${b}`;
}

export function formatHeartRate(bpm: number | undefined): string {
  return bpm ? String(Math.round(bpm)) : EMPTY;
}

const ok = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

export function formatElapsed(seconds: number | undefined): string {
  return ok(seconds) && seconds > 0 ? formatDuration(seconds) : EMPTY;
}

// Przewyższenie 0 m (bieżnia, płasko) jest prawdziwą wartością, więc go nie ukrywamy.
export function formatElevation(meters: number | undefined): string {
  return ok(meters) && meters >= 0 ? String(Math.round(meters)) : EMPTY;
}

export function formatSpeedKmh(mps: number | undefined): string {
  return ok(mps) && mps > 0 ? (mps * 3.6).toFixed(1) : EMPTY;
}

// Strava podaje kadencję biegu na jedną nogę; kroki obu nóg to ×2.
export function formatCadence(cadence: number | undefined): string {
  return ok(cadence) && cadence > 0 ? String(Math.round(cadence * 2)) : EMPTY;
}

// Godzina startu z start_date_local, bez przeliczania strefy (jak formatDate).
export function formatTime(iso: string): string {
  if (Number.isNaN(Date.parse(iso))) return EMPTY;
  return new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' });
}

const NAME_MAX = 28;

// Liczymy znaki jako punkty kodowe, żeby nie przeciąć emoji w połowie.
export function formatName(name: string): string {
  const chars = Array.from(name.trim());
  if (chars.length === 0) return EMPTY;
  return chars.length > NAME_MAX ? chars.slice(0, NAME_MAX - 1).join('').trimEnd() + '…' : chars.join('');
}

// Postoje: czas całkowity minus czas w ruchu; bez czasu całkowitego myślnik.
export function formatStopped(moving: number, elapsed: number | undefined): string {
  return ok(elapsed) && elapsed > 0 ? formatDuration(Math.max(0, elapsed - moving)) : EMPTY;
}

// Przewyższenie na km (m/km).
export function formatElevPerKm(gain: number | undefined, meters: number): string {
  return ok(gain) && gain >= 0 && meters > 0 ? (gain / (meters / 1000)).toFixed(1) : EMPTY;
}

// Kroki obu nóg w czasie ruchu z kadencji jednej nogi (jak formatCadence: ×2); przybliżenie ze średniej.
export function formatSteps(cadence: number | undefined, moving: number): string {
  return ok(cadence) && cadence > 0 && moving > 0 ? Math.round((cadence * 2 * moving) / 60).toLocaleString('en-US') : EMPTY;
}

// Dzień tygodnia z start_date_local, bez przeliczania strefy (jak formatDate).
export function formatWeekday(iso: string): string {
  if (Number.isNaN(Date.parse(iso))) return EMPTY;
  return new Date(iso).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'long' });
}

export const formatRunType = (workoutType: number | null | undefined) => RUN_TAGS[runKind(workoutType)];
