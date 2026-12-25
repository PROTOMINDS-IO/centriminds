import { describe, expect, it } from 'vitest';

import { blocksAt } from '../waterfall/testData';
import {
  CHART_WIDTH,
  type ChartLabel,
  PAD_LEFT,
  PAD_RIGHT,
  placeLabels,
  roomAbove,
  spectrumAt,
} from './plot';

describe('the spectrum at a speed', () => {
  it('is the closest one, and the highest of those', () => {
    // Block i has a peak of 5 + i.
    const spec = blocksAt([1000, 2990, 3000, 3000, 3000.2]);
    expect(spectrumAt(spec, 3000)).toBe(3);
    expect(spectrumAt(spec, 1900)).toBe(0);
    expect(spectrumAt(spec, 9000)).toBe(4);
  });
});

describe('labels', () => {
  /** The box a label's text covers, at 5.4 units a letter. */
  const box = ({ text, at }: ReturnType<typeof placeLabels>[number]) => ({
    left: at.x - (text.length * 5.4) / 2,
    right: at.x + (text.length * 5.4) / 2,
    top: at.y - 10,
    bottom: at.y,
  });
  const place = (...labels: ChartLabel[]) => placeLabels(labels);

  it('stand beside what they name, just above it', () => {
    const [label] = place({ text: 'Bowl 1×', x: 300, y: 40 });
    const { left, right, bottom } = box(label);
    expect([left - 300, 300 - right].map(Math.round)).toContain(4);
    expect(40 - bottom).toBeGreaterThanOrEqual(6);
    expect(40 - bottom).toBeLessThan(6 + 13);
  });

  it('never cover one another', () => {
    const labels = place(
      ...['Bowl + Scroll 1×', 'Main motor 1×', 'Secondary motor 1×', 'Mains 1×', 'Belt 2×'].map(
        (text, i) => ({ text, x: 180 + 9 * i, y: 100 - i }),
      ),
    );
    const boxes = labels.map(box);
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const apart =
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        expect(apart).toBe(true);
      }
    }
  });

  it('stay beside a higher peak rather than across it', () => {
    const [, low] = place(
      { text: 'Bowl 1×', x: 300, y: 10 },
      { text: 'Main motor 1×', x: 285, y: 90 },
    );
    expect(box(low).right).toBeLessThan(285);
    expect(low.at.y).toBeGreaterThan(70);
  });

  it('stay within the plot', () => {
    const [left, right] = place(
      { text: 'Secondary motor 1×', x: PAD_LEFT, y: 0 },
      { text: 'Secondary motor 2×', x: CHART_WIDTH - PAD_RIGHT, y: 0 },
    ).map(box);
    expect(left.left).toBeGreaterThan(PAD_LEFT);
    expect(right.right).toBeLessThan(CHART_WIDTH - PAD_RIGHT);
  });

  it('get the room they need above the plot', () => {
    expect(roomAbove([])).toBe(6);
    expect(roomAbove(place({ text: 'a', x: 300, y: 0 }))).toBe(23);
    expect(roomAbove(place({ text: 'a', x: 300, y: 90 }))).toBe(6);
  });
});
