import { describe, expect, it } from 'vitest';
import { THEMES, type ThemeId } from '../postcard/themes';
import { genreDef } from '../world/genres';
import { SCIFI_VARIANTS } from '../world/scifi';
import { DEFAULT_ACCENT } from '../postcard/themes/neon';
import { contrast, hexToRgb, mix } from './color';
import { heatStops, PALETTES } from './heatScale';

const colorsOf = (t: (typeof THEMES)[ThemeId]) => ({ accent: t.render({}, { accent: DEFAULT_ACCENT }).route.stroke, background: t.style({ accent: DEFAULT_ACCENT }).background });
const styles = [
  ...(Object.keys(THEMES) as ThemeId[]).map((id) => [id, colorsOf(THEMES[id])] as const),
  ...SCIFI_VARIANTS.map(({ id }) => [`sci-fi ${id}`, colorsOf(genreDef('scifi', id).theme)] as const),
];

describe('skala heat z koloru stylu', () => {
  it.each(styles)('%s: im częściej, tym mocniej odstaje od mapy, a rzadkie trasy też widać', (_, map) => {
    const [r, g, b] = hexToRgb(map.background);
    const seen = heatStops('style', map).map((c) => contrast(c, map.background));
    // Na średnio jasnej mapie (Voxel) rzadka trasa odróżnia się odcieniem, nie jasnością.
    const [r2, g2, b2] = hexToRgb(heatStops('style', map)[0]);
    expect(seen[0] > 1.35 || Math.hypot(r - r2, g - g2, b - b2) > 150).toBe(true);
    expect(seen.at(-1)!).toBeGreaterThan(seen[0] * 1.3);
  });

  it('Map dim 0-70: w każdym stylu najczęstsze miejsca odstają najmocniej, rzadkie nie znikają', () => {
    const bad: string[] = [];
    for (const id of Object.keys(THEMES) as ThemeId[])
      for (let dim = 0; dim <= 70; dim += 5) {
        const map = colorsOf(THEMES[id]);
        const background = mix(map.background, '#000000', dim / 100);
        const stops = heatStops('style', { ...map, background });
        const [cool, hot] = [stops[0], stops.at(-1)!].map((c) => contrast(c, background));
        const [bg, first] = [hexToRgb(background), hexToRgb(stops[0])];
        const apart = Math.hypot(...bg.map((v, i) => v - first[i]));
        if (hot < cool * 1.3 || (cool < 1.35 && apart < 100)) bad.push(`${id} ${dim}%: ${cool.toFixed(2)} ${hot.toFixed(2)} ${apart.toFixed(0)} ${stops.join(' ')} na ${background}`);
      }
    expect(bad).toEqual([]);
  });

  it('Ocean zostaje niebieski', () => {
    for (const c of heatStops('style', colorsOf(THEMES.ocean))) {
      const [r, , b] = hexToRgb(c);
      expect(b).toBeGreaterThan(r);
    }
  });

  it('style bez koloru i brak mapy: ogień; Map dim odwraca skalę jasnej mapy', () => {
    const fire = PALETTES.fire.stops;
    expect(heatStops('style', colorsOf(THEMES.dark))).toEqual(fire);
    expect(heatStops('style', null)).toEqual(fire);
    const light = colorsOf(THEMES.light);
    expect(heatStops('style', light).at(-1)).toBe('#6b0a14');
    expect(heatStops('style', { ...light, background: '#494948' })).toEqual(fire);
  });
});
