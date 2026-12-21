import type { CrowdLook } from '../lib/crowd';
import { heatStops, PALETTES, type MapColors, type PaletteId } from '../lib/heatScale';
import { Select } from './Select';

const PALETTE_OPTIONS = (Object.keys(PALETTES) as PaletteId[]).map((id) => ({ id, label: PALETTES[id].label }));

// Wybory heat mapy (Together): kolory tras i animacja; hasRoute false (sama bieżnia): tylko liczby.
export function HeatControls({
  look,
  onLook,
  hasRoute,
  animated,
  map,
}: {
  look: CrowdLook;
  onLook: (look: CrowdLook) => void;
  hasRoute: boolean;
  animated: boolean;
  map: MapColors | null;
}) {
  const choice = <K extends 'colors' | 'timing' | 'numbers'>(label: string, key: K, options: [CrowdLook[K], string][]) => (
    <div className="toggle-row zoom-control">
      {label}
      <div className="toggle-group" role="group" aria-label={label}>
        {options.map(([id, text]) => (
          <button key={id} className="toggle" aria-pressed={look[key] === id} onClick={() => onLook({ ...look, [key]: id })}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <>
      {hasRoute && choice('Colors', 'colors', [['heat', 'Heat'], ['run', 'Per run']])}
      {hasRoute && look.colors === 'heat' && (
        <div className="toggle-row zoom-control">
          Palette
          <Select
            label="Palette"
            className="line-select"
            value={look.palette}
            options={PALETTE_OPTIONS}
            onChange={(palette) => onLook({ ...look, palette })}
            preview={(id) => <span className="line-swatch" style={{ background: `linear-gradient(90deg, ${heatStops(id, map).join(', ')})` }} />}
          />
        </div>
      )}
      {animated && choice('Timing', 'timing', [['together', 'Together'], ['real', 'Real time']])}
      {animated && choice('Numbers', 'numbers', [['fixed', 'Fixed'], ['up', 'Count up']])}
    </>
  );
}
