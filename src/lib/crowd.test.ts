import { describe, expect, it } from 'vitest';
import { encodePolyline, mockActivities } from '../dev/mockActivities';
import { buildCrowd, crowdShare, groupActivity, nearRuns, runProgress } from './crowd';

const all = mockActivities();
const city = all.slice(7, 12);
const mountain = all.find((r) => r.name === 'Mountain loop')!;
const treadmill = all.find((r) => r.trainer)!;

describe('nearRuns', () => {
  it('bieg w Tatrach daleko od reszty jest ukryty; blisko siebie nic', () => {
    expect(nearRuns([...city, mountain])).toEqual({ kept: city, hidden: 1 });
    expect(nearRuns(city)).toEqual({ kept: city, hidden: 0 });
  });
  it('bieg bez trasy nie liczy się do środka ani do ukrytych', () => {
    expect(nearRuns([treadmill, treadmill, treadmill, ...city.slice(0, 2)])).toEqual({ kept: city.slice(0, 2), hidden: 0 });
    expect(nearRuns([treadmill])).toEqual({ kept: [], hidden: 0 });
  });
});

describe('groupActivity', () => {
  it('sumy ze wszystkich biegów, także dalekich i z bieżni', () => {
    const runs = [...city, mountain, treadmill];
    const g = groupActivity(runs);
    const sum = (f: (r: (typeof runs)[0]) => number) => runs.reduce((s, r) => s + f(r), 0);
    expect(g.distance).toBe(sum((r) => r.distance));
    expect(g.moving_time).toBe(sum((r) => r.moving_time));
    expect(g.elapsed_time).toBe(sum((r) => r.elapsed_time!));
    expect(g.total_elevation_gain).toBe(sum((r) => r.total_elevation_gain!));
    expect(g.average_speed).toBe(g.distance / g.moving_time);
    expect(g.group).toMatchObject({ count: runs.length, longest: Math.max(...runs.map((r) => r.distance)) });
  });

  it('tętno ważone czasem, tylko z biegów, które je mają', () => {
    const run = (moving_time: number, average_heartrate?: number) => ({ ...city[0], moving_time, average_heartrate });
    expect(groupActivity([run(1000, 100), run(3000, 160), run(9000)]).average_heartrate).toBe(145);
    expect(groupActivity([run(1000)]).average_heartrate).toBeUndefined();
  });

  it('pusty tydzień: zera i zakres dat tygodnia', () => {
    const g = groupActivity([], { start: Date.UTC(2026, 11, 14), end: Date.UTC(2026, 11, 21) });
    expect(g).toMatchObject({ distance: 0, moving_time: 0, average_speed: undefined, start_date_local: '2026-12-14T00:00:00.000Z' });
    expect(g.group).toEqual({ count: 0, longest: 0, end: '2026-12-20T23:59:59.999Z' });
  });
});

describe('buildCrowd', () => {
  it('jeden bieg, sama bieżnia, brak biegów i trasa w jednym punkcie nie wywracają się', () => {
    expect(buildCrowd([city[0]]).lines).toHaveLength(1);
    const still = { ...city[0], map: { summary_polyline: encodePolyline([[50, 20], [50, 20]]) } };
    for (const runs of [[treadmill], [], [still]]) expect(buildCrowd(runs)).toMatchObject({ fit: null, lines: [], hidden: 0 });
  });

  it('wspólna ścieżka to osobne podścieżki', () => {
    const crowd = buildCrowd([...city, mountain, treadmill]);
    expect(crowd.lines).toHaveLength(city.length);
    expect(crowd.fit!.d.match(/M/g)).toHaveLength(city.length);
    expect(crowd.runs).toHaveLength(city.length + 2);
    expect(crowd.hidden).toBe(1);
  });
});

describe('postęp', () => {
  it('„real time” kończy krótsze wcześniej, „together” wszystkie naraz', () => {
    expect(runProgress(0.5, 100, 200, 'real')).toBe(1);
    expect(runProgress(0.5, 200, 200, 'real')).toBe(0.5);
    expect(runProgress(0.5, 100, 200, 'together')).toBe(0.5);
  });
  it('liczby wg faktycznie przebiegniętej części sumy', () => {
    const run = (distance: number, moving_time: number) => ({ ...city[0], distance, moving_time });
    const crowd = buildCrowd([run(5000, 1000), run(5000, 2000)]);
    expect(crowdShare(crowd, 0.5, 'real', 'distance')).toBe(0.75);
    expect(crowdShare(crowd, 0.5, 'real', 'time')).toBeCloseTo(2 / 3);
    expect(crowdShare(crowd, 0.5, 'together', 'distance')).toBe(0.5);
    for (const by of ['distance', 'time'] as const) expect(crowdShare(crowd, 1, 'real', by)).toBe(1);
  });
});
