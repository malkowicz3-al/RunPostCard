import { DRAW_S, HOLD_S, drawFrame, renderFrames, type FrameOptions, type Under } from './animate';
import { DEFAULT_CAMERA, applyCamera, cameraDelta } from './camera';
import { serialize } from './exportPng';
import type { FollowFilm } from './follow';

type Frame = FrameOptions['frame'];
type Progress = { onProgress?: (done: number) => void; signal?: AbortSignal; base?: Frame; follow?: FollowLayers };
// Follow: frame dostaje wtedy czas filmu 0..1; map i overlay to warstwy karty (część 'map' bez kamery i 'overlay').
export type FollowLayers = { film: FollowFilm; map: () => SVGSVGElement; overlay: () => SVGSVGElement };

const MAX_SCENE_PX = 16e6; // granica płótna w Safari na iPhonie (16,7 mln px)
const BLEND = 0.15; // na początku i końcu ruchu obraz sceny przechodzi w dokładny kadr końcowy (base)

const MP4 = { width: 1080, height: 1920, fps: 30, bitrate: 8e6 };

const canvasOf = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h });

// Bez ładowania Mediabunny: sam WebCodecs mówi, czy zakoduje H.264 w 1080x1920.
export async function canEncodeMp4(): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined') return false;
  try {
    const { supported } = await VideoEncoder.isConfigSupported({
      // H.264 High, poziom 4.0: najniższy, który mieści 1080x1920 (8160 makrobloków) przy 30 kl./s.
      codec: 'avc1.640028',
      width: MP4.width,
      height: MP4.height,
      bitrate: MP4.bitrate,
      framerate: MP4.fps,
    });
    return !!supported;
  } catch {
    return false;
  }
}

// Mapa całego obszaru filmu narysowana raz, w ostrości największego zbliżenia; w klatce tylko przekształcona kamerą.
async function followUnder({ film, map, overlay }: FollowLayers, base: HTMLCanvasElement, layers: HTMLCanvasElement[], signal?: AbortSignal): Promise<Under> {
  signal?.throwIfAborted();
  const [x0, y0, x1, y1] = film.area;
  const scale = Math.min(film.zoom, Math.sqrt(MAX_SCENE_PX / ((x1 - x0) * (y1 - y0))));
  const scene = canvasOf(Math.floor((x1 - x0) * scale), Math.floor((y1 - y0) * scale));
  const texture = canvasOf(MP4.width, MP4.height);
  // Połowa rozmiaru na szerokie kadry: zmniejszanie ponad 2 razy migocze, a imageSmoothingQuality 'high' liczy się od nowa w każdej klatce (2x wolniej).
  const half = canvasOf(scene.width / 2, scene.height / 2);
  layers.push(scene, half, texture);
  await drawFrame(serialize(map(), film.area, scale), scene);
  signal?.throwIfAborted();
  half.getContext('2d')!.drawImage(scene, 0, 0, half.width, half.height);
  await drawFrame(overlay(), texture, undefined, true);
  return (ctx, t) => {
    const { camera, near } = film.shot(t);
    if (near > 0) {
      const [a, b, c, d] = cameraDelta(DEFAULT_CAMERA, camera);
      const [e, f] = applyCamera(camera, [x0, y0]);
      ctx.save();
      ctx.setTransform(a, b, c, d, e, f);
      ctx.drawImage(camera.zoom * 2 <= scale ? half : scene, 0, 0, x1 - x0, y1 - y0);
      ctx.restore();
      ctx.drawImage(texture, 0, 0);
    }
    if (near < BLEND) {
      ctx.globalAlpha = 1 - near / BLEND;
      ctx.drawImage(base, 0, 0);
      ctx.globalAlpha = 1;
    }
  };
}

// base: stała część karty (mapa) rysowana raz do osobnego płótna; frame wtedy daje tylko to, co się zmienia.
export async function encodeMp4(frame: Frame, { onProgress, signal, base, follow }: Progress): Promise<Blob> {
  const { Output, Mp4OutputFormat, BufferTarget, CanvasSource } = await import('mediabunny');
  const canvas = canvasOf(MP4.width, MP4.height);
  const baseCanvas = base ? canvasOf(MP4.width, MP4.height) : undefined;
  const layers: HTMLCanvasElement[] = baseCanvas ? [baseCanvas] : [];
  const target = new BufferTarget();
  // fastStart: indeks na początku pliku, telefony i aplikacje odtwarzają od razu.
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const source = new CanvasSource(canvas, { codec: 'avc', bitrate: MP4.bitrate });
  output.addVideoTrack(source, { frameRate: MP4.fps });
  await output.start();
  try {
    if (base && baseCanvas) await drawFrame(base(1), baseCanvas);
    const under = baseCanvas && (follow ? await followUnder(follow, baseCanvas, layers, signal) : (ctx: CanvasRenderingContext2D) => ctx.drawImage(baseCanvas, 0, 0));
    const timing = follow ? { seconds: follow.film.seconds, holdSeconds: 0, ease: (t: number) => t } : { seconds: DRAW_S, holdSeconds: HOLD_S };
    await renderFrames({ frame, canvas, fps: MP4.fps, ...timing, onProgress, signal, under }, (i) => source.add(i / MP4.fps, 1 / MP4.fps));
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  } finally {
    canvas.width = 0; // pamięć płótna od razu, nie przy GC
    for (const layer of layers) layer.width = 0;
  }
  return new Blob([target.buffer!], { type: 'video/mp4' });
}
