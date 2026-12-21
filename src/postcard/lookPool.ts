// Pula wyglądów pocztówki: motywy map, World, Poster i zdjęcia bieżni (tylko bieg na bieżni).
import { mulberry32 } from '../world/rng';
import { THEMES, type ThemeId } from './themes';

export type PoolLook = ThemeId | 'world' | 'gym' | 'poster';

export function poolFor(trainer: boolean): PoolLook[] {
  return [...(Object.keys(THEMES) as ThemeId[]), 'world', 'poster', ...(trainer ? ['gym' as const] : [])];
}

// Ten sam bieg (seed) zawsze dostaje ten sam wygląd; inne seed (Shuffle) losuje inny.
export function pickLook(seed: number, trainer: boolean): PoolLook {
  const pool = poolFor(trainer);
  return pool[Math.floor(mulberry32(seed)() * pool.length)];
}
