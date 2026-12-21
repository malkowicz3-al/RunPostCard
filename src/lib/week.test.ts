import { describe, expect, it } from 'vitest';
import { mockActivities } from '../dev/mockActivities';
import { formatDateRange } from './format';
import { inRange, latestPeriod, monthRange, needsPage, reachesBack, weekRange } from './week';

const at = (start_date_local: string) => ({ ...mockActivities()[0], start_date_local });
const iso = (t: number) => new Date(t).toISOString();
const monday = new Date(2026, 11, 21, 9, 30); // poniedziałek, czas lokalny

describe('tydzień', () => {
  it('od poniedziałku do niedzieli włącznie, także gdy dziś jest poniedziałek albo niedziela', () => {
    expect(iso(weekRange(monday, 0).start)).toBe('2026-12-21T00:00:00.000Z');
    expect(weekRange(new Date(2026, 11, 20, 23, 59), 0)).toEqual(weekRange(monday, -1));
    const w = weekRange(monday, -1);
    const inside = (d: string) => inRange(at(d), w);
    expect(['2026-12-13T23:59:59Z', '2026-12-14T00:00:00Z', '2026-12-20T23:59:59Z', '2026-12-21T00:00:00Z'].map(inside)).toEqual([false, true, true, false]);
  });

  it('przełom roku', () => {
    const w = weekRange(new Date(2027, 0, 2), 0);
    expect([iso(w.start), iso(w.end)]).toEqual(['2026-12-28T00:00:00.000Z', '2027-01-04T00:00:00.000Z']);
    expect(formatDateRange(iso(w.start), iso(w.end - 1))).toBe('28 Dec 2026 – 3 Jan 2027');
  });

  it('pusty bieżący tydzień: najbliższy wcześniejszy z biegami; przyszłość i brak dat dają bieżący', () => {
    expect(latestPeriod('week', [at('2026-12-06T10:00:00Z'), at('2026-11-10T10:00:00Z')], monday)).toBe(-3);
    expect(latestPeriod('week', [at('2027-02-01T10:00:00Z')], monday)).toBe(0);
    expect(latestPeriod('week', [], monday)).toBe(0);
    // Pierwsza strona bez biegów: tydzień najstarszej aktywności; przy biegach jej data nie ma znaczenia.
    expect(latestPeriod('week', [], monday, '2026-12-06T10:00:00Z')).toBe(-3);
    expect(latestPeriod('week', [at('2026-12-15T10:00:00Z')], monday, '2026-11-01T10:00:00Z')).toBe(-1);
  });

  it('tydzień jest pełny dopiero, gdy najstarsza wczytana aktywność jest od niego starsza', () => {
    const w = weekRange(monday, -1);
    expect(['2026-12-15T10:00:00Z', '2026-12-14T00:00:00Z', undefined, '2026-12-13T23:59:59Z'].map((o) => reachesBack(o, w))).toEqual([false, false, false, true]);
  });

  it('następna strona tylko, gdy brakuje tygodnia, a lista ma dalszy ciąg, nic nie idzie i nie było błędu', () => {
    const s = { range: weekRange(monday, -1), oldest: '2026-12-15T10:00:00Z', hasMore: true, failed: false, loading: false };
    expect(needsPage(s)).toBe(true);
    expect(needsPage({ ...s, oldest: '2026-12-14T06:00:00Z' })).toBe(true); // kolejna strona dalej w tym tygodniu
    expect(needsPage({ ...s, oldest: '2026-12-13T06:00:00Z' })).toBe(false); // komplet
    expect(needsPage({ ...s, failed: true })).toBe(false);
    expect(needsPage({ ...s, hasMore: false })).toBe(false); // koniec listy albo limit biegów
    expect(needsPage({ ...s, loading: true })).toBe(false);
    expect(needsPage({ ...s, range: undefined })).toBe(false); // Select, All together
  });
});

describe('miesiąc', () => {
  it('od pierwszego do ostatniego dnia, także luty i przełom roku', () => {
    const days = (now: Date, offset: number) => {
      const { start, end } = monthRange(now, offset);
      return [iso(start).slice(0, 10), iso(end - 1).slice(0, 10)];
    };
    expect(days(monday, 0)).toEqual(['2026-12-01', '2026-12-31']);
    expect(days(monday, -10)).toEqual(['2026-02-01', '2026-02-28']);
    // 31. dnia krótszy poprzedni miesiąc nie jest przeskakiwany.
    expect(days(new Date(2027, 2, 31), -1)).toEqual(['2027-02-01', '2027-02-28']);
    expect(days(new Date(2027, 0, 1), -1)).toEqual(['2026-12-01', '2026-12-31']);
    const dec = monthRange(monday, 0);
    expect(['2026-11-30T23:59:59Z', '2026-12-01T00:00:00Z', '2026-12-31T23:59:59Z', '2027-01-01T00:00:00Z'].map((d) => inRange(at(d), dec))).toEqual([false, true, true, false]);
  });

  it('pusty bieżący miesiąc: najbliższy wcześniejszy z biegami', () => {
    expect(latestPeriod('month', [at('2026-12-01T00:10:00Z')], monday)).toBe(0);
    expect(latestPeriod('month', [at('2025-11-30T23:50:00Z')], monday)).toBe(-13);
    expect(latestPeriod('month', [at('2027-02-01T10:00:00Z')], monday)).toBe(0);
    expect(latestPeriod('month', [], monday, '2026-10-06T10:00:00Z')).toBe(-2);
  });
});

it('zakres dat bez powtórzeń', () => {
  expect(formatDateRange('2026-12-14T00:00:00Z', '2026-12-20T00:00:00Z')).toBe('14–20 Dec 2026');
  expect(formatDateRange('2026-11-30T00:00:00Z', '2026-12-06T00:00:00Z')).toBe('30 Nov – 6 Dec 2026');
  expect(formatDateRange('2026-12-14T00:00:00Z', '2026-12-14T09:00:00Z')).toBe('14 Dec 2026');
});
