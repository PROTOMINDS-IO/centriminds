import { describe, expect, it } from 'vitest';

import { overlaps, placeInRows, type Named, type RowRules } from './labelRows';

const RULES: RowRules = { left: 0, right: 600, above: 6, row: 16, beside: 5, rows: 6 };

/** The labels that found a place: their texts, and the poles they stand at. */
function flags(labels: Named[], rules = RULES) {
  return placeInRows(labels, rules).flatMap((at, i) =>
    at
      ? {
          pole: labels[i].x,
          foot: labels[i].y,
          left: at.x - labels[i].width / 2,
          right: at.x + labels[i].width / 2,
          top: at.y - rules.row,
          bottom: at.y,
        }
      : [],
  );
}

/** Whether the pole of one runs through the text of another. */
const crosses = (one: ReturnType<typeof flags>[number], text: ReturnType<typeof flags>[number]) =>
  one !== text &&
  one.pole > text.left &&
  one.pole < text.right &&
  one.top < text.bottom &&
  one.foot > text.top;

describe('placeInRows', () => {
  it('puts a text beside its pole, in the first row above what it names', () => {
    const [flag] = flags([{ x: 300, y: 200, width: 60 }]);
    expect([flag.left - 300, 300 - flag.right]).toContain(5);
    expect(flag.bottom).toBe(192);
  });

  it('keeps texts apart, and every pole clear of them, however close things are', () => {
    const close = [100, 120, 130, 150, 160].map((x) => ({ x, y: 200, width: 90 }));
    const falling = [300, 310, 330, 380].map((x, i) => ({ x, y: 120 + 20 * i, width: 110 }));
    const all = flags([...close, ...falling], { ...RULES, rows: 9 });
    expect(all).toHaveLength(9);
    for (const [i, a] of all.entries()) {
      for (const b of all.slice(i + 1)) expect(overlaps(a, b)).toBe(false);
      expect(all.filter((b) => crosses(a, b) || crosses(b, a))).toEqual([]);
      expect(a.bottom).toBeLessThanOrEqual(a.foot - RULES.above);
    }
  });

  it('writes across what stands higher up, unless that goes on down', () => {
    // The first ends at 100, or goes on from there; the second is below it.
    const at = (foot?: number) =>
      flags([
        { x: 300, y: 100, foot, width: 60 },
        { x: 290, y: 200, width: 60 },
        // On its left there is no room for it.
        { x: 200, y: 200, width: 160 },
      ])[1];
    expect([at().left, at().bottom]).toEqual([295, 192]);
    expect(at(200).left > 300 || at(200).right < 300).toBe(true);
  });

  it('leaves a gap between two texts of a row', () => {
    const [a, b] = flags([
      { x: 100, y: 200, width: 60 },
      { x: 240, y: 200, width: 60 },
    ]).sort((one, other) => one.left - other.left);
    if (a.bottom === b.bottom) expect(b.left - a.right).toBeGreaterThanOrEqual(3 * RULES.beside);
  });

  it('keeps within the edges, and off the places that are taken', () => {
    expect(flags([{ x: 10, y: 200, width: 60 }])[0].left).toBe(15);
    expect(flags([{ x: 595, y: 200, width: 60 }])[0].right).toBe(590);

    const label = { x: 100, y: 200, width: 60 };
    const taken = [{ left: 0, right: 600, top: 170, bottom: 196 }];
    expect(flags([label], { ...RULES, taken })[0].bottom).toBeLessThanOrEqual(170);
    expect(placeInRows([label], { ...RULES, taken, top: 165 })).toEqual([null]);
  });

  it('gives the first labels a place and leaves out what finds none', () => {
    const labels = Array.from({ length: 6 }, () => ({ x: 100, y: 200, width: 60 }));
    const spots = placeInRows(labels, { ...RULES, rows: 2 });
    // Two rows, a text on either side of the pole.
    expect(spots.map(Boolean)).toEqual([true, true, true, true, false, false]);
  });
});
