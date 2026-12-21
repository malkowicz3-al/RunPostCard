import { contrast, hexToRgb, mix, rgbToHex, shiftHue } from './color';

// Od rzadko do często bieganych.
const FIRE = ['#a81c10', '#e0400f', '#ff7f1a', '#ffb62b', '#ffe45c'];
const FIRE_ON_LIGHT = ['#ffa83a', '#ff7a1a', '#e8390f', '#b01212', '#6b0a14']; // jasny kolor ginie na jasnej mapie
export const PALETTES = {
  style: { label: 'Map style', stops: null }, // żar z koloru trasy stylu mapy
  fire: { label: 'Fire', stops: FIRE },
  thermal: { label: 'Thermal', stops: ['#2f7bff', '#12b5c9', '#4cc552', '#ffc21f', '#ff7a1f', '#ff2d3f'] },
  magma: { label: 'Magma', stops: ['#8a4dff', '#d43bb0', '#ff4b5c', '#ff8a2b', '#ffc233'] },
  sunset: { label: 'Sunset', stops: ['#4f7cf0', '#9b62e0', '#ec5494', '#ff8f45'] },
  aurora: { label: 'Aurora', stops: ['#5a6bff', '#1f9fe0', '#17b89a', '#8bcf3a', '#ffcf33'] },
} satisfies Record<string, { label: string; stops: string[] | null }>;
export type PaletteId = keyof typeof PALETTES;
export type MapColors = { accent?: string; background: string }; // kolor trasy i tło (już po Map dim) stylu mapy

const chroma = (hex: string) => Math.max(...hexToRgb(hex)) - Math.min(...hexToRgb(hex));

// Ten sam odcień w pełnym nasyceniu i jasności; szarości nie mają odcienia, więc bez zmian.
function vivid(hex: string): string {
  const rgb = hexToRgb(hex);
  const min = Math.min(...rgb);
  const span = chroma(hex);
  return span < 10 ? hex : rgbToHex(rgb.map((v) => ((v - min) / span) * 255) as [number, number, number]);
}

// Ciemniejsze odcienie wyglądają naturalnie, gdy skręcają ku czerwieni (ciepłe) albo ku niebieskiemu (zimne).
function deeper(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  if (g < Math.min(r, b)) return hex; // róże i fiolety zostają: oba kierunki są równie daleko
  return shiftHue(hex, r >= b ? -25 : 25);
}

// Kolor między tłem a color: najbliższy tłu, który jeszcze od niego odstaje.
function near(background: string, color: string, wanted: number): string {
  for (let t = 0.35; t < 1; t += 0.05) {
    const c = mix(background, color, t);
    if (contrast(background, c) >= wanted) return c;
  }
  return color;
}

// Najczęstsze miejsca najmocniej odstają od mapy: na ciemnej są najjaśniejsze, na jasnej najciemniejsze.
function styleStops({ accent = '#ffffff', background }: MapColors): string[] {
  const own = contrast(accent, background);
  const darker = contrast(accent, '#000000') < contrast(background, '#000000');
  const onLight = darker && contrast(background, '#ffffff') < 4; // ciemniejsze tło nie ma już miejsca na ciemny koniec skali
  // Dark, Light i Coal nie mają koloru, z którego dałoby się zrobić żar.
  if (chroma(accent) < 10 && chroma(background) < 10) return onLight ? FIRE_ON_LIGHT : FIRE;
  if (onLight) {
    const soft = near(background, mix(accent, vivid(accent), 0.5), Math.min(2, own * 0.5));
    const cool = contrast(soft, background) >= 1.4 ? soft : near(background, accent, 2);
    return own >= 8 ? [cool, accent] : [cool, accent, mix(accent, '#000000', 0.45)]; // bardzo ciemny akcent sam jest końcem skali
  }
  const core = darker ? vivid(accent) : mix(accent, vivid(accent), 0.7);
  const cool = near(background, deeper(vivid(accent)), Math.max(1.4, Math.min(3.5, contrast(core, background) * 0.6)));
  return chroma(core) < 10 ? [cool, core] : [cool, core, mix(core, '#ffffff', 0.7)]; // biała trasa: bieli nie da się rozjaśnić
}

export const heatStops = (palette: PaletteId, map: MapColors | null): string[] => PALETTES[palette].stops ?? (map ? styleStops(map) : FIRE);
