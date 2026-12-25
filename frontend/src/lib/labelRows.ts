// Puts names above what they name, like flags on poles, so that none covers
// another and no pole runs through a name: in the report's charts and in the
// 3D view. Lengths are in the units of the drawing; y counts down.

export interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const overlaps = (a: Rect, b: Rect) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export interface Named {
  /** What the label names: the tip of a peak, or the end of a line. */
  x: number;
  y: number;
  /** Where that ends below it, when no text may be written across it. */
  foot?: number;
  /** How wide its text is. */
  width: number;
}

export interface RowRules {
  /** Where texts may go; the rows count from the top, if there is one. */
  left: number;
  right: number;
  top?: number;
  /** Between a text and what it names, from row to row, and beside a text. */
  above: number;
  row: number;
  beside: number;
  /** The most rows above what a label names. */
  rows: number;
  /** Where no text may go. */
  taken?: Rect[];
}

/** Where a text goes: its middle and its baseline. */
export interface Spot {
  x: number;
  y: number;
}

/** A spot for each label, beside the pole that stands on what it names, in
 *  rows shared by all. The first labels are the most important: one that finds
 *  no place beside those before it gets null. */
export function placeInRows(labels: Named[], rules: RowRules): (Spot | null)[] {
  const all = arrange(labels, rules);
  if (all) return all;
  let kept: Named[] = [];
  let spots: Spot[] = [];
  for (const label of labels) {
    const found = arrange([...kept, label], rules);
    if (found) [kept, spots] = [[...kept, label], found];
  }
  return labels.map((label) => spots[kept.indexOf(label)] ?? null);
}

/** No pole runs through a text when all texts are on the right of their poles
 *  and the further left the higher, or the other way round, or when these two
 *  stand back to back. So the labels are parted at every place in turn, and
 *  the lowest arrangement wins. Null if there is none with room for all. */
function arrange(labels: Named[], rules: RowRules): Spot[] | null {
  const byPlace = labels.map((_, i) => i).sort((a, b) => labels[a].x - labels[b].x);
  let best: { spots: Spot[]; cost: number } | null = null;
  for (let parting = 0; parting <= labels.length; parting++) {
    const found = raise(
      labels,
      [
        ...byPlace
          .slice(parting)
          .reverse()
          .map((i) => ({ i, side: 1 })),
        ...byPlace.slice(0, parting).map((i) => ({ i, side: -1 })),
      ],
      rules,
    );
    if (found && (!best || found.cost < best.cost)) best = found;
    if (best?.cost === 0) break;
  }
  return best?.spots ?? null;
}

/** One pole crossing a text is worse than any number of rows more. */
const CROSSING = 1000;

/** The place a pole takes that goes up to `top`, with a little on both sides
 *  and what it stands on. */
const poleOf = ({ x, y, foot = y }: Named, top: number): Rect => ({
  left: x - 1,
  right: x + 1,
  top,
  bottom: foot,
});

/** Raises the flags one after the other, each on its side of the pole, or on
 *  the other where that saves a crossing (near an edge), as low as it goes. */
function raise(
  labels: Named[],
  order: { i: number; side: number }[],
  rules: RowRules,
): { spots: Spot[]; cost: number } | null {
  const { above, row, beside, top = -Infinity, taken = [] } = rules;
  const base = rules.top ?? 0;
  const placed: { pole: Rect; box: Rect; flag: Rect }[] = [];
  const spots: Spot[] = [];
  let cost = 0;
  for (const [n, { i, side }] of order.entries()) {
    const { x, y, width } = labels[i];
    const later = order.slice(n + 1).map((next) => labels[next.i]);
    const lowest = base + Math.floor((y - above - base) / row) * row;
    let best: { at: Spot; pole: Rect; box: Rect; flag: Rect; cost: number } | null = null;
    for (let r = 0; r < rules.rows && (!best || best.cost >= CROSSING); r++) {
      for (const s of [side, -side]) {
        const at = { x: x + s * (beside + width / 2), y: lowest - r * row };
        const box = {
          left: at.x - width / 2,
          right: at.x + width / 2,
          top: at.y - row,
          bottom: at.y,
        };
        if (box.left < rules.left || box.right > rules.right || box.top < top) continue;
        if (taken.some((rect) => overlaps(rect, box))) continue;
        // From the pole to where the next flag may begin.
        const flag = {
          ...box,
          left: s > 0 ? x : box.left - 2 * beside,
          right: s > 0 ? box.right + 2 * beside : x,
        };
        if (placed.some((p) => overlaps(p.flag, flag))) continue;
        const pole = poleOf(labels[i], box.top);
        const crossings =
          placed.filter((p) => overlaps(p.pole, box) || overlaps(pole, p.box)).length +
          // Of those to come, one can still go into each of the rows below.
          Math.max(0, later.filter((label) => overlaps(poleOf(label, top), box)).length - r);
        const total = CROSSING * crossings + r;
        if (!best || total < best.cost) best = { at, pole, box, flag, cost: total };
      }
    }
    if (!best) return null;
    placed.push(best);
    spots[i] = best.at;
    cost += best.cost;
  }
  return { spots, cost };
}
