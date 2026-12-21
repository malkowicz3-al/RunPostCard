import type { ReactNode } from 'react';
import type { MapLayers } from '../lib/vectorMap';
import { Overlay } from '../postcard/themes/texture';
import { parseLines } from './geom';
import { mulberry32 } from './rng';

// Rodzaj rysunku wariantu Sci-fi (przypisany na stałe w SCIFI_VARIANTS): faktura na całej karcie i ozdoby na mapie.
export type SciArt = 'grid' | 'rain' | 'hologram' | 'circuit' | 'haze';
export type ArtTones = { bg: string; building: string; curb: string; lane: string; text: string };

// Budynki płasko: fade = ile koloru budynku w wypełnieniu (1 = bez akcentu); mono = sam kontur w jednym kolorze.
type Look = { line: number; lineOpacity: number; fade: number; mono?: boolean };
export const BASE_BUILDINGS: Look = { line: 1.5, lineOpacity: 1, fade: 0.88 };
export const ART_BUILDINGS: Record<SciArt, Look> = {
  grid: { line: 1.5, lineOpacity: 1, fade: 0.95 },
  rain: { line: 1, lineOpacity: 0.3, fade: 0.96 }, // ciemne bloki, świecą tylko okna
  hologram: { line: 1.6, lineOpacity: 0.9, fade: 1, mono: true },
  circuit: { line: 1, lineOpacity: 0.5, fade: 0.55 }, // pełne układy
  haze: { line: 0.8, lineOpacity: 0.4, fade: 0.35 }, // rozżarzone bryły
};

const id = (name: string) => `world-scifi-${name}`;
const url = (name: string) => `url(#${id(name)})`;

// Stały, powtarzalny rozrzut w kafelku wzoru (bez Math.random, żeby podgląd i plik były takie same).
const scatter = (seed: number, n: number, w: number, h: number) => {
  const r = mulberry32(seed);
  return Array.from({ length: n }, () => [Math.round(r() * w), Math.round(r() * h), r()] as const);
};
const RAIN = scatter(7, 22, 300, 420).map(([x, y, r]) => `M${x} ${y}v${Math.round(60 + r * 160)}`).join('');
const SPARKS = scatter(11, 34, 360, 480);

export function ArtDefs({ art, t }: { art: SciArt; t: ArtTones }) {
  return (
    <>
      {/* Okna: co druga komórka świeci, w dwóch kolorach. Hologram ma skos zamiast okien, układ scalony wyprowadzenia. */}
      <pattern id={id('windows')} patternUnits="userSpaceOnUse" width={12} height={12}>
        {art === 'hologram' ? (
          <path d="M-3 3L3 -3M0 12L12 0M9 15L15 9" stroke={t.curb} strokeWidth={0.8} opacity={0.55} />
        ) : art === 'circuit' ? (
          <path d="M3 0V12M9 0V12" stroke={t.curb} strokeWidth={1.4} strokeDasharray="2 4" opacity={0.7} />
        ) : (
          <>
            <path d="M1.5 2h2.5v2h-2.5zM7.5 8h2.5v2h-2.5z" fill={t.text} opacity={0.9} />
            <path d="M7.5 2h2.5v2h-2.5z" fill={t.curb} opacity={0.6} />
          </>
        )}
      </pattern>
      <pattern id={id('waves')} patternUnits="userSpaceOnUse" width={48} height={20}>
        <path d="M0 5h18M26 5h8M10 15h26" stroke={t.curb} strokeWidth={1.2} strokeLinecap="round" opacity={0.35} />
      </pattern>
      <pattern id={id('trees')} patternUnits="userSpaceOnUse" width={22} height={22} patternTransform="rotate(17)">
        <circle cx={5} cy={6} r={2.6} fill={t.lane} opacity={0.45} />
        <circle cx={16} cy={13} r={1.8} fill={t.curb} opacity={0.4} />
      </pattern>
      {art === 'grid' && (
        <>
          <pattern id={id('scan')} patternUnits="userSpaceOnUse" width={8} height={8}>
            <path d="M0 1H8" stroke={t.bg} strokeWidth={2.4} opacity={0.4} />
          </pattern>
          <pattern id={id('coarse')} patternUnits="userSpaceOnUse" width={120} height={120}>
            <path d="M0 .75H120M.75 0V120" stroke={t.curb} strokeWidth={2.5} opacity={0.5} />
            <path d="M-8 .75H8M.75 -8V8M112 .75h8M.75 112v8" stroke={t.text} strokeWidth={4} opacity={0.8} />
          </pattern>
        </>
      )}
      {art === 'rain' && (
        <pattern id={id('rain')} patternUnits="userSpaceOnUse" width={300} height={420} patternTransform="rotate(14)">
          <path d={RAIN} stroke={t.lane} strokeWidth={9} strokeLinecap="round" opacity={0.16} />
          <path d={RAIN} stroke={t.text} strokeWidth={2.4} strokeLinecap="round" opacity={0.6} />
        </pattern>
      )}
      {art === 'hologram' && (
        <pattern id={id('beam')} patternUnits="userSpaceOnUse" width={1080} height={320}>
          <rect width={1080} height={150} fill={t.curb} opacity={0.12} />
          <path d="M0 150H1080" stroke={t.curb} strokeWidth={3} opacity={0.6} />
        </pattern>
      )}
      {art === 'haze' && (
        <>
          <linearGradient id={id('heat')} x1={0} y1={0} x2={0} y2={1}>
            <stop offset={0} stopColor={t.lane} stopOpacity={0.3} />
            <stop offset={0.45} stopColor={t.curb} stopOpacity={0.04} />
            <stop offset={1} stopColor={t.curb} stopOpacity={0.42} />
          </linearGradient>
          <pattern id={id('sparks')} patternUnits="userSpaceOnUse" width={360} height={480}>
            {SPARKS.map(([x, y, r], i) => (
              <circle key={i} cx={x} cy={y} r={1.5 + r * 5} fill={i % 3 ? t.lane : t.text} opacity={0.35 + r * 0.5} />
            ))}
          </pattern>
        </>
      )}
    </>
  );
}

// Faktura całej karty, tania, więc widać ją też w podglądzie; trasa i liczby są nad nią.
export const ArtOverlay = ({ art }: { art: SciArt }) => (
  <>
    {art === 'grid' && <Overlay fill={url('scan')} />}
    {art === 'grid' && <Overlay fill={url('coarse')} />}
    {art === 'rain' && <Overlay fill={url('rain')} />}
    {art === 'hologram' && <Overlay fill={url('beam')} />}
    {art === 'haze' && <Overlay fill={url('heat')} />}
    {art === 'haze' && <Overlay fill={url('sparks')} />}
  </>
);

// Punkty lutownicze: końce wspólne dla co najmniej 2 linii (skrzyżowania), bo pojedyncze powstają też na szwach kafelków.
// Odcinek zerowej długości z okrągłym końcem = kropka.
function junctions(streets: string): string {
  const count = new Map<string, number>();
  for (const l of parseLines(streets)) for (const [x, y] of [l[0], l[l.length - 1]]) count.set(`M${x} ${y}h0`, (count.get(`M${x} ${y}h0`) ?? 0) + 1);
  return [...count].filter(([, n]) => n > 1).map(([d]) => d).join('');
}

// Ozdoby na mapie pod budynkami: fale, drzewa, latarnie wzdłuż ulic i dodatki rodzaju.
export function artGround(art: SciArt, layers: MapLayers, t: ArtTones): ReactNode {
  const { water, green, minor, mid } = layers;
  const streets = (minor ?? '') + (mid ?? '');
  const pads = art === 'circuit' && junctions(streets);
  return (
    <>
      {water && <path d={water} fill={url('waves')} />}
      {green && <path d={green} fill={url('trees')} />}
      {streets && (
        <g fill="none" strokeLinecap="round">
          {/* Mokry asfalt: szeroka, słaba łuna przy ulicach. */}
          {art === 'rain' && <path d={streets} stroke={t.lane} strokeWidth={12} opacity={0.14} />}
          {art === 'circuit' ? (
            pads && (
            <>
              <path d={pads} stroke={t.curb} strokeWidth={9} />
              <path d={pads} stroke={t.bg} strokeWidth={4} />
            </>
            )
          ) : (
            <path d={streets} stroke={t.text} strokeWidth={2.6} strokeDasharray="0 22" opacity={0.85} />
          )}
        </g>
      )}
    </>
  );
}

// Wypełnienie budynków nad ich kolorem.
export const artBuildings = (building?: string): ReactNode => building && <path d={building} fill={url('windows')} />;
