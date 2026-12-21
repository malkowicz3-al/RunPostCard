import { useMemo } from 'react';
import { runColor, runProgress, type Crowd, type CrowdLook } from '../lib/crowd';
import { heatColor, heatFrame } from '../lib/heat';
import { heatStops, type MapColors } from '../lib/heatScale';
import { Route, RunnerDot, type RouteStyle } from './Route';

const WIDTH = 0.7; // ułamek grubości trasy motywu: wiele linii obok siebie zlałoby się w plamę
const CASING = 5; // ciemna obwódka heat mapy (razem z obu stron), czytelna na jasnych mapach

// Trasy wielu biegów naraz: heat mapa (kolor = ile biegów przeszło tym miejscem) albo kolor na bieg.
export function CrowdRoutes({
  crowd,
  look,
  width = 14,
  filter,
  dash,
  zoom,
  progress,
  map,
}: { crowd: Crowd; look: CrowdLook; map: MapColors | null; zoom: number; progress: number } & RouteStyle) {
  const w = width * WIDTH;
  const { lines, maxTime, heat } = crowd;
  const at = useMemo(() => lines.map((l) => runProgress(progress, l.time, maxTime, look.timing)), [lines, maxTime, progress, look.timing]);
  const heated = look.colors === 'heat';
  const frame = useMemo(() => (heated ? heatFrame(heat, at) : null), [heated, heat, at]);
  if (!frame)
    return (
      <g filter={filter}>
        {lines.map((l, i) => (
          <Route key={i} d={l.d} points={l.points} stroke={runColor(i)} width={w} dash={dash} zoom={zoom} progress={at[i]} />
        ))}
      </g>
    );
  const stops = heatStops(look.palette, map);
  const color = (level: number) => heatColor(stops, level, heat.levels);
  const heavy = (level: number) => w * (0.85 + (0.5 * level) / Math.max(1, heat.levels - 1)); // częściej biegane trochę grubsze
  const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <>
      {/* Poświata bez filtra SVG: filtr na całej karcie spowalniałby każdą klatkę filmu. */}
      {/* Krycie na grupie: końce kolejnych poziomów nachodzą na siebie i zsumowałyby się w jasne plamy. */}
      <g opacity={0.22}>
        {frame.paths.map((d, level) => d && <path key={level} {...line} d={d} stroke={color(level)} strokeWidth={(heavy(level) * 2.8) / zoom} />)}
      </g>
      <path {...line} d={frame.paths.join('')} stroke="#000000" strokeOpacity={0.35} strokeWidth={(w * 1.15 + CASING) / zoom} />
      <g filter={filter}>
        {frame.paths.map((d, level) => d && <path key={level} {...line} d={d} stroke={color(level)} strokeWidth={heavy(level) / zoom} />)}
      </g>
      {frame.heads.map((h, i) => at[i] < 1 && <RunnerDot key={i} at={h.at} color={color(h.level)} r={w * 1.1} zoom={zoom} />)}
    </>
  );
}
