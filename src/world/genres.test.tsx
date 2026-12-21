import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { hexToRgb } from '../lib/color';
import { FONTS } from '../lib/fonts';
import { BASE_KEYS, LINE_KEYS, MAP_KEYS } from '../lib/vectorMap';
import { GENRES, genreDef } from './genres';

const DETAIL_KEYS = MAP_KEYS.filter((k) => !BASE_KEYS.includes(k));

// Kontrast WCAG 2.x (1..21), jak w themes/index.test.tsx.
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = hexToRgb(hex).map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('GENRES', () => {
  it('pełna paleta, font z listy, bryły gatunku i kolory brył', () => {
    const { theme, accents } = GENRES.scifi;
    const style = theme.style();
    for (const key of MAP_KEYS) expect(style.colors[key], key).toMatch(/^#[0-9a-f]{6}$/);
    for (const key of LINE_KEYS) expect(style.widths[key], key).toBeGreaterThan(0);
    expect(FONTS[theme.font]).toBeDefined();
    expect(style.buildings3d).toBe('tower');
    for (const c of accents) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });

  const all = GENRES.scifi.variants.map((v) => ({ name: v.id, theme: genreDef('scifi', v.id).theme }));

  it('szczegóły mapy odcinają się od trasy (kontrast >= 2)', () => {
    for (const { name: id, theme } of all) {
      const route = theme.render({}).route.stroke!;
      for (const key of DETAIL_KEYS) expect(contrast(theme.style().colors[key], route), `${id}: ${key}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('id w defs i url(#…) z prefiksem world-<gatunek>-', () => {
    for (const { theme } of all) {
      const out = theme.render({ major: 'M0 0L10 10', mid: 'M0 5L10 5', water: 'M0 0L9 0L9 9Z', green: 'M0 0L9 0L9 9Z', building: 'M0 0L9 0L9 9Z' });
      const svg = renderToStaticMarkup(
        <svg>
          {out.scene}
          {out.overlay}
        </svg>,
      );
      const ids = [...svg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
      const refs = [...svg.matchAll(/url\(#([\w-]+)\)/g)].map((m) => m[1]);
      expect(ids.length).toBeGreaterThan(0);
      for (const ref of [...refs, out.route.filter!.slice(5, -1), ...(out.text.filter ? [out.text.filter.slice(5, -1)] : [])]) expect(ids).toContain(ref);
      for (const ref of [...ids, ...refs, out.route.filter!.slice(5, -1)]) expect(ref).toMatch(/^world-scifi-/);
    }
  });

  it('Sci-fi: 5 rodzajów rysunku po 4 style; żadnych wzorków na karcie (decyzja właściciela)', () => {
    const arts = GENRES.scifi.variants.flatMap((v) => v.art ?? []);
    expect(arts).toHaveLength(20);
    for (const a of new Set(arts)) expect(arts.filter((b) => b === a)).toHaveLength(4);
    for (const v of GENRES.scifi.variants.filter((v) => v.art)) {
      const out = genreDef('scifi', v.id).theme.render({ mid: 'M0 5L10 5', green: 'M0 0L9 0L9 9Z', building: 'M0 0L9 0L9 9Z' });
      expect(renderToStaticMarkup(<>{out.scene}{out.overlay}</>).match(/url\(#[\w-]+\)/g)!.filter((u) => !/lines|haze/.test(u))).toEqual([]);
    }
  });

  it('warianty Sci-fi: unikalne id, Violet bez obrotu, ta sama tożsamość', () => {
    const variants = GENRES.scifi.variants;
    expect(new Set(variants.map((v) => v.id)).size).toBe(variants.length);
    expect(variants[0]).toMatchObject({ id: 'violet', hue: 0 });
    expect(genreDef('scifi')).toBe(GENRES.scifi);
    expect(genreDef('scifi', 'violet')).toBe(GENRES.scifi);
    const crimson = genreDef('scifi', 'crimson');
    expect(genreDef('scifi', 'crimson')).toBe(crimson);
    expect(crimson.accents).not.toEqual(GENRES.scifi.accents);
    expect(crimson.theme.style().background).not.toBe(GENRES.scifi.theme.style().background);
    for (const v of variants) {
      for (const c of [v.swatch, v.route, ...genreDef('scifi', v.id).accents]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});
