// Pula wyglądów pocztówki: motywy map, światy World (w sezonie) i zdjęcia bieżni (tylko bieg na bieżni).
import { GENRE_IDS, type GenreId } from '../world/genres';
import { mulberry32 } from '../world/rng';
import { THEMES, type ThemeId } from './themes';

export type PoolPick = { look: ThemeId | 'world' | 'gym' | 'poster'; genre?: GenreId };

// Świąteczne światy tylko w swoim sezonie (miesiąc: 0 = styczeń).
const SEASON: Partial<Record<GenreId, (d: Date) => boolean>> = {
  christmas: (d) => (d.getMonth() === 11 && d.getDate() >= 1) || (d.getMonth() === 0 && d.getDate() <= 6),
  newyear: (d) => (d.getMonth() === 11 && d.getDate() >= 26) || (d.getMonth() === 0 && d.getDate() <= 2),
  valentine: (d) => d.getMonth() === 1 && d.getDate() <= 14,
  // shortcut: Wielkanoc przypada w różnych dniach, więc sezon to przybliżony przedział wiosny.
  easter: (d) => (d.getMonth() === 2 && d.getDate() >= 15) || (d.getMonth() === 3 && d.getDate() <= 30),
};

export function poolFor(date: Date, trainer: boolean): PoolPick[] {
  const themes: PoolPick[] = (Object.keys(THEMES) as ThemeId[]).map((look) => ({ look }));
  const worlds: PoolPick[] = GENRE_IDS.filter((g) => !SEASON[g] || SEASON[g]!(date)).map((genre) => ({ look: 'world', genre }));
  return [...themes, ...worlds, { look: 'poster' as const }, ...(trainer ? [{ look: 'gym' as const }] : [])];
}

// Ten sam bieg (seed) zawsze dostaje ten sam wygląd; inne seed (Shuffle) losuje inny.
export function pickLook(seed: number, date: Date, trainer: boolean): PoolPick {
  const pool = poolFor(date, trainer);
  return pool[Math.floor(mulberry32(seed)() * pool.length)];
}
