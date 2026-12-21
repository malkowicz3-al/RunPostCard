import { describe, expect, it } from 'vitest';
import { buildHeat, heatColor, heatFrame, type Heat } from './heat';

// Płótno 1 jednostka = 5 m; punkty w metrach.
const MPU = 5;
const heatOf = (...lines: [number, number][][]) => buildHeat(lines.map((l) => l.map(([x, y]): [number, number] => [x / MPU, y / MPU])), MPU);
const at = (heat: Heat, p: number) => heatFrame(heat, heat.lines.map(() => p)).paths;
const length = (d: string) =>
  d.split('M').filter(Boolean).reduce((sum, sub) => {
    const pts = sub.split('L').map((q) => q.split(' ').map(Number));
    return sum + pts.slice(1).reduce((s, [x, y], i) => s + Math.hypot(x - pts[i][0], y - pts[i][1]), 0);
  }, 0) * MPU;
const straight = (y: number): [number, number][] => [[0, y], [2000, y]];

describe('heat mapa', () => {
  it('ta sama ulica z przesunięciem GPS 8 m to dwa biegi, ulica 100 m dalej już nie', () => {
    expect(heatOf(straight(0), straight(8)).max).toBe(2);
    expect(heatOf(straight(0), straight(100)).max).toBe(1);
  });

  it('jeden bieg liczy się w miejscu raz: tam i z powrotem, dwa okrążenia', () => {
    expect(heatOf([[0, 0], [1500, 0], [0, 3]]).max).toBe(1);
    const lap: [number, number][] = [[0, 0], [500, 0], [500, 500], [0, 500]];
    const heat = heatOf([...lap, ...lap, [0, 0]]);
    expect([heat.max, heat.levels]).toEqual([1, 1]);
    expect(at(heat, 1)).toHaveLength(1);
  });

  it('poprzeczna i skośna ulica nie robią jaskrawej kropki, wspólny odcinek zostaje', () => {
    expect(heatOf(straight(0), [[1000, -800], [1000, 800]]).max).toBe(1);
    expect(heatOf(straight(0), [[400, -600], [1600, 600]]).max).toBe(1);
    const shared = heatOf(straight(0), [[600, -800], [600, 0], [1100, 0], [1100, 800]]);
    expect(shared.max).toBe(2);
    // Kolor przechodzi płynnie: granicą wspólnego odcinka jest środek skali.
    const hot = length(at(shared, 1).slice(shared.levels / 2).join('')) / 2;
    expect(hot).toBeGreaterThan(450);
    expect(hot).toBeLessThan(650);
  });

  it('krótki wspólny odcinek też dostaje najgorętszy kolor, a kolor zmienia się stopniowo', () => {
    const heat = heatOf(straight(0), ...Array.from({ length: 5 }, (): [number, number][] => [[900, -800], [900, 0], [1080, 0], [1080, 800]]));
    const used = at(heat, 1).map(Boolean);
    expect(used.at(-1)).toBe(true);
    expect(used.filter(Boolean).length).toBeGreaterThan(8);
  });

  it('poziomy razem dają całą trasę bez dziur, w każdej klatce', () => {
    const heat = heatOf(straight(0), [[600, -800], [600, 0], [1100, 0], [1100, 800]], [[0, 5], [900, 5], [900, 700]]);
    const total = 2000 + 2100 + 1595;
    for (const p of [0.13, 0.5, 0.77, 1]) {
      const paths = at(heat, p);
      expect(paths.join('')).not.toContain('NaN');
      expect(length(paths.join(''))).toBeCloseTo(total * p, -0.5);
      // Każda zmiana poziomu zaczyna się tam, gdzie skończył się poprzedni: poza startami tras każde M jest też czyimś końcem.
      const subs = paths.flatMap((d) => d.split('M').filter(Boolean));
      const ends = new Set(subs.map((s) => s.split('L').at(-1)));
      expect(subs.filter((s) => !ends.has(s.split('L')[0]))).toHaveLength(3);
    }
  });

  it('w trakcie animacji miejsca tylko cieplieją', () => {
    const heat = heatOf(straight(0), [[2000, 4], [0, 4]], [[1000, -900], [1000, 0], [1900, 0]], [[1000, -900], [1000, 900]]);
    // Poziom w środku każdego kawałka 20 m pierwszej trasy.
    const levels = (p: number) => {
      const map = new Map<number, number>();
      heatFrame(heat, [p, p, p, p]).paths.forEach((d, level) => {
        for (const sub of d.split('M').filter(Boolean)) {
          const pts = sub.split('L').map((q) => q.split(' ').map((v) => Number(v) * MPU));
          for (let i = 1; i < pts.length; i++) {
            const [[ax, ay], [bx, by]] = [pts[i - 1], pts[i]];
            if (ay || by) continue; // tylko trasa na y = 0
            for (let x = 13; x < 2000; x += 20) if (x > Math.min(ax, bx) && x < Math.max(ax, bx)) map.set(x, Math.max(level, map.get(x) ?? 0));
          }
        }
      });
      return map;
    };
    let prev = levels(0);
    for (let p = 0.02; p <= 1.0001; p += 0.02) {
      const next = levels(Math.min(1, p));
      for (const [x, level] of prev) expect(next.get(x) ?? -1).toBeGreaterThanOrEqual(level);
      prev = next;
    }
    expect(Math.max(...prev.values())).toBe(heat.levels - 1);
  });

  it('gęste punkty GPS nie zmieniają wyniku; ten sam wynik za każdym razem', () => {
    const dense = Array.from({ length: 701 }, (_, i): [number, number] => [1000, -1050 + 3 * i]);
    expect(heatOf(straight(0), dense).max).toBe(1);
    const build = () => heatFrame(heatOf(straight(0), dense, straight(6)), [0.4, 0.6, 0.8]);
    expect(build()).toEqual(build());
  });

  it('bez biegów i start animacji; stała liczba poziomów', () => {
    expect(heatFrame(buildHeat([], 1), [])).toEqual({ paths: [''], heads: [] });
    const heat = heatOf(...Array.from({ length: 30 }, () => straight(0)));
    expect([heat.max, heat.levels]).toEqual([30, 16]);
    expect(at(heat, 0).join('')).not.toContain('NaN');
    expect(at(heat, 1).filter(Boolean)).toHaveLength(1);
    expect(heatColor('thermal', 11, 12)).toBe('#ff2d3f');
    expect(heatColor('thermal', 0, 1)).toBe('#2f7bff');
    // Najczęstsze miejsce: jasne na ciemnej mapie, ciemne na jasnej.
    expect([heatColor('heat', 15, 16), heatColor('heat', 15, 16, true)]).toEqual(['#ffe45c', '#6b0a14']);
    expect(heatColor('thermal', 15, 16, true)).toBe('#ff2d3f');
  });
});
