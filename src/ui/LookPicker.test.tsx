import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { mockActivities } from '../dev/mockActivities';
import { LookPicker, type Look } from './LookPicker';

const noop = () => {};
const picker = (look: Look) =>
  renderToStaticMarkup(
    <LookPicker
      polyline={mockActivities()[0].map.summary_polyline}
      hasRoute
      look={look}
      onLook={noop}
      accent="#ff2bd6"
      onAccent={noop}
      onPhotoFile={noop}
      worldVariant="violet"
      onWorldVariant={noop}
      onNewWorld={noop}
      gymIndex={0}
      onGymIndex={noop}
    />,
  );

describe('LookPicker World', () => {
  it('przycisk New world tylko przy World, bez wyboru stylu', () => {
    const svg = picker('world');
    expect(svg).not.toContain('World style');
    expect(svg).toContain('New world');
    expect(picker('dark')).not.toContain('New world');
  });

  it('kolory tylko przy World; bez sekcji Gradient i Scenery', () => {
    expect(picker('world')).toContain('aria-label="Color: Violet"');
    expect(picker('dark')).not.toContain('aria-label="Color: Violet"');
    for (const look of ['world', 'dark', 'gradient', 'transparent'] as Look[]) {
      expect(picker(look)).not.toContain('>Gradient<');
      expect(picker(look)).not.toContain('>Scenery<');
    }
  });
});
