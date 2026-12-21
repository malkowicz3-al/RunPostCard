import { contrast, mix } from '../lib/color';
import type { MapKey } from '../lib/vectorMap';

// Grubości linii w pliku wg skali mapy: do FULL_MPU metrów na jednostkę pełne, dalej cieńsze, bo na długiej trasie zlewałyby się w plamę.
const FULL_MPU = 2.5;
const THIN_POWER = 0.9; // 10 m/jedn. -> 0,29
export const lineScale = (mpu = 0): number => (mpu > FULL_MPU ? (FULL_MPU / mpu) ** THIN_POWER : 1);

// Budynki wielkości 1–3 jednostek w kolorze ledwo innym niż tło znikają: dociągamy je do koloru ulic, aż się odetną.
const SMALL_CONTRAST = 1.6;
export function buildingColor({ colors, background }: MapStyle, k: number): string {
  const target = 1 + (SMALL_CONTRAST - 1) * Math.min(1, (1 - k) / 0.7);
  // W części motywów ulice też są bliskie tła: wtedy czerń albo biel (jedno z nich zawsze się odcina).
  const street = [colors.mid, colors.minor, '#000000', '#ffffff'].find((c) => contrast(c, background) >= target)!;
  let t = 0;
  while (t < 1 && contrast(mix(colors.building, street, t), background) < target) t += 0.1;
  return t ? mix(colors.building, street, Math.min(1, t)) : colors.building;
}

// Bryła budynków 3D (obrys zawsze prawdziwy): plain prostopadłościan, gabled dach dwuspadowy, castle wieże z blankami
// i dachy, tower okna i neon, voxel piętra schodkowo.
export type BuildingShape = 'plain' | 'gabled' | 'castle' | 'tower' | 'voxel';

// Styl warstw mapy; filters = url(#…) filtra na warstwie (np. poświata w motywie neon).
export type MapStyle = {
  background: string;
  fill?: string; // farba prostokąta tła (np. url(#wzór)); domyślnie background
  colors: Record<MapKey, string>;
  widths: Partial<Record<MapKey, number>>; // grubość obrysu linii (jednostki płótna 1080x1920)
  dashes?: Partial<Record<MapKey, string>>; // stroke-dasharray linii
  filters?: Partial<Record<MapKey, string>>;
  fills?: Partial<Record<MapKey, string>>; // farba poligonu (np. url(#kreskowanie)); colors zostają heksami dla miniatur
  buildings3d?: BuildingShape; // domyślnie plain
};
