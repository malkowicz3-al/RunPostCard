import { useMemo } from 'react';
import { runColor, runProgress, type Crowd, type CrowdLook } from '../lib/crowd';
import { heatColor, heatFrame } from '../lib/heat';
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
}: { crowd: Crowd; look: CrowdLook; zoom: number; progress: number } & RouteStyle) {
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
  const color = (level: number) => heatColor(look.palette, level, heat.levels);
  const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <>
      <path {...line} d={frame.paths.join('')} stroke="#000000" strokeOpacity={0.35} strokeWidth={(w + CASING) / zoom} />
      <g filter={filter}>
        {frame.paths.map((d, level) => d && <path key={level} {...line} d={d} stroke={color(level)} strokeWidth={w / zoom} />)}
      </g>
      {frame.heads.map((h, i) => at[i] < 1 && <RunnerDot key={i} at={h.at} color={color(h.level)} r={w * 1.1} zoom={zoom} />)}
    </>
  );
}
