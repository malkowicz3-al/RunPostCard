import { useMemo, type ReactNode } from 'react';
import type { Activity, RunStreams } from '../strava/api';
import { CAMERA_CENTER, DEFAULT_CAMERA, applyCamera, cameraTransform, unapplyCamera, type Camera } from '../lib/camera';
import { DEFAULT_CROWD_LOOK, crowdShare, type Crowd, type CrowdLook } from '../lib/crowd';
import { type Cutout } from '../lib/cutout';
import type { Shot } from '../lib/follow';
import { isoRoute, type IsoRoute as IsoData } from '../lib/isoRoute';
import type { Rect } from '../lib/mapTiles';
import { fitRoute } from '../lib/routePath';
import { TERRAIN_ATTRIBUTION } from '../lib/dem';
import { DEFAULT_FONT, FONTS, fontStack, type FontId } from '../lib/fonts';
import { mix } from '../lib/color';
import { MAP_ATTRIBUTION, type Building, type MapLayers } from '../lib/vectorMap';
import { Buildings3D } from './Buildings3D';
import { Background } from './Background';
import { CrowdRoutes } from './CrowdRoutes';
import { MapBackground } from './MapBackground';
import { buildingColor, lineScale } from './mapStyle';
import { IsoRoute } from './IsoRoute';
import { PhotoBackground } from './PhotoBackground';
import { Route, ROUTE_BOX } from './Route';
import { colorScale, routeLegend, type RouteColor } from './routeColor';
import { RouteLegend } from './RouteLegend';
import { StravaMark } from './StravaMark';
import { SlotNumber, type TextStyle } from './SlotNumber';
import { liveValue } from './liveValue';
import { ALONG_ROUTE, DATA, chartFor, defaultLayout, fitted, followSlot, placeTransform, type LayoutItem, type SlotData } from './slots';
import { THEMES, type MapTheme, type ThemeId } from './themes';
import { Props } from '../world/Props';
import type { Prop } from '../world/decorate';

// Obraz terenu (data URL) i jego prostokąt: płasko w jednostkach płótna mapy, w 3D w jednostkach pocztówki przed kamerą.
export type TerrainImage = { href: string; rect: Rect };

export const terrainImage = ({ href, rect: [x0, y0, x1, y1] }: TerrainImage) => (
  <image href={href} x={x0} y={y0} width={x1 - x0} height={y1 - y0} preserveAspectRatio="none" />
);

// Części karty do składania wideo i podglądu. 'base' = tło i mapa z fakturą (stałe, rysowane raz), 'top' = reszta nad nim (trasa, osoba,
// statystyki); film Follow dzieli 'base' na 'map' (jedzie z kamerą) i 'overlay' (faktura i przyciemnienie, stoją).
export type PostcardPart = 'base' | 'top' | 'map' | 'overlay';
export type PostcardBackground = 'gradient' | 'transparent' | 'map' | 'photo';
// Podpis mapy pionowo przy prawej krawędzi: początek linii bazowej, tekst biegnie w górę.
const ATTRIBUTION_AT: [number, number] = [1056, 1890];

// Dane, które przy wielu biegach rosną z czasem, a nie z kilometrami.
const BY_TIME: SlotData[] = ['time', 'elapsed', 'stopped', 'steps'];

export function Postcard({
  activity,
  crowd,
  crowdLook = DEFAULT_CROWD_LOOK,
  fontCss,
  font = DEFAULT_FONT,
  background = 'gradient',
  map,
  photo,
  theme = 'dark',
  accent,
  streams,
  view = 'flat',
  camera = DEFAULT_CAMERA,
  iso: givenIso,
  refined,
  terrain,
  layout = defaultLayout,
  route = true,
  person,
  routeColor = 'theme',
  textStyle,
  progress: drawn = 1,
  shot,
  glow = 0,
  mapDim = 0,
  props,
  draft = false,
  part,
}: {
  activity: Activity;
  crowd?: Crowd; // wiele biegów (Together): ich trasy zamiast jednej; activity to wtedy ich suma. Stała referencja
  crowdLook?: CrowdLook;
  fontCss?: string;
  font?: FontId;
  background?: PostcardBackground;
  map?: MapLayers;
  photo?: { href: string; dim: number };
  theme?: ThemeId | MapTheme; // obiekt: motyw spoza THEMES (świat World, ADR 0013)
  accent?: string;
  streams?: RunStreams | null;
  view?: 'flat' | '3d';
  camera?: Camera;
  iso?: IsoData | null; // policzone wyżej (ekran i tak go potrzebuje), inaczej liczone tutaj
  refined?: { rect: Rect; layers: MapLayers }; // ostrzejsza mapa przybliżonego fragmentu (płasko lub podłoga 3D)
  terrain?: TerrainImage; // tylko z tłem map: 3D relief zamiast podłogi i brył, płasko cieniowanie nad mapą
  layout?: LayoutItem[];
  route?: boolean; // false: tylko tło i statystyki (np. na własnym zdjęciu)
  person?: Cutout; // wycinanka osoby lub obiektu ze zdjęcia (ADR 0009): przed tym, co zasłania częściowo
  textStyle?: TextStyle; // pogrubienie, kursywa, kontur, cień tekstu danych
  routeColor?: RouteColor; // styl linii trasy; 'theme' lub brak danych: kolor motywu (3D: nachylenie)
  progress?: number; // animacja rysowania (0..1): trasa do tego ułamka, statystyki liczą się w górę (liveValue), wykresy odsłaniają się od lewej; 1 = gotowa pocztówka
  glow?: number; // poświata trasy 0..100; 0 = bez filtra
  mapDim?: number; // przyciemnienie mapy pod trasą 0..100; 0 = bez prostokąta
  props?: Prop[]; // pojazdy świata World: nad mapą i bryłami, pod trasą
  draft?: boolean; // podgląd na ekranie: bez budynków, ścieżek i pojazdów (płynne kadrowanie); eksport rysuje pełną mapę
  part?: PostcardPart; // brak = całość
  shot?: Shot; // klatka filmu Follow (płasko, część 'top'); camera to wtedy kadr końcowy
}) {
  const progress = shot?.progress ?? drawn;
  // Jedna projekcja dla mapy i trasy („scena”).
  const polyline = activity.map.summary_polyline;
  const fit = useMemo(() => (crowd ? crowd.fit : fitRoute(polyline, ROUTE_BOX)), [crowd, polyline]);
  const iso = useMemo(
    () => (view === '3d' && streams && fit ? (givenIso ?? isoRoute(streams, ROUTE_BOX, fit.projection)) : null),
    [view, streams, fit, givenIso],
  );
  const showBase = !part || part === 'base';
  const showMapLayer = showBase || part === 'map';
  const showOverlay = showBase || part === 'overlay';
  const showTop = !part || part === 'top';
  // Follow: trasa przeliczona do kadru końcowego, więc linia, kreska i filtry motywu mają cały czas ten sam rozmiar na ekranie.
  const line = useMemo(() => {
    if (!fit || !shot || shot.camera === camera) return fit;
    const points = fit.points.map((p) => unapplyCamera(camera, applyCamera(shot.camera, p)));
    return { d: `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`, points };
  }, [fit, shot, camera]);
  const showMap = background === 'map' && !!fit && !!map;
  const solid = !!iso && !draft;
  // Podgląd (draft): bez budynków, ścieżek i pojazdów, żeby kadrowanie było płynne także na telefonie.
  // W 3D z bryłami na podłodze są tylko budynki spoza limitu brył (flat).
  const floor = (l: MapLayers): MapLayers =>
    draft ? { ...l, building: undefined, buildings: undefined, path: undefined } : solid && l.buildings ? { ...l, building: l.flat?.map((b) => `M${b.ring.map(([x, y]) => `${x} ${y}`).join('L')}Z`).join('') } : l;
  const vehicles = draft ? undefined : props;
  // Mapa i jej fragment w useMemo: w klatkach animacji zmienia się tylko trasa i liczby, ciężka mapa zostaje tym samym elementem.
  const themeDef = typeof theme === 'string' ? THEMES[theme] : theme;
  const out = useMemo(() => (showMap ? themeDef.render(floor(map!), { accent }) : null), [showMap, themeDef, map, solid, draft, accent]);
  const style = useMemo(() => themeDef.style({ accent }), [themeDef, accent]);
  // Część bez mapy ('top', 'overlay'): same definicje motywu (filtry trasy i liczb, wzory faktury), które normalnie są w scenie.
  const bareDefs = useMemo(() => (showMap && !showMapLayer ? themeDef.render({}, { accent }).scene : null), [showMap, showMapLayer, themeDef, accent]);
  const thin = lineScale(refined?.layers.mpu);
  const relief = out ? terrain : undefined;
  // Bryły ze środkiem w ostrzejszym fragmencie biorą obrysy z niego, pozostałe z mapy bazowej.
  const buildings = useMemo((): Building[] | null => {
    if (!solid || !(map?.buildings || refined?.layers.buildings)) return null;
    const base = map?.buildings ?? [];
    if (!refined) return base;
    const [x0, y0, x1, y1] = refined.rect;
    const inside = ({ ring }: Building) => {
      const x = ring.reduce((sum, [px]) => sum + px, 0) / ring.length;
      const y = ring.reduce((sum, [, py]) => sum + py, 0) / ring.length;
      return x >= x0 && x <= x1 && y >= y0 && y <= y1;
    };
    return [...base.filter((b) => !inside(b)), ...(refined.layers.buildings ?? []).filter(inside)];
  }, [solid, map, refined]);
  const lineColor = useMemo(
    () => colorScale(routeColor, streams, activity.max_heartrate) ?? undefined,
    [routeColor, streams, activity.max_heartrate],
  );
  const legend = useMemo(() => (route && fit ? routeLegend(routeColor, streams) : null), [route, fit, routeColor, streams]);
  const text = out?.text ?? { color: '#ffffff' };
  const { weight, scale } = FONTS[font];
  // Własne tło warstwy zakrywa mapę podstawową w prostokącie; defs motywu (filtry, wzory) są już w scene.
  const refinedMap = useMemo(
    () =>
      out &&
      showMapLayer &&
      refined && (
        <>
          <defs>
            <clipPath id="refined-clip">
              <rect
                x={refined.rect[0]}
                y={refined.rect[1]}
                width={refined.rect[2] - refined.rect[0]}
                height={refined.rect[3] - refined.rect[1]}
              />
            </clipPath>
          </defs>
          <g clipPath="url(#refined-clip)">
            {themeDef.floor ? (
              themeDef.floor(floor(refined.layers), refined.rect)
            ) : (
              <MapBackground layers={floor(refined.layers)} style={style} rect={refined.rect} />
            )}
          </g>
        </>
      ),
    [out, showMapLayer, refined, style, solid, draft, themeDef],
  );

  const behind = background === 'photo' && !!photo && !!person;
  // Linia podziału trasy („obręcz”): środek obrysu trasy po kamerze; klip poza grupą kamery, więc przy obrocie linia zostaje pozioma.
  // Płasko przy obrocie: zakres y punktów trasy na ekranie (środek obrysu przed obrotem nie wystarcza).
  const midOf = (ys: number[]) => (ys.reduce((m, y) => Math.min(m, y), Infinity) + ys.reduce((m, y) => Math.max(m, y), -Infinity)) / 2;
  const mid = iso
    ? applyCamera(camera, [CAMERA_CENTER[0], midOf(iso.points.map(([, y]) => y))])[1]
    : fit && fit.points.length
      ? midOf(fit.points.map((p) => applyCamera(camera, p)[1]))
      : applyCamera(camera, [CAMERA_CENTER[0], 0])[1];
  // Za obiektem zawsze tylko górna część trasy; statystyki zawsze przed (decyzja właściciela, ADR 0009).
  const splitRoute = route && behind;
  const clipped = (part: 'behind' | 'front' | undefined, node: ReactNode) =>
    part ? <g clipPath={`url(#route-${part})`}>{node}</g> : node;
  const routeInner = (part?: 'behind' | 'front') =>
    iso
      ? route &&
        clipped(
          part,
          <g transform={cameraTransform(camera)}>
            <IsoRoute
              iso={iso}
              flat={out?.route.stroke}
              filter={out?.route.filter}
              dash={out?.route.dash}
              zoom={camera.zoom}
              onSurface={!!relief}
              color={lineColor}
              progress={progress}
              gradientId={part === 'front' ? 'iso-curtain-grad-front' : undefined}
            />
          </g>,
        )
      : fit &&
        route &&
        clipped(part, <g transform={cameraTransform(camera)}>{crowd ? <CrowdRoutes {...out?.route} crowd={crowd} look={crowdLook} map={out && { accent: out.route.stroke, background: mix(style.background, '#000000', mapDim / 100) }} zoom={camera.zoom} progress={progress} /> : <Route {...out?.route} d={line!.d} zoom={camera.zoom} points={line!.points} color={lineColor} progress={progress} />}</g>);
  const routeLayer = (part?: 'behind' | 'front') => {
    const node = routeInner(part);
    return glow > 0 && node ? <g filter="url(#route-glow)">{node}</g> : node;
  };
  // Follow: w trakcie rośnie jedno pole, pozostałe dochodzą na końcu (decyzja właściciela).
  const liveSlot = shot && followSlot(layout, activity, streams);
  const slotNode = (item: LayoutItem) => {
    const value = DATA[item.slot.data].value(activity);
    const chart = chartFor(item, streams); // sprawdza box i streams
    if (chart) {
      const node = (
        <chart.Component
          key={item.slot.id}
          box={item.box!}
          streams={streams!}
          activity={activity}
          label={chart.label}
          value={value}
          scale={scale}
        />
      );
      if (progress >= 1 || item.slot.form === 'number' || !ALONG_ROUTE.has(item.slot.form)) return node;
      // Wykres odsłania się od lewej razem z trasą; zapas, bo podpisy wychodzą trochę poza box.
      const { x0, y0, x1, y1 } = item.box!;
      const id = `slot-clip-${item.slot.id}`;
      return (
        <g key={item.slot.id}>
          <clipPath id={id}>
            <rect x={x0 - 40} y={y0 - 100} width={(x1 - x0 + 80) * Math.max(0, progress)} height={y1 - y0 + 200} />
          </clipPath>
          <g clipPath={`url(#${id})`}>{node}</g>
        </g>
      );
    }
    // Rozmiar z wartości końcowej, żeby rosnąca liczba nie skakała.
    const { size, labelSize, label } = fitted(item, value, scale);
    const { data } = item.slot;
    const p = !crowd ? progress : crowdLook.numbers === 'fixed' ? 1 : crowdShare(crowd, progress, crowdLook.timing, BY_TIME.includes(data) ? 'time' : 'distance');
    const shown = p < 1 ? liveValue(data, activity, streams, p) : value;
    return (
      <SlotNumber
        key={item.slot.id}
        x={item.x}
        y={item.y}
        size={size}
        scale={scale}
        anchor={item.anchor}
        labelPos={item.labelPos}
        labelSize={labelSize}
        label={label}
        value={shown}
        look={textStyle}
      />
    );
  };

  return (
    <svg
      className="postcard"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1080 1920"
      fontFamily={fontStack(font)}
      fontWeight={weight}
    >
      {fontCss && <style>{fontCss}</style>}
      {bareDefs && <defs>{bareDefs}</defs>}
      {showBase && background === 'photo' && photo && <PhotoBackground {...photo} />}
      {behind && (
        <defs>
          {splitRoute && (
            <>
              <clipPath id="route-behind">
                <rect x={-1e5} y={-1e5} width={2e5} height={1e5 + mid} />
              </clipPath>
              <clipPath id="route-front">
                <rect x={-1e5} y={mid} width={2e5} height={1e5} />
              </clipPath>
            </>
          )}
          {/* Ten sam wynik co czarny prostokąt Dim z opacity = dim, bez ponownego liczenia wycinanki. */}
          <filter id="person-dim" colorInterpolationFilters="sRGB">
            <feComponentTransfer>
              <feFuncR type="linear" slope={1 - photo.dim} />
              <feFuncG type="linear" slope={1 - photo.dim} />
              <feFuncB type="linear" slope={1 - photo.dim} />
            </feComponentTransfer>
          </filter>
        </defs>
      )}
      {glow > 0 && route && (
        <defs>
          {/* Jak Glow z motywu Neon; obszar = płótno, bo procent obrysu ucina albo chowa prostą trasę (zerowa wysokość). */}
          <filter id="route-glow" filterUnits="userSpaceOnUse" x={0} y={0} width={1080} height={1920}>
            <feGaussianBlur in="SourceGraphic" stdDeviation={4 + glow * 0.14} result="glow" />
            <feMerge>
              <feMergeNode in="glow" />
              {glow > 50 && <feMergeNode in="glow" />}
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
      )}
      {showBase && background === 'gradient' && <Background />}
      {iso ? (
        <g>
          {showBase && (
          <>
          {out && <rect width={1080} height={1920} fill={style.background} />}
          <g transform={cameraTransform(camera)}>
            {relief && terrainImage(relief)}
            {out && !relief && (
              // Podłoga 3D: ta sama mapa co w widoku płaskim, przekształcona macierzą izometrii; poza płótnem dochodzi fragment refined.
              <g transform={`matrix(${iso.matrix.join(' ')})`}>
                {out.scene}
                {refinedMap}
              </g>
            )}
            {out && !relief && vehicles && <Props props={vehicles} matrix={iso.matrix} layer="ground" />}
            {out && !relief && buildings && (
              <Buildings3D
                buildings={buildings}
                matrix={iso.matrix}
                pxPerM={iso.pxPerM}
                color={thin < 1 && style.buildings3d !== 'tower' ? buildingColor(style, thin) : style.colors.building}
                fill={style.fills?.building}
                filter={style.filters?.building}
                shape={style.buildings3d}
                accent={style.colors.mid}
                thin={thin}
              />
            )}
            {out && !relief && vehicles && <Props props={vehicles} matrix={iso.matrix} layer="sky" />}
          </g>
          {/* Faktura papieru w przestrzeni płótna (jak w widoku płaskim), nie na pochylonej i powiększanej podłodze. */}
          {out?.overlay}
          {out && mapDim > 0 && <rect width={1080} height={1920} fill="#000" opacity={mapDim / 100} />}
          </>
          )}
          {showTop && (!behind || splitRoute) && routeLayer(splitRoute ? 'behind' : undefined)}
        </g>
      ) : (
        <g>
          {/* Przesunięta kamera odsłania obszar poza płótnem, zanim dojdą kafelki: tło motywu zamiast pustki. */}
          {showMapLayer && (
          <>
          {out && <rect {...(part === 'map' ? { x: -1080, y: -1920, width: 3240, height: 5760 } : { width: 1080, height: 1920 })} fill={style.background} />}
          <g transform={cameraTransform(camera)}>
            {out?.scene}
            {refinedMap}
            {relief && terrainImage(relief)}
            {out && vehicles && <Props props={vehicles} />}
          </g>
          </>
          )}
          {showOverlay && (
          <>
          {out?.overlay}
          {out && mapDim > 0 && <rect width={1080} height={1920} fill="#000" opacity={mapDim / 100} />}
          </>
          )}
          {showTop && (!behind || splitRoute) && routeLayer(splitRoute ? 'behind' : undefined)}
        </g>
      )}
      {showTop && behind && (
        <>
          <g filter="url(#person-dim)">{terrainImage(person)}</g>
          {routeLayer(splitRoute ? 'front' : undefined)}
        </>
      )}
      {textStyle?.shadow && (
        <defs>
          <filter id="text-shadow" x="-10%" y="-10%" width="120%" height="130%">
            <feDropShadow dx={0} dy={6} stdDeviation={8} floodColor="#000000" floodOpacity={0.55} />
          </filter>
        </defs>
      )}
      {showTop && (
      <>
      <g color={text.color} filter={text.filter}>
        <g fontStyle={textStyle?.italic ? 'italic' : undefined} filter={textStyle?.shadow ? 'url(#text-shadow)' : undefined}>
          {layout.map((item) => (
            <g key={item.slot.id} transform={placeTransform(item)} opacity={shot && item !== liveSlot ? shot.reveal : undefined}>
              {slotNode(item)}
            </g>
          ))}
        </g>
      </g>
      <StravaMark x={60} y={1820} variant={out?.mark} />
      {legend && <RouteLegend legend={legend} color={text.color} />}
      {out && (
        <text
          transform={`translate(${ATTRIBUTION_AT.join(' ')}) rotate(-90)`}
          fontSize={18}
          fontWeight={600}
          fontFamily="system-ui, sans-serif"
          fill={text.color}
          opacity={0.6}
        >
          {relief ? `${MAP_ATTRIBUTION} · ${TERRAIN_ATTRIBUTION}` : MAP_ATTRIBUTION}
        </text>
      )}
      </>
      )}
    </svg>
  );
}
