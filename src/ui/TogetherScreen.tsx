import { useEffect, useMemo, useState } from 'react';
import type { Activity } from '../strava/api';
import { buildCrowd, groupActivity } from '../lib/crowd';
import { formatDateRange } from '../lib/format';
import { inRange, latestPeriod, needsPage, periodRange, reachesBack, type Period, type Range } from '../lib/week';
import { MAX_RUNS, MAX_TOGETHER } from './ActivityList';
import { PostcardScreen } from './PostcardScreen';

const iso = (t: number) => new Date(t).toISOString();

// Bieżący rok pomijamy: pasek na telefonie jest wąski.
export const weekLabel = ({ start, end }: Range, now: Date) => {
  const label = formatDateRange(iso(start), iso(end - 1));
  const year = ` ${now.getFullYear()}`;
  return label.endsWith(year) && !label.slice(0, -year.length).includes(' 20') ? label.slice(0, -year.length) : label;
};

export const monthLabel = ({ start }: Range, now: Date) =>
  new Date(start).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    month: 'long',
    year: new Date(start).getUTCFullYear() === now.getFullYear() ? undefined : 'numeric',
  });

// Together: heat mapa wielu biegów na zwykłym ekranie pocztówki. period: runs to cała lista, a pokazujemy jeden tydzień albo miesiąc.
export function TogetherScreen({
  runs,
  period,
  oldest,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onBack,
}: {
  runs: Activity[]; // od najnowszych
  period?: Period;
  oldest?: string; // data najstarszej wczytanej aktywności, także innej niż bieg
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => Promise<boolean>; // następna strona listy; false = błąd
  onBack: () => void;
}) {
  const [now] = useState(() => new Date());
  const [offset, setOffset] = useState(() => (period ? latestPeriod(period, runs, now, oldest) : 0));
  const [failed, setFailed] = useState(false);
  const range = useMemo(() => (period ? periodRange(period, now, offset) : undefined), [period, now, offset]);

  const complete = !range || reachesBack(oldest, range);
  const missing = !complete && hasMore;
  const load = needsPage({ range, oldest, hasMore, failed, loading: loadingMore });
  useEffect(() => {
    // Bez anulowania: loadingMore zmienia się w trakcie, a błąd musi zatrzymać kolejne próby.
    if (load) onLoadMore?.().then((ok) => !ok && setFailed(true));
    // runs: po każdej stronie lista jest nowa, więc brakujący okres doczytuje się dalej.
  }, [load, runs]);

  const { shown, found } = useMemo(() => {
    const all = range ? runs.filter((r) => inRange(r, range)) : runs;
    return { shown: [...all].sort((a, b) => b.start_date_local.localeCompare(a.start_date_local)).slice(0, MAX_TOGETHER), found: all.length };
  }, [runs, range]);
  // Po id, nie po tablicy: strona doczytana w tle nie resetuje kamery, mapy i gotowego pliku, gdy biegi są te same.
  const { activity, crowd } = useMemo(
    () => ({ activity: groupActivity(shown, range), crowd: buildCrowd(shown) }),
    [shown.map((r) => r.id).join(), range],
  );

  const hints = [
    found > MAX_TOGETHER && `Only the ${MAX_TOGETHER} latest of ${found} runs are included.`,
    // Lista urwana na limicie: najstarszy okres może nie mieć wszystkich biegów.
    !complete && !hasMore && runs.length >= MAX_RUNS && `Only your ${MAX_RUNS} latest runs are loaded, so this ${period} may be incomplete.`,
  ].filter(Boolean);
  const move = (by: number) => {
    setFailed(false);
    setOffset(offset + by);
  };

  return (
    <PostcardScreen
      activity={activity}
      group={{
        crowd,
        file: `runpostcard-together-${range ? iso(range.start).slice(0, period === 'month' ? 7 : 10) : activity.group!.count}`,
        ready: !missing && activity.group!.count > 0,
        nav: range && (
          <>
            <button className="text-button" aria-label={`Previous ${period}`} disabled={!complete && !hasMore} onClick={() => move(-1)}>
              ‹
            </button>
            <h1 className="run-title" aria-live="polite">
              {(period === 'month' ? monthLabel : weekLabel)(range, now)}
            </h1>
            <button className="text-button" aria-label={`Next ${period}`} disabled={offset >= 0} onClick={() => move(1)}>
              ›
            </button>
          </>
        ),
        note:
          missing && failed ? (
            <>
              Could not load older runs.
              <button className="toggle" onClick={() => setFailed(false)}>
                Try again
              </button>
            </>
          ) : missing ? (
            'Loading runs…'
          ) : activity.group!.count === 0 ? (
            `No runs this ${period ?? 'week'}.`
          ) : undefined,
        hint: hints.join(' ') || undefined,
      }}
      onBack={onBack}
      onSessionExpired={() => {}} // suma biegów nie pobiera strumieni
    />
  );
}
