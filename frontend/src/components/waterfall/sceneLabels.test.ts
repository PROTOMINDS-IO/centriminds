import { describe, expect, it } from 'vitest';

import { overlaps } from '../../lib/labelRows';
import { layoutLabels, type LabelView, type PlacedLabel, type SceneLabel } from './sceneLabels';

/** A view 600 × 400 px that looks at the scene from the front: 100 px a unit,
 *  its origin in the middle. */
const view: LabelView = {
  project: ([x, y]) => ({ x: 300 + 100 * x, y: 200 - 100 * y }),
  textWidth: ({ text }) => 7 * text.length,
  room: { left: 0, right: 600, top: 0, bottom: 400 },
  taken: [],
};
const name = (text: string, over: Partial<SceneLabel> = {}): SceneLabel => ({
  text,
  kind: 'name',
  at: [0, 0, 0],
  rank: 1,
  ...over,
});
const tick = (text: string, over: Partial<SceneLabel> = {}): SceneLabel =>
  name(text, { kind: 'tick', toward: [0, -1, 0], gap: 6, rank: 0, ...over });

const box = ({ text, middle: { x, y } }: PlacedLabel) => ({
  left: x - 3.5 * text.length,
  right: x + 3.5 * text.length,
  top: y - 8,
  bottom: y + 8,
});

describe('layoutLabels', () => {
  it('writes the axes beside their edges, on the side they belong to', () => {
    const place = (toward: SceneLabel['toward']) =>
      layoutLabels([tick('100', { toward })], view)[0].middle;
    expect(place([0, -1, 0])).toEqual({ x: 300, y: 200 + 6 + 8 });
    expect(place([-1, 0, 0])).toEqual({ x: 300 - 6 - 10.5, y: 200 });
    // An edge that points at the viewer has no side on the screen.
    expect(place([0, 0, 1])).toEqual({ x: 300, y: 200 - 6 - 8 });
  });

  it('takes another place along the edge when the first is taken', () => {
    const title = tick('Speed (rpm)', {
      orAt: [
        [1, 0, 0],
        [-1, 0, 0],
      ],
    });
    const cover = { left: 250, right: 450, top: 190, bottom: 240 };
    const place = (taken: LabelView['taken']) =>
      layoutLabels([title], { ...view, taken }).map(({ middle }) => middle.x);
    expect(place([])).toEqual([300]);
    expect(place([cover])).toEqual([200]);
  });

  it('puts names above what they name, with a line down to it', () => {
    const [label] = layoutLabels([name('Bowl 1×')], view);
    expect(box(label).bottom).toBeLessThan(200);
    expect(label.line?.to).toEqual({ x: 300, y: 200 });
    expect(label.line?.from.x).toBe(300);
    expect(label.line!.from.y).toBeLessThan(200);
  });

  it('lets no two overlap, the axes and what covers the view included', () => {
    const cover = { left: 150, right: 450, top: 100, bottom: 190 };
    const placed = layoutLabels(
      [
        ...[-0.3, -0.1, 0, 0.1, 0.4].map((x, i) =>
          name(`Scroll ${i}×`, { at: [x, 0.1 * i, 0], rank: i + 1 }),
        ),
        tick('0'),
        tick('10', { at: [0.05, 0, 0], rank: 0.5 }),
      ],
      { ...view, taken: [cover] },
    );
    // One of the two numbers, which lie on top of each other; the first.
    expect(placed.map((label) => label.text)).toEqual([
      '0',
      'Scroll 0×',
      'Scroll 1×',
      'Scroll 2×',
      'Scroll 3×',
      'Scroll 4×',
    ]);
    const boxes = [cover, ...placed.map(box)];
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) expect(overlaps(a, b)).toBe(false);
    }
  });

  it('gives the lowest rank a place first', () => {
    const crowd = Array.from({ length: 40 }, (_, i) => name(`Line number ${i}`, { rank: 40 - i }));
    const placed = layoutLabels(crowd, view).map((label) => label.text);
    expect(placed).toContain('Line number 39');
    expect(placed).not.toContain('Line number 0');
  });

  it('leaves out what is not in the picture', () => {
    const outside: SceneLabel['at'][] = [
      [-4, 0, 0],
      [4, 0, 0],
      [0, 3, 0],
      [0, -3, 0],
    ];
    expect(
      layoutLabels(
        outside.map((at) => name('Bowl 1×', { at })),
        view,
      ),
    ).toEqual([]);
    // Half of its text would be outside.
    expect(layoutLabels([tick('A long title', { at: [-2.9, 0, 0] })], view)).toEqual([]);
  });

  it('comes down along a line whose upper end is out of the picture', () => {
    // From 300 px above the picture to 100 px below its top edge.
    const [label] = layoutLabels([name('Bowl 1×', { at: [0, 5, 0], downTo: [1, 1, 0] })], view);
    const { to } = label.line!;
    expect(to.y).toBeGreaterThan(0);
    expect(to.y).toBeLessThan(40);
    // On the line: 300 + 100 · (y + 300) / 400.
    expect(to.x).toBeCloseTo(300 + (100 * (to.y + 300)) / 400);
    expect(box(label).top).toBeGreaterThanOrEqual(0);
    // Nothing of this one is in the picture.
    const gone = name('Bowl 1×', { at: [0, 5, 0], downTo: [1, 3, 0] });
    expect(layoutLabels([gone], view)).toEqual([]);
  });
});
