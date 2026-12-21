import { afterEach, expect, it, vi } from 'vitest';
import { pngBlob } from './exportPng';

afterEach(() => vi.unstubAllGlobals());

it('PNG 2160x3840 z tym samym układem płótna', async () => {
  const attrs: Record<string, string> = {};
  const svg = { cloneNode: () => ({ setAttribute: (k: string, v: string) => (attrs[k] = v) }) } as unknown as SVGSVGElement;
  let drawn: unknown[] = [];
  const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: (_: unknown, ...box: number[]) => (drawn = box) }), toBlob: (done: (b: Blob) => void) => done(new Blob(['png'])) };
  vi.stubGlobal('XMLSerializer', class { serializeToString = () => '<svg/>'; });
  vi.stubGlobal('Image', class { decode = async () => {}; });
  vi.stubGlobal('document', { createElement: () => canvas });
  await pngBlob(svg);
  expect(attrs).toEqual({ width: '2160', height: '3840' }); // viewBox bez zmian
  expect(drawn).toEqual([0, 0, 2160, 3840]);
});
