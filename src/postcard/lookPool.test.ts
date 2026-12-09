import { describe, expect, it } from 'vitest';
import { pickLook, poolFor } from './lookPool';

const july = new Date(2026, 6, 15);
const christmas = new Date(2026, 11, 24);

describe('pula wyglądów', () => {
  it('świąteczne światy tylko w sezonie', () => {
    const genresIn = (d: Date) => poolFor(d, false).flatMap((p) => (p.genre ? [p.genre] : []));
    expect(genresIn(july)).not.toContain('christmas');
    expect(genresIn(christmas)).toContain('christmas');
  });
  it('zdjęcie bieżni tylko dla biegu na bieżni', () => {
    expect(poolFor(july, false).some((p) => p.look === 'gym')).toBe(false);
    expect(poolFor(july, true).some((p) => p.look === 'gym')).toBe(true);
  });
  it('wygląd bez mapy (poster) jest w puli', () => {
    expect(poolFor(july, false).some((p) => p.look === 'poster')).toBe(true);
  });
  it('ten sam seed zawsze daje ten sam wygląd', () => {
    expect(pickLook(42, july, false)).toEqual(pickLook(42, july, false));
  });
});
