import { useEffect, useRef, useState, type ComponentProps, type ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { download, pngBlob } from '../lib/exportPng';
import type { FollowFilm } from '../lib/follow';
import { canEncodeMp4, encodeMp4 } from '../lib/encodeVideo';
import type { Postcard, PostcardPart } from '../postcard/Postcard';

export type Details = Partial<ComponentProps<typeof Postcard>>;
type Prepare = (signal: AbortSignal) => Promise<Details | null>;

// Szczegóły mapy pliku: bez nich (błąd sieci) plik i tak powstaje z mapą z podglądu; odrzucenie tylko po Cancel.
export async function prepareDetails(prepare: Prepare | undefined, signal: AbortSignal): Promise<{ details?: Details; failed: boolean }> {
  try {
    const details = await prepare?.(signal);
    signal.throwIfAborted();
    return { details: details ?? undefined, failed: false };
  } catch {
    signal.throwIfAborted();
    return { failed: true };
  }
}

// Karta renderowana poza ekranem (odłączony div): frameAt(p) zwraca SVG klatki z postępem p.
export function offscreenFrames(render: (p: number) => ReactElement) {
  const host = document.createElement('div');
  const root = createRoot(host);
  const frameAt = (p: number) => {
    flushSync(() => root.render(render(p)));
    return host.querySelector('svg')!;
  };
  return { frameAt, unmount: () => root.unmount() };
}

// Download: PNG (zdjęcie) albo MP4 (animacja), jedyne formaty, które przyjmuje Strava; pasek postępu, Cancel i Share.
// Wspólne dla pocztówki i widoku „Together”. frame: karta z postępem, renderowana poza ekranem w pełnej szczegółowości (podgląd bywa uproszczony).
// resetKey: zmiana karty unieważnia plik do udostępnienia.
// iPhone i iPad: arkusz udostępniania zamiast pobrania, bo pobranie trafia do Plików, a z arkusza „Zachowaj obrazek/wideo”
// zapisuje prosto do Zdjęć (stamtąd dodaje się je do aktywności w Stravie). Android zostaje przy pobraniu (trafia do galerii),
// bo jego arkusz zwykle nie ma zapisu. iPadOS przedstawia się jak Mac, stąd maxTouchPoints.
export const savesViaShare = (ua: string, platform: string, touchPoints: number, canShare: boolean) =>
  canShare && (/iP(hone|ad|od)/.test(ua) || (platform === 'MacIntel' && touchPoints > 1));

export function ExportControls({
  name,
  frame,
  prepare,
  resetKey,
  disabled,
  onBusy,
  mode,
  layered,
  follow,
}: {
  name: string; // nazwa pliku bez rozszerzenia
  frame: (p: number, part?: PostcardPart, details?: Details) => ReactElement; // part: tylko przy layered
  prepare?: Prepare; // szczegóły mapy wczytywane dopiero po kliknięciu; null = podgląd ma już wszystko
  resetKey: unknown;
  disabled: boolean;
  onBusy?: (busy: boolean) => void; // plik w trakcie
  mode: 'still' | 'animation'; // still: PNG; animation: MP4
  layered?: boolean; // wideo: stała część karty (frame(p, 'base')) rysowana raz, w klatkach tylko frame(p, 'top')
  follow?: FollowFilm; // wideo jako film Follow (wymaga layered); frame dostaje dla 'top' czas filmu zamiast postępu
}) {
  const [exportFailed, setExportFailed] = useState<string | null>(null); // format, którego nie udało się zrobić
  const [encoding, setEncoding] = useState<{ label: string; pct?: number } | null>(null); // null = nie trwa
  const [detailsMissing, setDetailsMissing] = useState(false);
  const encodeAbort = useRef<AbortController | null>(null);
  const [shareFile, setShareFile] = useState<File | null>(null);
  const [mp4Ok, setMp4Ok] = useState(false);

  // Plik do udostępnienia dotyczy karty z chwili eksportu; po zmianie już nie.
  useEffect(() => {
    setShareFile(null);
    setDetailsMissing(false);
  }, [resetKey, mode]);

  // Po eksporcie fokus na Share, a bez niego z powrotem na Download (był wyłączony w trakcie).
  const shareRef = useRef<HTMLButtonElement>(null);
  const wasEncoding = useRef(false);
  useEffect(() => {
    if (encoding) wasEncoding.current = true;
    else if (wasEncoding.current) {
      wasEncoding.current = false;
      (shareRef.current ?? document.querySelector<HTMLButtonElement>('.download > button'))?.focus();
    }
  }, [encoding]);

  const busy = encoding !== null;
  useEffect(() => onBusy?.(busy), [busy]);

  useEffect(() => {
    canEncodeMp4().then(setMp4Ok);
  }, []);
  useEffect(() => () => encodeAbort.current?.abort(), []);

  const save = (file: File) => {
    if (!savesViaShare(navigator.userAgent, navigator.platform, navigator.maxTouchPoints, !!navigator.canShare?.({ files: [file] })))
      return download(file, file.name);
    setShareFile(file);
    // Arkusz od razu, póki przeglądarka uznaje kliknięcie (krótki PNG); po dłuższym wczytywaniu mapy albo MP4 zostaje przycisk Save or share.
    navigator.share({ files: [file] }).catch(() => {});
  };

  const still = mode === 'still';
  const creating = still ? 'Creating image…' : 'Creating video…';

  // Karta renderowana poza ekranem (odłączony div); details: szczegółowa mapa pliku.
  const makePng = (details?: Details) => {
    const frames = offscreenFrames((p) => frame(p, undefined, details));
    return Promise.resolve()
      .then(() => pngBlob(frames.frameAt(1)))
      .finally(frames.unmount);
  };

  const makeVideo = async (signal: AbortSignal, details?: Details) => {
    const frames = offscreenFrames((p) => frame(p, layered ? 'top' : undefined, details));
    const base = layered ? offscreenFrames((p) => frame(p, 'base', details)) : null;
    const map = follow ? offscreenFrames((p) => frame(p, 'map', details)) : null;
    const overlay = follow ? offscreenFrames((p) => frame(p, 'overlay', details)) : null;
    // Stan tylko przy zmianie pełnego procentu, nie w każdej klatce.
    const onProgress = (done: number) => {
      const pct = Math.floor(done * 100);
      setEncoding((e) => (e && e.pct !== pct ? { ...e, pct } : e));
    };
    try {
      return await encodeMp4(frames.frameAt, { onProgress, signal, base: base?.frameAt, follow: follow && { film: follow, map: () => map!.frameAt(1), overlay: () => overlay!.frameAt(1) } });
    } finally {
      frames.unmount();
      base?.unmount();
      map?.unmount();
      overlay?.unmount();
    }
  };

  const downloadFile = async () => {
    const abort = new AbortController();
    const { signal } = abort;
    encodeAbort.current = abort;
    setExportFailed(null);
    setDetailsMissing(false);
    setShareFile(null);
    setEncoding({ label: prepare ? 'Loading map details…' : creating });
    const make = (details?: Details) => (still ? makePng(details) : makeVideo(signal, details));
    try {
      const { details, failed } = await prepareDetails(prepare, signal);
      setDetailsMissing(failed);
      setEncoding({ label: creating, pct: still ? undefined : 0 });
      // Rysowanie dużej mapy blokuje stronę na chwilę: najpierw napis.
      if (details) await new Promise((resolve) => setTimeout(resolve, 50));
      signal.throwIfAborted();
      const blob = await make(details).catch((e) => {
        if (signal.aborted || !details) throw e;
        // Za duży rysunek dla tej przeglądarki (np. pamięć telefonu): plik z mapą z podglądu zamiast żadnego.
        setDetailsMissing(true);
        return make();
      });
      if (signal.aborted) return; // Cancel w chwili domykania pliku
      save(new File([blob], `${name}.${still ? 'png' : 'mp4'}`, { type: still ? 'image/png' : 'video/mp4' }));
    } catch {
      if (!signal.aborted) setExportFailed(still ? 'PNG' : 'video');
    } finally {
      if (encodeAbort.current === abort) {
        encodeAbort.current = null;
        setEncoding(null);
      }
    }
  };

  const share = () => {
    // Anulowanie arkusza udostępniania to też odrzucenie: bez komunikatu.
    if (shareFile) navigator.share({ files: [shareFile] }).catch(() => {});
  };

  return (
    <>
      <div className="download">
        <button className="primary" disabled={disabled || busy || (!still && !mp4Ok)} onClick={downloadFile}>
          {still ? 'Download image' : 'Download video'}
        </button>
      </div>
      {!still && !mp4Ok && <p className="hint">Video needs a browser that can encode H.264 (WebCodecs).</p>}
      {encoding !== null && (
        <div className="encoding">
          <span role="status">{encoding.label}</span>
          <progress value={encoding.pct} max={100} aria-label="Progress" />
          {encoding.pct !== undefined && <span aria-hidden="true">{encoding.pct}%</span>}
          <button autoFocus onClick={() => encodeAbort.current?.abort()}>
            Cancel
          </button>
        </div>
      )}
      {shareFile && encoding === null && (
        <button ref={shareRef} onClick={share}>
          Save or share
        </button>
      )}
      {detailsMissing && !exportFailed && (
        <p className="error" role="status">
          Could not add the map details. The file has the simpler map; try again for the full one.
        </p>
      )}
      {exportFailed && <p className="error">Could not create the {exportFailed}.</p>}
    </>
  );
}
