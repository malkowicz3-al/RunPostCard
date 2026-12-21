import { shiftHue } from '../lib/color';
import type { MapTheme } from '../postcard/themes';
import { SCIFI_VARIANTS, scifi, scifiTheme, type SciArt } from './scifi';

// Gatunki świata na prawdziwej mapie (ADR 0013): motyw poza THEMES, kolory brył (neon; bez koloru trasy),
// pojazdy i ich wygląd; variants: warianty koloru (obrót odcienia palety). Na razie tylko Sci-fi (decyzja właściciela).
export type GenreId = 'scifi';
// art: rodzaj rysunku Sci-fi. palette: ręczne kolory wariantu (bez obrotu odcienia); bez niej wariant obraca paletę o hue.
export type Palette = { bg: string; building: string; curb: string; lane: string; water: string };
export type Variant = { id: string; label: string; swatch: string; hue: number; route: string; palette?: Palette; art?: SciArt };
export type Genre = {
  label: string;
  theme: MapTheme;
  props: { cars: number; ships: number; look: { cars: string[]; trail: string; ship: string; engine: string } };
  accents: string[];
  variants: Variant[];
};

export const GENRES: Record<GenreId, Genre> = {
  scifi: {
    label: 'Sci-fi',
    theme: scifi,
    props: { cars: 48, ships: 6, look: { cars: ['#2ef2ff', '#ff2bd6'], trail: '#ff3fc8', ship: '#c8fbff', engine: '#ff3fc8' } },
    accents: ['#ff2bd6', '#2ef2ff', '#a45bff', '#5dff7a', '#ff8a3d'],
    variants: SCIFI_VARIANTS,
  },
};

const derived = new Map<string, Genre>();

// Gatunek w wariancie koloru; bez wariantu (albo hue 0) ten sam obiekt co GENRES[id]. Wynik w pamięci podręcznej,
// więc stała tożsamość (memo w PostcardScreen).
export function genreDef(id: GenreId, variantId?: string): Genre {
  const base = GENRES[id];
  const variant = base.variants.find((v) => v.id === variantId);
  if (!variant || (!variant.hue && !variant.palette)) return base;
  const key = `${id}:${variant.id}`;
  const cached = derived.get(key);
  if (cached) return cached;
  const { look } = base.props;
  const p = variant.palette;
  const h = (c: string) => shiftHue(c, variant.hue);
  const genre: Genre = p
    ? {
        ...base,
        theme: scifiTheme(variant),
        accents: [p.curb, p.lane, variant.route],
        props: { ...base.props, look: { cars: [p.curb, p.lane], trail: p.lane, ship: p.curb, engine: p.lane } },
      }
    : {
        ...base,
        theme: scifiTheme(variant),
        accents: base.accents.map(h),
        props: {
          ...base.props,
          look: { cars: look.cars.map(h), trail: h(look.trail), ship: h(look.ship), engine: h(look.engine) },
        },
      };
  derived.set(key, genre);
  return genre;
}
