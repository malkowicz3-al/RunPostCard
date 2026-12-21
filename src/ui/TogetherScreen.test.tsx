import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { mockActivities } from '../dev/mockActivities';
import { monthRange, weekRange } from '../lib/week';

const seen = vi.hoisted(() => [] as unknown[]);
vi.mock('./useRunStreams', () => ({ useRunStreams: (a: unknown) => (seen.push(a), null) }));
const { TogetherScreen, weekLabel, monthLabel } = await import('./TogetherScreen');

const all = mockActivities().sort((a, b) => b.start_date_local.localeCompare(a.start_date_local));
const render = (props: Partial<Parameters<typeof TogetherScreen>[0]> = {}) =>
  renderToStaticMarkup(<TogetherScreen runs={all} oldest={(props.runs ?? all).at(-1)?.start_date_local} period="week" onBack={() => {}} {...props} />);
const disabled = (html: string, label: string) => new RegExp(`<button[^>]*aria-label="${label}"[^>]* disabled=""`).test(html);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 21, 12));
});
afterEach(() => vi.useRealTimers());

describe('Together', () => {
  it('pusty bieżący tydzień: otwiera poprzedni; Animated, km i czas, heat mapa, bez strumieni', () => {
    const html = render();
    expect(html).toContain('14–20 Dec');
    expect(html).toContain('Motion: Animated');
    expect(html).toContain('DISTANCE (KM)');
    expect(html).toContain('aria-label="Layout: Big pair"');
    for (const text of ['>Heat map<', 'Palette: Map style', 'Real time', 'Count up', 'Map dim']) expect(html).toContain(text);
    for (const text of ['>Route<', 'Film: ', 'View: 2D', 'Line: ']) expect(html).not.toContain(text);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((a) => a === null)).toBe(true);
    expect(disabled(html, 'Next week')).toBe(false);
  });

  it('tydzień wczytany do połowy: komunikat i zablokowane pobieranie', () => {
    const html = render({ runs: all.slice(0, 3), hasMore: true });
    expect(html).toContain('Loading runs…');
    expect(disabled(html, 'Previous week')).toBe(false);
    // Nic starszego nie ma: dalej w tył nie ma po co iść.
    const last = render({ runs: all.slice(0, 3) });
    expect(last).not.toContain('Loading runs…');
    expect(disabled(last, 'Previous week')).toBe(true);
  });

  it('jeden bieg, sama bieżnia i brak biegów nie wywracają ekranu', () => {
    const treadmill = all.find((r) => r.trainer)!;
    expect(render({ runs: [all[0]] })).toContain('Heat map');
    expect(render({ runs: [treadmill] })).not.toContain('Could not load the map');
    expect(render({ runs: [] })).toContain('No runs this week.');
  });

  it('ponad 50 biegów: 50 najnowszych i podpowiedź; dalekie poza mapą', () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ ...all[i % 10], id: i }));
    const html = render({ runs: many, period: undefined });
    expect(html).toContain('>50 runs<');
    expect(html).toContain('Only the 50 latest of 60 runs are included.');
    expect(render({ period: undefined })).toContain('1 run far away is not on the map.');
  });

  it('miesiąc: wszystkie biegi grudnia, etykieta i strzałki', () => {
    const html = render({ period: 'month' });
    expect(html).toContain('>December<');
    expect(html).toContain('>65.06<');
    expect(disabled(html, 'Next month')).toBe(true);
    expect(disabled(html, 'Previous month')).toBe(false);
    expect(render({ period: 'month', runs: [] })).toContain('No runs this month.');
    const now = new Date(2026, 11, 21);
    expect(monthLabel(monthRange(now, -12), now)).toBe('December 2025');
  });

  it('etykieta tygodnia: rok tylko, gdy inny niż bieżący', () => {
    const now = new Date(2026, 11, 21);
    expect(weekLabel(weekRange(now, 0), now)).toBe('21–27 Dec');
    expect(weekLabel(weekRange(new Date(2025, 5, 4), 0), now)).toBe('2–8 Jun 2025');
    expect(weekLabel(weekRange(new Date(2025, 11, 31), 0), now)).toBe('29 Dec 2025 – 4 Jan 2026');
  });
});
