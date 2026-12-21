import { describe, expect, it } from 'vitest';
import { prepareDetails, savesViaShare } from './ExportControls';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36';

describe('prepareDetails', () => {
  const details = { map: { mpu: 10 } };

  it('zwraca szczegóły; bez przygotowania i przy null zostaje mapa z podglądu', async () => {
    const { signal } = new AbortController();
    expect(await prepareDetails(async () => details, signal)).toEqual({ details, failed: false });
    expect(await prepareDetails(async () => null, signal)).toEqual({ details: undefined, failed: false });
    expect(await prepareDetails(undefined, signal)).toEqual({ details: undefined, failed: false });
  });

  it('błąd sieci: plik powstaje, ale z informacją', async () => {
    expect(await prepareDetails(() => Promise.reject(new Error('network')), new AbortController().signal)).toEqual({ failed: true });
  });

  it('Cancel odrzuca, także gdy szczegóły zdążyły się wczytać', async () => {
    const abort = new AbortController();
    const late = prepareDetails(async () => (abort.abort(), details), abort.signal);
    await expect(late).rejects.toThrow();
    await expect(prepareDetails(() => Promise.reject(new Error('x')), abort.signal)).rejects.toThrow();
  });
});

describe('savesViaShare', () => {
  it('iPhone i iPad (iPadOS jak Mac z dotykiem): arkusz udostępniania', () => {
    expect(savesViaShare(IPHONE, 'iPhone', 5, true)).toBe(true);
    expect(savesViaShare(MAC, 'MacIntel', 5, true)).toBe(true);
  });

  it('Android, Mac bez dotyku i brak canShare: zwykłe pobranie', () => {
    expect(savesViaShare(ANDROID, 'Linux armv8l', 5, true)).toBe(false);
    expect(savesViaShare(MAC, 'MacIntel', 0, true)).toBe(false);
    expect(savesViaShare(IPHONE, 'iPhone', 5, false)).toBe(false);
  });
});
