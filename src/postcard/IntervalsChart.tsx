import { Frame, r1, type ChartProps } from './SlotChart';
import { medianOf, workoutOf } from './intervals';

// Słupek na każdy odcinek pracy (wyżej = szybciej); podpis „15 × 45 s / 15 s” nad wykresem.
export function IntervalsChart(props: ChartProps) {
  const w = workoutOf(props.streams);
  if (!w) return null;
  const speed = w.work.map((s) => s.average_speed);
  const lo = Math.min(...speed);
  const range = Math.max(...speed) - lo;
  const best = speed.indexOf(Math.max(...speed));
  const workSec = Math.round(medianOf(w.work.map((s) => s.moving_time)));
  const restSec = w.rest.length ? Math.round(medianOf(w.rest.map((s) => s.moving_time))) : null;
  const value = `${w.work.length} × ${workSec} s${restSec !== null ? ` / ${restSec} s` : ''}`;
  return (
    <Frame {...props} label={w.kind === 'tempo' ? 'TEMPO' : 'INTERVALS'} value={value}>
      {(p) => {
        const slot = (p.x1 - p.x0) / speed.length;
        const bw = slot * 0.7;
        return speed.map((v, i) => {
          const h = (range > 0 ? 0.25 + (0.75 * (v - lo)) / range : 1) * (p.y1 - p.y0);
          return (
            <rect
              key={i}
              x={r1(p.x0 + i * slot + (slot - bw) / 2)}
              y={r1(p.y1 - h)}
              width={r1(bw)}
              height={r1(h)}
              rx={r1(Math.min(bw / 4, 8))}
              opacity={i === best ? 1 : 0.45}
            />
          );
        });
      }}
    </Frame>
  );
}
