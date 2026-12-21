import { MapBackground } from '../postcard/MapBackground';
import { lineScale, type MapStyle } from '../postcard/mapStyle';
import { mix, shiftHue } from '../lib/color';
import type { ReactNode } from 'react';
import type { Rect } from '../lib/mapTiles';
import type { MapLayers } from '../lib/vectorMap';
import type { MapTheme } from '../postcard/themes';
import { Glow } from '../postcard/themes/neon';
import { Outline, Overlay } from '../postcard/themes/texture';
import type { Variant } from './genres';
import { outlines } from './outlines';

const LINES = 'url(#world-scifi-lines)';
// Od tego współczynnika grubości (lineScale) w dół budynki to samo wypełnienie kolorem akcentu, bez obrysu.
const SOLID_SCALE = 0.3;
export const solidity = (k: number) => Math.max(0, (k - SOLID_SCALE) / (1 - SOLID_SCALE)); // 1 = rysunek z obrysem, 0 = pełne

// Warianty koloru. Pierwsze 5: obrót odcienia całej palety (liczony raz, nie filtr). Kolejne 20: ręczne palety (palette),
// z trasą w kontrastującym kolorze (route) i rodzajem rysunku (art, ART_BUILDINGS). Pierwszy wariant to bazowy Violet.
export const SCIFI_VARIANTS: Variant[] = [
  { id: 'violet', label: 'Violet', swatch: '#a45bff', hue: 0, route: '#ffe23f' },
  { id: 'crimson', label: 'Crimson', swatch: '#ff2a3d', hue: 100, route: '#ffe23f' },
  { id: 'toxic', label: 'Toxic', swatch: '#39ff6a', hue: -115, route: '#ff8ae0' },
  { id: 'ice', label: 'Ice', swatch: '#2ea8ff', hue: -35, route: '#ffe23f' },
  { id: 'gold', label: 'Gold', swatch: '#ffc21f', hue: 145, route: '#3fd8ff' },
  pal('neonlime', 'circuit', 'Neon Lime', { bg: '#06140a', building: '#123a1c', curb: '#b6ff2e', lane: '#3dff9a', water: '#03100a' }, '#ffffff'),
  pal('cyanstorm', 'grid', 'Cyan Storm', { bg: '#04101c', building: '#0d2a40', curb: '#22e7ff', lane: '#5b8cff', water: '#02080f' }, '#ffb020'),
  pal('hotpink', 'rain', 'Hot Pink', { bg: '#1a0410', building: '#3a0f2a', curb: '#ff2e93', lane: '#ff7ac8', water: '#0c0208' }, '#7dfff0'),
  pal('matrix', 'circuit', 'Matrix Green', { bg: '#020a03', building: '#0b2a12', curb: '#39ff14', lane: '#0ea84a', water: '#010602' }, '#f4ff6b'),
  pal('plasma', 'haze', 'Plasma Orange', { bg: '#180800', building: '#3d1a05', curb: '#ff7a1a', lane: '#ffb347', water: '#0a0300' }, '#3fe0ff'),
  pal('deepblue', 'grid', 'Deep Blue', { bg: '#02031a', building: '#0b1248', curb: '#3d6bff', lane: '#7aa2ff', water: '#010212' }, '#ffd23f'),
  pal('chrome', 'hologram', 'Chrome Silver', { bg: '#0c0d10', building: '#262a33', curb: '#d9e2ec', lane: '#8fa3b8', water: '#050608' }, '#ff5a5f'),
  pal('ultraviolet', 'rain', 'Ultraviolet', { bg: '#0c0220', building: '#2a0f5a', curb: '#b388ff', lane: '#7c4dff', water: '#05010f' }, '#ffe066'),
  pal('magma', 'haze', 'Magma', { bg: '#140202', building: '#3a0a06', curb: '#ff4a1c', lane: '#ff9d2e', water: '#080101' }, '#6ff7ff'),
  pal('mintlaser', 'hologram', 'Mint Laser', { bg: '#031a17', building: '#0b3d36', curb: '#5fffd7', lane: '#2fd1a8', water: '#01100e' }, '#ff6bb5'),
  pal('tealcore', 'hologram', 'Teal Core', { bg: '#021617', building: '#0a3a3d', curb: '#1fd6c8', lane: '#6fe3d6', water: '#010b0c' }, '#ffb14a'),
  pal('solar', 'circuit', 'Solar Yellow', { bg: '#1c1300', building: '#4a3300', curb: '#ffd21f', lane: '#ffea80', water: '#0d0900' }, '#ff3b6b'),
  pal('bloodmoon', 'haze', 'Blood Moon', { bg: '#120204', building: '#3b0a10', curb: '#ff1d3a', lane: '#c2183a', water: '#080102' }, '#ffd3a6'),
  pal('aquagrid', 'grid', 'Aqua Grid', { bg: '#021229', building: '#0c2d52', curb: '#2ef2ff', lane: '#00a6d6', water: '#010a18' }, '#ff5ec4'),
  pal('cobaltpulse', 'grid', 'Cobalt Pulse', { bg: '#030a24', building: '#0f2360', curb: '#2f7bff', lane: '#7fd0ff', water: '#01040f' }, '#ff9a3d'),
  pal('roseflux', 'rain', 'Rose Flux', { bg: '#1a0a12', building: '#41172a', curb: '#ff8fb1', lane: '#ffb8cf', water: '#0d0409' }, '#58f7ff'),
  pal('emeraldcore', 'circuit', 'Emerald Core', { bg: '#021a10', building: '#0a3d25', curb: '#14e08a', lane: '#54ffb0', water: '#01100a' }, '#ff5c8a'),
  pal('amberhaze', 'haze', 'Amber Haze', { bg: '#1a0f04', building: '#45280a', curb: '#ffa726', lane: '#ffcc80', water: '#0c0702' }, '#5ce1ff'),
  pal('graphite', 'hologram', 'Graphite Glow', { bg: '#0a0a0b', building: '#222428', curb: '#9aa5b1', lane: '#5d6671', water: '#040405' }, '#00f5d4'),
  pal('nebula', 'rain', 'Nebula', { bg: '#0d0220', building: '#32105a', curb: '#ff6ef7', lane: '#8e7dff', water: '#060112' }, '#9dff5c'),
];

// Wariant z ręczną paletą: swatch i akcenty z palety, trasa z route.
function pal(id: string, art: SciArt, label: string, palette: NonNullable<Variant['palette']>, route: string): Variant {
  return { id, label, swatch: palette.curb, hue: 0, route, palette, art };
}

// Kolory widoku: z palety wariantu, a bez niej z obrotu odcienia bazowej (Violet) palety.
function tonesOf(variant?: Variant) {
  const p = variant?.palette;
  if (p) {
    const { bg, building, curb, lane, water } = p;
    return {
      bg,
      road: mix(bg, building, 0.6),
      curb,
      building,
      lane,
      hazeTop: lane,
      hazeMid: lane,
      text: mix(curb, '#ffffff', 0.6),
      colors: {
        field: mix(bg, building, 0.3),
        landuse: mix(bg, building, 0.2),
        industrial: mix(bg, building, 0.5),
        civic: mix(bg, building, 0.4),
        water,
        waterway: mix(water, curb, 0.5),
        green: mix(bg, lane, 0.15),
        sport: mix(bg, lane, 0.1),
        building,
        tunnel: mix(water, lane, 0.25),
        rail: mix(bg, curb, 0.25),
        runway: mix(bg, curb, 0.3),
        path: mix(bg, lane, 0.5),
        bridge: bg,
        minor: lane,
        mid: curb,
        major: mix(bg, building, 0.6),
      },
      background: bg,
    };
  }
  const h = (c: string) => (variant?.hue ? shiftHue(c, variant.hue) : c);
  const bg = h('#0a0620');
  const road = h('#120a2a');
  const curb = h('#2ef2ff');
  const building = h('#1b1145');
  const water = h('#04021a');
  const lane = h('#b03cff');
  return {
    bg,
    road,
    curb,
    building,
    lane,
    hazeTop: h('#ff2bd6'),
    hazeMid: h('#a45bff'),
    text: h('#c8fbff'),
    background: bg,
    colors: {
      field: h('#0c0726'),
      landuse: h('#0e082b'),
      industrial: h('#140b36'),
      civic: h('#120a31'),
      water,
      waterway: h('#123a7a'),
      green: h('#0a1f33'),
      sport: h('#0a2440'),
      building,
      tunnel: h('#14306a'),
      rail: h('#183872'),
      runway: h('#1d4a8a'), // lądowiska: przygaszony błękit, kontrast z trasą
      path: h('#1f5c9a'),
      bridge: bg,
      minor: lane,
      mid: curb,
      major: road, // ulica trasy rysowana osobno
    },
  };
}

// Budynki płasko wg rodzaju rysunku (Variant.art). fade = ile koloru budynku w wypełnieniu (1 = bez akcentu); mono = sam kontur w jednym kolorze.
export type SciArt = 'grid' | 'rain' | 'hologram' | 'circuit' | 'haze';
type Look = { line: number; lineOpacity: number; fade: number; mono?: boolean };
const BASE_BUILDINGS: Look = { line: 1.5, lineOpacity: 1, fade: 0.88 };
const ART_BUILDINGS: Record<SciArt, Look> = {
  grid: { line: 1.5, lineOpacity: 1, fade: 0.95 },
  rain: { line: 1, lineOpacity: 0.3, fade: 0.96 }, // ciemne bloki
  hologram: { line: 1.6, lineOpacity: 0.9, fade: 1, mono: true },
  circuit: { line: 1, lineOpacity: 0.5, fade: 0.55 }, // pełne bloki, grubsze ulice
  haze: { line: 0.8, lineOpacity: 0.4, fade: 0.35 }, // rozżarzone bryły
};

// Miasto przyszłości nocą w stylu cyberpunk: fiolet i granat, ulice magenta i cyjan z poświatą, neonowe obrysy brył,
// różowo-cyjanowa mgła, ciepła żółta trasa po ulicy z neonowymi krawężnikami; szczegóły przygaszone.
export function scifiTheme(variant?: Variant): MapTheme {
  const t = tonesOf(variant);
  const art = variant?.art;
  const look = art ? ART_BUILDINGS[art] : BASE_BUILDINGS;
  const STYLE: MapStyle = {
    background: t.background,
    colors: t.colors,
    widths: { waterway: 1.5, path: 0.8, minor: art === 'circuit' ? 2.4 : 1.2, mid: art === 'circuit' ? 3.5 : 2, major: 3, rail: 1.2, tunnel: 1.2, bridge: 5, runway: 4 },
    dashes: { rail: '10 6', tunnel: '4 4', runway: '14 8' },
    filters: { mid: LINES },
    buildings3d: 'tower',
  };

  // Scena bez <defs> (id są w render().scene); refined w Postcard rysuje ją we własnym prostokącie.
  function floor(layers: MapLayers, rect?: Rect): ReactNode {
    const k = lineScale(layers.mpu);
    const s = solidity(k);
    return (
      <>
        {/* building i major rysujemy niżej (obrysy z neonem, ulica trasy), więc każdy kształt tylko raz. */}
        <MapBackground layers={{ ...layers, building: layers.buildings ? undefined : layers.building, major: undefined }} style={STYLE} rect={rect} />
        {/* Jedna poświata na krawężnik i obrysy; asfalt po niej, więc z krawężnika zostają dwie linie. */}
        <g filter={LINES} strokeLinejoin="round" strokeLinecap="round">
          {layers.major && <path d={layers.major} fill="none" stroke={t.curb} strokeWidth={34 * k} opacity={0.7} />}
          {/* W 3D Postcard zdejmuje building z podłogi (bryły stoją same), więc i bez płaskich obrysów. flat: kolor jak dach bryły. */}
          {[...outlines(layers.building ? (layers.flat ?? layers.buildings) : undefined, t.building)].map(([color, d]) => (
            <path
              key={color}
              d={d}
              stroke={look.mono && !layers.flat ? t.curb : color}
              strokeWidth={look.line * k * s}
              strokeOpacity={look.lineOpacity}
              fill={layers.flat ? mix(color, t.building, k) : look.mono && k === 1 ? 'none' : mix(look.mono ? t.curb : color, t.building, look.fade * s)}
            />
          ))}
        </g>
        {layers.major && <path d={layers.major} fill="none" stroke={t.road} strokeWidth={28 * k} strokeLinejoin="round" strokeLinecap="round" />}
      </>
    );
  }

  return {
    label: 'Sci-fi',
    font: 'orbitron',
    style: () => STYLE,
    floor,
    render: (layers) => ({
      scene: (
        <>
          <defs>
            <pattern id="world-scifi-grid" patternUnits="userSpaceOnUse" width={48} height={48}>
              <path d="M0 0.5H48M0.5 0V48" stroke={t.curb} strokeWidth={1} opacity={0.06} />
            </pattern>
            <linearGradient id="world-scifi-haze" x1={0} y1={0} x2={0} y2={1}>
              <stop offset={0} stopColor={t.hazeTop} stopOpacity={0.22} />
              <stop offset={0.5} stopColor={t.hazeMid} stopOpacity={0} />
              <stop offset={1} stopColor={t.curb} stopOpacity={0.18} />
            </linearGradient>
            {art && <Outline id="world-scifi-halo" color={t.bg} radius={5} text />}
            <Glow id="world-scifi-lines" blur={2.5 * lineScale(layers.mpu)} strong={false} />
            <Glow id="world-scifi-route" blur={8} />
          </defs>
          {floor(layers)}
        </>
      ),
      overlay: (
        <>
          <Overlay fill="url(#world-scifi-haze)" />
          {/* 20 nowych kolorów bez żadnych wzorków (decyzja właściciela). */}
          {!art && <Overlay fill="url(#world-scifi-grid)" />}
        </>
      ),
      route: { stroke: variant?.route ?? '#ffe23f', width: 11, filter: 'url(#world-scifi-route)' },
      // Gęsty rysunek pod liczbami: ciemna obwódka.
      text: { color: t.text, filter: art && 'url(#world-scifi-halo)' },
      mark: 'white',
    }),
  };
}

export const scifi = scifiTheme();
