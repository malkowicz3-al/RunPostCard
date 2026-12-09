import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { mockActivities, mockStreams } from '../dev/mockActivities';
import { IntervalsChart } from './IntervalsChart';

describe('IntervalsChart', () => {
  it('rysuje słupek na każdy odcinek pracy z podpisem', () => {
    const activity = mockActivities().find((a) => /intervals/i.test(a.name))!;
    const streams = mockStreams(activity);
    const html = renderToStaticMarkup(
      <svg>
        <IntervalsChart box={{ x0: 0, y0: 0, x1: 960, y1: 270 }} streams={streams} activity={activity} label="" value="" scale={1} />
      </svg>,
    );
    expect(html).toContain('15 × 45 s / 15 s');
    expect(html.match(/<rect/g)).toHaveLength(15);
  });
});
