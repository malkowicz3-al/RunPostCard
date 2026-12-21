import { describe, expect, it } from 'vitest';
import { CAMERA_CENTER, DEFAULT_CAMERA, applyCamera, unapplyCamera, type Camera } from './camera';
import { followFilm, followSeconds } from './follow';

const LOOP = Array.from({ length: 80 }, (_, i): [number, number] => [540 + 450 * Math.cos(i / 12.57), 720 + 300 * Math.sin(i / 12.57)]);

describe('followFilm', () => {
  it('czas proporcjonalny do dystansu, z granicami', () => {
    expect(followSeconds(5000)).toBeCloseTo(5);
    expect(followSeconds(10000)).toBeCloseTo(7);
    expect(followSeconds(21097)).toBeCloseTo(11.4, 1);
    expect(followSeconds(42195)).toBeCloseTo(15);
    expect(followSeconds(0)).toBeCloseTo(5);
  });

  it('zbliżenie: pełne przy spokojnym tempie, mniejsze przy krótkim filmie i długiej linii', () => {
    const short: [number, number][] = [[500, 700], [700, 700]];
    expect(followFilm(short, DEFAULT_CAMERA, 5000).zoom).toBeCloseTo(2.6);
    expect(followFilm(LOOP, DEFAULT_CAMERA, 5000).zoom).toBeLessThan(2);
  });

  for (const final of [DEFAULT_CAMERA, { zoom: 1.4, x: 60, y: -40, angle: 30 }] as Camera[]) {
    it(`zaczyna i kończy na kadrze użytkownika, w środku jedzie za biegaczem (zoom ${final.zoom})`, () => {
      const film = followFilm(LOOP, final, 10000);
      expect(film.shot(0)).toEqual({ camera: final, progress: 0, reveal: 0, near: 0 });
      expect(film.shot(1)).toEqual({ camera: final, progress: 1, reveal: 1, near: 0 });
      expect(film.shot(1 - 1 / film.seconds).reveal).toBe(1); // wszystkie dane widać co najmniej przez ostatnią sekundę
      const mid = film.shot(0.4);
      expect(mid.camera.zoom).toBeCloseTo(film.zoom);
      expect(mid.reveal).toBe(0);
      const [x, y] = unapplyCamera(mid.camera, CAMERA_CENTER);
      expect(Math.min(...LOOP.map((p) => Math.hypot(p[0] - x, p[1] - y)))).toBeLessThan(60);
    });

    it(`ruch bez skoków, a area mieści każdy kadr (zoom ${final.zoom})`, () => {
      const film = followFilm(LOOP, final, 10000);
      const n = film.seconds * 30;
      let prev = film.shot(0);
      for (let i = 1; i <= n; i++) {
        const s = film.shot(i / n);
        expect(s.progress).toBeGreaterThanOrEqual(prev.progress);
        // Ile w jednej klatce przesuwa się to, co było na środku kadru.
        const [mx, my] = applyCamera(s.camera, unapplyCamera(prev.camera, CAMERA_CENTER));
        expect(Math.hypot(mx - CAMERA_CENTER[0], my - CAMERA_CENTER[1])).toBeLessThan(110); // skok kadru dałby setki
        for (const corner of [[0, 0], [1080, 0], [0, 1920], [1080, 1920]] as [number, number][]) {
          const [x, y] = unapplyCamera(s.camera, corner);
          expect(x >= film.area[0] && x <= film.area[2] && y >= film.area[1] && y <= film.area[3]).toBe(true);
        }
        prev = s;
      }
    });
  }
});
