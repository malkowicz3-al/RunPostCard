import { useEffect, useState } from 'react';
import { previewProgress } from '../lib/animate';

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Podgląd animacji na ekranie (bez pliku): ten sam przebieg co eksport, w pętli.
// Ok. 30 kl./s wystarcza; zatrzymany albo „ogranicz ruch” w systemie = gotowa karta (progress pominięty).
// seconds: film Follow, wynik to jego czas 0..1 (bez wygładzania i pauzy, które film ma w sobie).
export function usePreviewProgress(playing: boolean, seconds?: number): number | undefined {
  const [p, setP] = useState<number>();
  useEffect(() => {
    if (!playing || reducedMotion()) return setP(undefined);
    const start = performance.now();
    let last = 0;
    let raf = requestAnimationFrame(function loop(now) {
      raf = requestAnimationFrame(loop);
      if (now - last < 33) return;
      last = now;
      setP(seconds ? ((now - start) / 1000 / seconds) % 1 : previewProgress(now - start));
    });
    return () => cancelAnimationFrame(raf);
  }, [playing, seconds]);
  return p;
}
