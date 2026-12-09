import { describe, expect, it } from 'vitest';
import type { RunStreams } from '../strava/api';
import { classify, workoutOf } from './intervals';

const lap = (moving_time: number, average_speed: number) => ({ moving_time, average_speed });
const session = () => [
  lap(600, 2.5), // rozgrzewka
  ...Array.from({ length: 15 }, () => [lap(45, 4.5), lap(15, 2.0)]).flat(),
  lap(300, 2.5), // wyciszenie
];

describe('classify (okrążenia)', () => {
  it('15 × 45 s z odpoczynkiem to interwały, rozgrzewka i wyciszenie poza wykresem', () => {
    const w = classify(session());
    expect(w?.kind).toBe('intervals');
    expect(w?.work).toHaveLength(15);
    expect(w?.rest).toHaveLength(14);
  });
  it('rozgrzewka i wyciszenie szybsze od progu nie liczą się jako powtórzenia', () => {
    const segs = [lap(300, 3.6), lap(300, 3.6), ...session().slice(1, -1), lap(300, 3.6), lap(300, 3.6)];
    expect(classify(segs)?.work).toHaveLength(15);
  });
  it('długie powtórzenia (5 × 4 min) też są interwałami', () => {
    const segs = [lap(600, 2.5), ...Array.from({ length: 5 }, () => [lap(240, 4.2), lap(120, 2.0)]).flat(), lap(300, 2.5)];
    expect(classify(segs)?.kind).toBe('intervals');
  });
  it('jeden równy odcinek ≥ 5 min szybszy od rozgrzewki to tempo', () => {
    expect(classify([lap(600, 2.5), lap(1200, 3.6), lap(300, 2.5)])?.kind).toBe('tempo');
  });
  it('spokojny bieg bez wyraźnego podziału nie dostaje wykresu', () => {
    expect(classify([lap(600, 2.5), lap(1800, 2.6), lap(300, 2.5)])).toBeNull();
  });
});

describe('workoutOf (bez okrążeń)', () => {
  it('wykrywa interwały z prędkości, gdy brak okrążeń', () => {
    const time: number[] = [];
    const velocity: number[] = [];
    let t = 0;
    const add = (secs: number, v: number) => {
      for (let i = 0; i < secs; i++) {
        time.push(t++);
        velocity.push(v);
      }
    };
    add(600, 2.5);
    for (let r = 0; r < 15; r++) {
      add(45, 4.5);
      add(15, 2.0);
    }
    add(300, 2.5);
    const s: RunStreams = { latlng: [], distance: [], time, velocity };
    expect(workoutOf(s)?.kind).toBe('intervals');
  });
});
