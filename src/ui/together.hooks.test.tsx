import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import { mockActivities } from '../dev/mockActivities';
import type { Activity } from '../strava/api';

// Bez DOM, jak w useRunStreams.test: komponent woła się wprost, a hooki pamiętają stan między wywołaniami.
const h = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: unknown[]; cleanup?: unknown };
  let slots: Slot[] = [];
  let at = 0;
  let dirty = false;
  let queue: (() => void)[] = [];
  const same = (a?: unknown[], b?: unknown[]) => !!a && !!b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const slot = (init: () => unknown) => (slots[at++] ??= { value: init() });
  const call = (v: unknown, ...args: unknown[]) => (typeof v === 'function' ? v(...args) : v);
  const useMemo = (make: () => unknown, deps: unknown[]) => {
    const s = slot(() => undefined);
    if (!same(s.deps, deps)) Object.assign(s, { value: make(), deps });
    return s.value;
  };
  return {
    hooks: {
      useState: (init: unknown) => {
        const s = slot(() => call(init));
        const set = (v: unknown) => {
          const next = call(v, s.value);
          if (!Object.is(next, s.value)) dirty = true;
          s.value = next;
        };
        return [s.value, set];
      },
      useRef: (init: unknown) => slot(() => ({ current: init })).value,
      useMemo,
      useCallback: (fn: unknown, deps: unknown[]) => useMemo(() => fn, deps),
      useDeferredValue: (v: unknown) => v,
      useEffect: (effect: () => unknown, deps: unknown[]) => {
        const s = slot(() => undefined);
        if (same(s.deps, deps)) return;
        s.deps = deps;
        queue.push(() => {
          call(s.cleanup);
          s.cleanup = effect();
        });
      },
    },
    reset: () => void (slots = []),
    // Render z efektami, powtarzany, dopóki stan się zmienia.
    render: <T,>(component: () => T): T => {
      for (let i = 0; i < 20; i++) {
        at = 0;
        dirty = false;
        const out = component();
        const effects = queue;
        queue = [];
        effects.forEach((e) => e());
        if (!dirty) return out;
      }
      throw new Error('render bez końca');
    },
  };
});
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), ...h.hooks }));
const loadMapLayers = vi.hoisted(() => vi.fn());
vi.mock('../lib/vectorMap', async (original) => ({ ...(await original<typeof import('../lib/vectorMap')>()), loadMapLayers }));
vi.mock('../lib/fonts', async (original) => ({ ...(await original<typeof import('../lib/fonts')>()), loadFontCss: async () => '' }));
const { TogetherScreen } = await import('./TogetherScreen');
const { PostcardScreen } = await import('./PostcardScreen');
const { useMapLayers } = await import('./useMapLayers');
const { buildCrowd, groupActivity } = await import('../lib/crowd');
const { fitRoute } = await import('../lib/routePath');
const { ROUTE_BOX } = await import('../postcard/Route');
const { POSTCARD_DETAILED } = await import('../lib/vectorMap');
const { DEFAULT_FONT } = await import('../lib/fonts');

const [sample, other] = mockActivities();
const run = (id: number, start_date_local: string): Activity => ({ ...sample, id, start_date_local });
const tick = () => new Promise((r) => setTimeout(r));

beforeEach(() => {
  h.reset();
  loadMapLayers.mockReset();
  vi.setSystemTime(new Date(2026, 11, 21, 12));
});
afterEach(() => vi.useRealTimers());

const together = (props: Partial<Parameters<typeof TogetherScreen>[0]>) =>
  (h.render(() => TogetherScreen({ runs: [], period: 'week', onBack: () => {}, ...props })) as ReactElement<Parameters<typeof PostcardScreen>[0]>).props;

it('strona doczytana w tle bez nowych biegów tygodnia nie tworzy nowej sumy; nowy bieg tak', () => {
  const runs = [run(1, '2026-12-16T08:00:00Z'), run(2, '2026-12-15T08:00:00Z')];
  const oldest = '2026-12-01T08:00:00Z';
  const first = together({ runs, oldest });
  const next = together({ runs: [...runs, run(3, '2026-11-20T08:00:00Z')], oldest: '2026-11-20T08:00:00Z' });
  expect(next.activity).toBe(first.activity);
  expect(next.group!.crowd).toBe(first.group!.crowd);
  const added = together({ runs: [run(4, '2026-12-17T08:00:00Z'), ...runs], oldest });
  expect(added.activity.group!.count).toBe(3);
  expect(added.group!.crowd).not.toBe(first.group!.crowd);
});

it('doczytuje do aktywności starszej niż tydzień, bez biegu w tle, a po błędzie czeka na Try again', async () => {
  const runs = [run(1, '2026-12-16T08:00:00Z')];
  const onLoadMore = vi.fn(async () => true);
  const base = { runs, hasMore: true, onLoadMore };
  expect(together({ ...base, oldest: '2026-12-15T08:00:00Z' }).group!.ready).toBe(false);
  together({ ...base, oldest: '2026-12-15T08:00:00Z', loadingMore: true });
  expect(onLoadMore).toHaveBeenCalledTimes(1);
  // Druga strona: same rowery, dalej ten sam tydzień.
  onLoadMore.mockResolvedValue(false);
  together({ ...base, runs: [...runs], oldest: '2026-12-14T08:00:00Z' });
  expect(onLoadMore).toHaveBeenCalledTimes(2);
  together({ ...base, oldest: '2026-12-14T08:00:00Z', loadingMore: true });
  await tick();
  together({ ...base, oldest: '2026-12-14T08:00:00Z' });
  expect(onLoadMore).toHaveBeenCalledTimes(2);
  // Rower sprzed tygodnia wystarcza, starszy bieg nie jest potrzebny.
  expect(together({ ...base, oldest: '2026-12-13T08:00:00Z' }).group!.ready).toBe(true);
  expect(onLoadMore).toHaveBeenCalledTimes(2);
});

it('pierwsza strona bez biegów: jedno doczytanie i tydzień najstarszej aktywności', () => {
  const onLoadMore = vi.fn(async () => true);
  const base = { hasMore: true, onLoadMore };
  together({ ...base, oldest: '2026-11-25T08:00:00Z' });
  const after = together({ ...base, runs: [run(1, '2026-11-24T08:00:00Z')], oldest: '2026-11-10T08:00:00Z' });
  expect(after.activity.group!.count).toBe(1);
  expect(onLoadMore).toHaveBeenCalledTimes(1);
});

it('useMapLayers pomija warstwy innej projekcji', async () => {
  const [a, b] = [sample, other].map((r) => fitRoute(r.map.summary_polyline, ROUTE_BOX)!.projection);
  const size: [number, number] = [1080, 1920];
  const layers = (projection: typeof a) => h.render(() => useMapLayers(projection, size, POSTCARD_DETAILED, true));
  const [la, lb] = [{ water: 'a' }, { water: 'b' }];
  loadMapLayers.mockResolvedValueOnce(la).mockResolvedValueOnce(lb);
  // Pierwszy render po zmianie ma jeszcze stan starej projekcji.
  layers(a);
  await tick();
  expect(layers(a).layers).toBe(la);
  expect(layers(b)).toEqual({ failed: false, loading: true });
  await tick();
  expect(layers(b).layers).toBe(lb);
});

// Właściwości elementu z podanym polem, z drzewa zwróconego przez ekran (dzieci nie są renderowane).
function find(node: ReactNode, key: string): Record<string, unknown> | undefined {
  if (Array.isArray(node)) return node.reduce((hit, n) => hit ?? find(n, key), undefined);
  const props = (node as ReactElement<Record<string, unknown>> | null)?.props;
  return props && (key in props ? props : find(props.children as ReactNode, key));
}
const failedText = (tree: ReactNode) => JSON.stringify(tree, (k, v) => (k === '_owner' || k === '_store' ? undefined : v)).includes('Could not load the map.');

it('błąd mapy w jednym tygodniu: następny ma znowu motyw i font, bez komunikatu', async () => {
  const week = (r: Activity) => ({ activity: groupActivity([r]), group: { crowd: buildCrowd([r]), file: 'x', ready: true } });
  const [w1, w2] = [week(sample), week(other)];
  const screen = (w: typeof w1) => h.render(() => PostcardScreen({ ...w, onBack: () => {}, onSessionExpired: () => {} }));
  loadMapLayers.mockResolvedValueOnce({});
  let tree = screen(w1);
  (find(tree, 'onLook')!.onLook as (l: string) => void)('neon');
  tree = screen(w1);
  const font = find(tree, 'onFont')!.font;
  expect(font).not.toBe(DEFAULT_FONT);

  loadMapLayers.mockRejectedValueOnce(new Error('offline'));
  screen(w2);
  await tick();
  tree = screen(w2);
  expect([find(tree, 'onLook')!.look, find(tree, 'onFont')!.font, failedText(tree)]).toEqual(['gradient', DEFAULT_FONT, true]);

  loadMapLayers.mockResolvedValueOnce({});
  screen(w1);
  await tick();
  tree = screen(w1);
  expect([find(tree, 'onLook')!.look, find(tree, 'onFont')!.font, failedText(tree)]).toEqual(['neon', font, false]);
});

it('jeden bieg po błędzie mapy: następny ma swój wygląd domyślny, komunikat zostaje', async () => {
  const screen = (activity: Activity) => h.render(() => PostcardScreen({ activity, onBack: () => {}, onSessionExpired: () => {} }));
  vi.stubGlobal('location', { search: '?mock=1' });
  loadMapLayers.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({});
  screen(sample);
  await tick();
  expect(find(screen(sample), 'onLook')!.look).toBe('gradient');
  screen(other);
  await tick();
  const tree = screen(other);
  expect(find(tree, 'onLook')!.look).not.toBe('gradient');
  expect(failedText(tree)).toBe(true);
  vi.unstubAllGlobals();
});
