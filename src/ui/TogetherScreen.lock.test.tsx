import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { mockActivities } from '../dev/mockActivities';

// Jak w PostcardScreen.lock.test: każdy stan „false” startuje jako true, więc ekran renderuje się w trakcie eksportu.
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return { ...react, useState: (init: unknown) => react.useState(init === false ? true : init) };
});
const { TogetherScreen } = await import('./TogetherScreen');

it('w trakcie eksportu strzałki tygodni i heat mapa są zablokowane', () => {
  const html = renderToStaticMarkup(<TogetherScreen runs={mockActivities().slice(-7)} period="week" onBack={() => {}} />);
  expect(html).toMatch(/<div class="week-nav" inert="">/);
  expect(html).toMatch(/<section class="panel-section" inert=""><h3 class="panel-heading">Heat map/);
});
