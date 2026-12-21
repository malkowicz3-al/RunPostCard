import type { Activity } from '../strava/api';

const DAY = 86400000;
const WEEK = 7 * DAY;

// Poniedziałek 00:00 do następnego poniedziałku (end już poza tygodniem). start_date_local ma sufiks Z, choć to czas
// lokalny, więc wszystko liczymy na polach UTC, bez stref i zmian czasu.
export type Range = { start: number; end: number };
export type Period = 'week' | 'month';

const mondayOf = (utc: number) => {
  const day = Math.floor(utc / DAY) * DAY;
  return day - ((new Date(day).getUTCDay() + 6) % 7) * DAY;
};
const thisMonday = (now: Date) => mondayOf(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

// offset: 0 = bieżący tydzień, -1 = poprzedni.
export function weekRange(now: Date, offset: number): Range {
  const start = thisMonday(now) + offset * WEEK;
  return { start, end: start + WEEK };
}

// offset jak w weekRange; Date.UTC sam przechodzi przez granicę roku.
export function monthRange(now: Date, offset: number): Range {
  const month = (o: number) => Date.UTC(now.getFullYear(), now.getMonth() + o, 1);
  return { start: month(offset), end: month(offset + 1) };
}

export const periodRange = (period: Period, now: Date, offset: number) => (period === 'month' ? monthRange : weekRange)(now, offset);

const time = (a: Activity) => Date.parse(a.start_date_local);

export const inRange = (a: Activity, { start, end }: Range) => time(a) >= start && time(a) < end;

// Tydzień albo miesiąc najnowszego biegu, najdalej bieżący (bieg z datą w przyszłości nie przesuwa go do przodu).
// Bez biegów: okres najstarszej wczytanej aktywności, bo we wszystkich późniejszych na pewno nie ma biegu.
export function latestPeriod(period: Period, runs: Activity[], now: Date, oldest = ''): number {
  const newest = Math.max(...(runs.length ? runs.map(time) : [Date.parse(oldest)]).filter(Number.isFinite));
  if (!Number.isFinite(newest)) return 0;
  const d = new Date(newest);
  const offset =
    period === 'month'
      ? (d.getUTCFullYear() - now.getFullYear()) * 12 + d.getUTCMonth() - now.getMonth()
      : (mondayOf(newest) - thisMonday(now)) / WEEK;
  return Math.min(0, offset);
}

// Lista ze Stravy idzie od najnowszych: okres jest pełny dopiero, gdy najstarsza wczytana aktywność (dowolny sport) jest od niego starsza.
export const reachesBack = (oldest: string | undefined, { start }: Range) => Date.parse(oldest ?? '') < start;

// Czy doczytać następną stronę listy, żeby okres był pełny. hasMore: false także po dojściu do limitu biegów.
export const needsPage = (s: { range?: Range; oldest?: string; hasMore: boolean; failed: boolean; loading: boolean }) =>
  !!s.range && !reachesBack(s.oldest, s.range) && s.hasMore && !s.failed && !s.loading;
