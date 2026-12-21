import type { Rect } from '../lib/mapTiles';
import { LINE_KEYS, MAP_KEYS, type MapLayers } from '../lib/vectorMap';
import { buildingColor, lineScale, type MapStyle } from './mapStyle';

const MIN_FILTER_SCALE = 0.6; // cieńsze linie bez filtrów motywu: poświata zalewa gęstą sieć, a zwężanie i drżenie kreski ją kasuje

// Tło "map": prostokąt tła i po jednej ścieżce na warstwę (wektor inline, więc eksport działa bez data URL).
export function MapBackground({
  layers,
  style,
  rect: [x0, y0, x1, y1] = [0, 0, 1080, 1920],
}: {
  layers: MapLayers;
  style: MapStyle;
  rect?: Rect;
}) {
  const k = lineScale(layers.mpu);
  return (
    <>
      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill={style.fill ?? style.background} />
      {MAP_KEYS.map((key) => {
        const d = layers[key];
        if (!d) return null;
        const line = LINE_KEYS.has(key);
        const filter = line && k < MIN_FILTER_SCALE ? undefined : style.filters?.[key];
        return line ? (
          <path
            key={key}
            d={d}
            fill="none"
            stroke={style.colors[key]}
            strokeWidth={k === 1 ? style.widths[key] : (style.widths[key] ?? 1) * k}
            strokeDasharray={k === 1 ? style.dashes?.[key] : style.dashes?.[key]?.split(' ').map((v) => Number(v) * k).join(' ')}
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={filter}
          />
        ) : (
          // Wzór większy niż mały budynek nie ma sensu, więc przy cienkich liniach budynki mają gładki kolor.
          <path key={key} d={d} fill={key === 'building' && k < 1 ? buildingColor(style, k) : (style.fills?.[key] ?? style.colors[key])} filter={filter} />
        );
      })}
    </>
  );
}
