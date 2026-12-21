import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { mockActivities } from '../dev/mockActivities';
import { DEFAULT_CROWD_LOOK, buildCrowd, groupActivity } from '../lib/crowd';
import { PALETTES } from '../lib/heatScale';
import { MAP_ATTRIBUTION } from '../lib/vectorMap';
import { Postcard } from './Postcard';
import { resolveLayout } from './slots';
import { THEMES, type ThemeId } from './themes';

const LAYERS = { water: 'M0 0L50 0L50 50Z', major: 'M0 100L500 100' };
const runs = mockActivities().slice(-7); // tydzień 14-20 XII: 6 tras i bieżnia
const activity = groupActivity(runs);
const crowd = buildCrowd(runs);
const base = { activity, crowd, background: 'map' as const, map: LAYERS, theme: 'dark' as const, layout: resolveLayout('bigPair') };
const render = (props: Partial<ComponentProps<typeof Postcard>> = {}) => renderToStaticMarkup(<Postcard {...base} {...props} />);
const dots = (svg: string) => (svg.match(/<circle/g) ?? []).length;
const look = (change: Partial<typeof DEFAULT_CROWD_LOOK>) => ({ ...DEFAULT_CROWD_LOOK, ...change });

describe('Postcard z wieloma biegami', () => {
  it('heat: kolory palety, sumy wszystkich biegów, podpis mapy, poprawne id we wszystkich motywach', () => {
    for (const theme of Object.keys(THEMES) as ThemeId[]) {
      const svg = render({ theme, glow: 50 });
      expect(svg).not.toContain('NaN');
      for (const [, ref] of svg.matchAll(/url\(#([\w-]+)\)/g)) expect(svg).toContain(`id="${ref}"`);
    }
    const svg = render();
    expect(svg).toContain(`stroke="${PALETTES.fire.stops[0]}"`);
    expect(svg).toContain(`stroke="${PALETTES.fire.stops.at(-1)}"`);
    expect(svg).toContain(MAP_ATTRIBUTION);
    expect(svg).toContain((activity.distance / 1000).toFixed(2));
    expect(dots(svg)).toBe(0);
  });

  it('na jasnej mapie najczęstsze miejsca są ciemne, po mocnym przyciemnieniu znów jasne', () => {
    const hot = PALETTES.fire.stops.at(-1)!;
    expect(render({ theme: 'light' })).toContain('stroke="#6b0a14"');
    expect(render({ theme: 'light' })).not.toContain(hot);
    expect(render({ theme: 'light', mapDim: 70 })).toContain(hot);
  });

  it('trasy tylko w części top, nigdy w mapie (base, map)', () => {
    const cold = PALETTES.fire.stops[0];
    expect(render({ part: 'top' })).toContain(cold);
    for (const part of ['base', 'map', 'overlay'] as const) expect(render({ part })).not.toContain(cold);
  });

  it('Per run: jeden kolor na bieg', () => {
    const svg = render({ crowdLook: look({ colors: 'run' }) });
    expect(new Set([...svg.matchAll(/stroke="(hsl\([^"]+\))"/g)].map(([, c]) => c)).size).toBe(6);
  });

  it('w trakcie kropka na każdej trasie; Real time kończy krótsze wcześniej', () => {
    for (const colors of ['heat', 'run'] as const) {
      expect(dots(render({ progress: 0.6, crowdLook: look({ colors }) }))).toBe(6);
      const real = dots(render({ progress: 0.6, crowdLook: look({ colors, timing: 'real' }) }));
      expect(real).toBeGreaterThan(0);
      expect(real).toBeLessThan(6);
    }
  });

  it('Fixed: pełne liczby od pierwszej klatki; Count up: od zera do sumy', () => {
    const total = (activity.distance / 1000).toFixed(2);
    expect(render({ progress: 0 })).toContain(total);
    const up = look({ numbers: 'up' });
    expect(render({ progress: 0, crowdLook: up })).not.toContain(total);
    expect(render({ progress: 0, crowdLook: up })).toContain('>0.00<');
    expect(render({ progress: 1, crowdLook: look({ numbers: 'up', timing: 'real' }) })).toContain(total);
  });

  it('grubość linii dzielona przez zoom', () => {
    const widths = (svg: string) => [...svg.matchAll(/stroke-width="([\d.]+)"/g)].map(([, w]) => Number(w));
    expect(widths(render({ part: 'top', camera: { zoom: 2, x: 0, y: 0 } }))[0]).toBeCloseTo(widths(render({ part: 'top' }))[0] / 2);
  });
});
