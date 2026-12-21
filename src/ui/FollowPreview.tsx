import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { DEFAULT_CAMERA, applyCamera, cameraDelta } from '../lib/camera';
import type { FollowFilm } from '../lib/follow';
import { serialize } from '../lib/exportPng';
import { Postcard } from '../postcard/Postcard';
import { offscreenFrames } from './ExportControls';
import { usePreviewProgress } from './usePreviewProgress';

type Props = ComponentProps<typeof Postcard>;
const MAX_LAYER_PX = 8e6; // piksele urządzenia: większa warstwa na telefonie rozmywa się albo znika
const FRAME_PX = 480; // największa szerokość ramki podglądu (styles.css)

// Podgląd filmu Follow: uproszczona mapa jako jeden obraz przesuwany przez CSS, nad nią stała faktura (obraz) i żywa trasa z liczbami.
// fallback: nieruchoma karta, dopóki obrazy nie są gotowe; film rusza dopiero wtedy, więc zawsze od zbliżenia na start.
export function FollowPreview({ props, film, fallback }: { props: Props; film: FollowFilm; fallback: ReactNode }) {
  const [layers, setLayers] = useState<{ map: string; overlay: string } | null>(null);
  const t = usePreviewProgress(!!layers, film.seconds);
  const { map, refined, terrain, theme, accent, mapDim, font, fontCss } = props;

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    // Osobne zadanie: flushSync nie może działać w efekcie Reacta. Opóźnienie: suwak Map dim i kolor zmieniają się seriami.
    const timer = setTimeout(async () => {
      try {
        for (const part of ['map', 'overlay'] as const) {
          const frames = offscreenFrames(() => <Postcard {...props} camera={DEFAULT_CAMERA} part={part} draft />);
          try {
            urls.push(URL.createObjectURL(new Blob([serialize(frames.frameAt(1), part === 'map' ? film.area : undefined)], { type: 'image/svg+xml;charset=utf-8' })));
          } finally {
            frames.unmount();
          }
        }
        await Promise.all(urls.map((src) => Object.assign(new Image(), { src }).decode()));
        if (!cancelled) setLayers({ map: urls[0], overlay: urls[1] });
      } catch {
        // Bez obrazów zostaje nieruchoma pocztówka.
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      setLayers(null);
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [map, refined, terrain, theme, accent, mapDim, font, fontCss, film]);

  if (!layers || t === undefined) return fallback;
  const shot = film.shot(t);
  const [x0, y0, x1, y1] = film.area;
  // Obraz ułożony od razu w największym zbliżeniu, więc CSS go tylko zmniejsza i zostaje ostry (do granicy pikseli).
  const pxPerUnit = (Math.min(FRAME_PX, innerWidth) * devicePixelRatio) / 1080;
  const size = Math.min(film.zoom, Math.sqrt(MAX_LAYER_PX / ((x1 - x0) * (y1 - y0))) / pxPerUnit);
  const [w, h] = [(x1 - x0) * size, (y1 - y0) * size];
  const [a, b, c, d] = cameraDelta(DEFAULT_CAMERA, shot.camera).map((v) => v / size);
  const [e, f] = applyCamera(shot.camera, [x0, y0]);
  return (
    <>
      <img
        className="postcard-base"
        src={layers.map}
        alt=""
        style={{
          width: `${w / 10.8}%`,
          height: `${h / 19.2}%`,
          maxWidth: 'none',
          transform: `translate(${(e / w) * 100}%, ${(f / h) * 100}%) matrix(${a}, ${b}, ${c}, ${d}, 0, 0)`,
        }}
      />
      <img className="postcard-base" src={layers.overlay} alt="" />
      <Postcard {...props} camera={film.final} shot={shot} part="top" draft />
    </>
  );
}
