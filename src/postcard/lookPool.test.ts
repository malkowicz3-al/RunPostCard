import { describe, expect, it } from 'vitest';
import { pickLook, poolFor } from './lookPool';

describe('pula wyglądów', () => {
  it('World jest w puli raz', () => {
    expect(poolFor(false).filter((look) => look === 'world')).toHaveLength(1);
  });
  it('zdjęcie bieżni tylko dla biegu na bieżni', () => {
    expect(poolFor(false).includes('gym')).toBe(false);
    expect(poolFor(true).includes('gym')).toBe(true);
  });
  it('wygląd bez mapy (poster) jest w puli', () => {
    expect(poolFor(false).includes('poster')).toBe(true);
  });
  it('ten sam seed zawsze daje ten sam wygląd', () => {
    expect(pickLook(42, false)).toEqual(pickLook(42, false));
  });
});
