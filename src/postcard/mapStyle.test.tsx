import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { contrast } from '../lib/color';
import { solidity } from '../world/scifi';
import { genreDef } from '../world/genres';
import { MapBackground } from './MapBackground';
import { buildingColor, lineScale } from './mapStyle';
import { THEMES, type ThemeId } from './themes';

describe('grubość linii wg skali mapy', () => {
  it('bez mpu i do 2,5 m/jedn. bez zmian, dalej maleje bez skoku', () => {
    expect([undefined, 0.5, 2.5].map(lineScale)).toEqual([1, 1, 1]);
    expect(lineScale(2.6)).toBeGreaterThan(0.95);
    expect(lineScale(10)).toBeGreaterThan(0.25);
    expect(lineScale(10)).toBeLessThan(0.3);
    expect(lineScale(20)).toBeLessThan(lineScale(10));
    expect([solidity(1), solidity(lineScale(10))]).toEqual([1, 0]);
  });

  it('MapBackground: ulice i kreski cieńsze tylko z mpu', () => {
    const style = THEMES.dark.style();
    const svg = (mpu?: number) => renderToStaticMarkup(<MapBackground layers={{ minor: 'M0 0L9 9', rail: 'M0 0L9 0', mpu }} style={style} />);
    expect(svg()).toContain('stroke-width="2"');
    expect(svg(10)).toContain(`stroke-width="${2 * lineScale(10)}"`);
    expect(svg(10)).not.toContain(`stroke-dasharray="${style.dashes!.rail}"`);
  });

  it('małe budynki odcinają się od tła w każdym motywie', () => {
    for (const id of Object.keys(THEMES) as ThemeId[]) {
      const style = THEMES[id].style();
      expect(contrast(buildingColor(style, lineScale(10)), style.background), id).toBeGreaterThanOrEqual(1.5);
      expect(buildingColor(style, 1), id).toBe(style.colors.building);
    }
  });

  it('Sci-fi na długiej trasie: budynek w pełnym kolorze akcentu bez obrysu', () => {
    const layers = { building: 'x', buildings: [{ ring: [[0, 0], [1, 0], [1, 1]] as [number, number][], h: 9, min: 0, accent: '#ff2e93' }] };
    const svg = (mpu?: number) => renderToStaticMarkup(<>{genreDef('scifi', 'hotpink').theme.floor!({ ...layers, mpu }, [0, 0, 9, 9])}</>);
    expect(svg(10)).toMatch(/stroke-width="0"[^>]* fill="#ff2e93"/);
    expect(svg()).not.toContain('fill="#ff2e93"');
  });
});
