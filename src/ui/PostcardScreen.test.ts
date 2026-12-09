import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockActivities } from '../dev/mockActivities';
import { initialLook, shouldOpenSlot } from './PostcardScreen';

describe('shouldOpenSlot', () => {
  const down = { x: 100, y: 100 };
  const base = { down, multiTouch: false, keyboard: false };
  it('dotknięcie otwiera, przeciągnięcie > 6 px nie', () => {
    expect(shouldOpenSlot({ ...base, up: { x: 104, y: 103 } })).toBe(true);
    expect(shouldOpenSlot({ ...base, up: { x: 110, y: 100 } })).toBe(false);
  });
  it('szczypanie albo brak wciśnięcia nie otwiera', () => {
    expect(shouldOpenSlot({ ...base, up: down, multiTouch: true })).toBe(false);
    expect(shouldOpenSlot({ ...base, down: null, up: down })).toBe(false);
  });
  it('klawiatura zawsze otwiera', () => {
    expect(shouldOpenSlot({ down: null, up: { x: 0, y: 0 }, multiTouch: false, keyboard: true })).toBe(true);
  });
});


describe('initialLook', () => {
  const run = mockActivities()[0];
  afterEach(() => vi.unstubAllGlobals());
  it('bez trasy gradient, bo mapy nie ma z czego zrobić', () => {
    expect(initialLook({ ...run, map: { ...run.map, summary_polyline: '' } })).toBe('gradient');
  });
  it('bieg na bieżni bez trasy: zdjęcie bieżni zamiast gradientu', () => {
    const treadmill = mockActivities().find((a) => a.trainer)!;
    expect(initialLook(treadmill)).toBe('gym');
  });
  it('wygląd z puli jest stały dla tego samego biegu', () => {
    expect(initialLook(run)).toBe(initialLook(run));
  });
  it('Shuffle (inny seed) daje różne wyglądy', () => {
    const looks = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((n) => initialLook(run, n)));
    expect(looks.size).toBeGreaterThan(1);
  });
});
