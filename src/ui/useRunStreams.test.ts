import { expect, it, vi } from 'vitest';
import { mockActivities } from '../dev/mockActivities';

// Bez DOM efekty nie działają, więc hook woła się wprost z efektem uruchamianym od razu.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useState: (init: unknown) => [init, () => {}],
  useEffect: (effect: () => void) => void effect(),
}));
const fetchStreams = vi.hoisted(() => vi.fn(() => Promise.resolve(null)));
vi.mock('../strava/api', () => ({ fetchStreams, SessionExpiredError: class extends Error {} }));
vi.stubGlobal('location', { search: '' });
const { useRunStreams } = await import('./useRunStreams');

it('suma wielu biegów (null) nie pobiera strumieni, pojedynczy bieg tak', () => {
  useRunStreams(null, () => {});
  expect(fetchStreams).not.toHaveBeenCalled();
  useRunStreams(mockActivities()[0], () => {});
  expect(fetchStreams).toHaveBeenCalledTimes(1);
});
