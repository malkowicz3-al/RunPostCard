import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { mockActivities } from '../dev/mockActivities';

// Bez DOM nie da się kliknąć Download: każdy stan „false” startuje jako true, więc ekran renderuje się w trakcie eksportu i edycji układu.
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return { ...react, useState: (init: unknown) => react.useState(init === false ? true : init) };
});
const { PostcardScreen } = await import('./PostcardScreen');

it('w trakcie eksportu karta i wybory są zablokowane, działa tylko powrót, arkusz i Download', () => {
  const html = renderToStaticMarkup(<PostcardScreen activity={mockActivities()[0]} onBack={() => {}} onSessionExpired={() => {}} />);
  const open: { tag: string; inert: boolean }[] = [];
  const free: string[] = [];
  let locked = 0;
  for (const [, close, tag, attrs] of html.matchAll(/<(\/?)([a-zA-Z0-9]+)((?:[^>"]|"[^"]*")*)>/g)) {
    if (close) {
      open.pop();
      continue;
    }
    const inert = !!open.at(-1)?.inert || / inert=/.test(attrs);
    if (tag === 'button' || (tag === 'input' && !/ hidden=/.test(attrs)) || / tabindex="0"/i.test(attrs)) {
      if (inert) locked++;
      else free.push(/class="([^"]*)"/.exec(attrs)?.[1] ?? '');
    }
    if (!['input', 'img', 'br'].includes(tag)) open.push({ tag, inert });
  }
  expect(open).toEqual([]);
  expect(locked).toBeGreaterThan(10);
  expect(free.sort()).toEqual(['primary', 'style-fab', 'text-button', 'text-button sheet-close']);
});
