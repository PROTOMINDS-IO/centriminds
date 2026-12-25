// What is written in the 3D view, and where. The layers say what a label
// names and to which side of it it belongs (<Label>); here every label gets a
// place on the screen, worked out anew for each picture, so that none covers
// another at any angle or size: first the axes, beside their edges, then the
// names, in rows above what they name. What finds no place is left out, the
// least important first; the pointer names every line.
import { overlaps, placeInRows, type Rect, type Spot } from '../../lib/labelRows';
import type { Vec3 } from './model';

export interface SceneLabel {
  text: string;
  kind: 'tick' | 'title' | 'name';
  /** What it names, in the scene. */
  at: Vec3;
  /** The side of it to be on, as a direction in the scene. Without one the
   *  label goes above it, with a line down to it. */
  toward?: Vec3;
  /** Where else to put it when there is no room beside `at`. */
  orAt?: Vec3[];
  /** Px between the two. */
  gap?: number;
  /** For a label above: the lower end of the line it names. The label comes
   *  down along it when `at` is out of the picture. */
  downTo?: Vec3;
  /** Of the line down to what it names. */
  colour?: string;
  /** Of the text, instead of the one for its kind. */
  ink?: string;
  /** Who gets a place first: the lowest. */
  rank: number;
}

export interface PlacedLabel extends SceneLabel {
  /** Where the text is written: its middle. */
  middle: Spot;
  /** From the text down to what it names. */
  line: { from: Spot; to: Spot } | null;
}

export interface LabelView {
  /** Where a point of the scene comes out, in px. */
  project: (point: Vec3) => Spot;
  /** How wide a label's text is, in px. */
  textWidth: (label: SceneLabel) => number;
  /** The part of the pane to write in, and what covers it there. */
  room: Rect;
  taken: Rect[];
}

/** What lies over the view: labels keep clear of it. */
export interface Cover {
  /** The parts of the view it covers right now (px). */
  parts: () => Rect[];
  /** Calls `changed` when these may have changed; returns what ends that. */
  watch: (changed: () => void) => () => void;
}

/** Text of the labels (px), and the height of their rows. */
export const LABEL_PX = 12;
const ROW = 16;
const ABOVE = 7;
/** Rows of names above what they name. */
const ROWS = 10;
/** The most names in one picture: each one more takes longer to place, and
 *  it is done for every frame. */
const MOST_NAMES = 30;
/** A line of names that reaches out of the picture still counts this far. */
const EDGE = 12;

export function layoutLabels(labels: SceneLabel[], view: LabelView): PlacedLabel[] {
  const { project, textWidth, room } = view;
  const taken = [...view.taken];
  const byRank = [...labels].sort((a, b) => a.rank - b.rank);

  const beside: PlacedLabel[] = [];
  for (const label of byRank) {
    const { toward, gap = 8 } = label;
    if (!toward) continue;
    const half = { x: textWidth(label) / 2, y: ROW / 2 };
    for (const place of [label.at, ...(label.orAt ?? [])]) {
      const at = project(place);
      const [dx, dy] = direction(at, project(moved(place, toward)));
      // From its anchor to the middle of a text whose near side is `gap` away.
      const reach = gap + Math.abs(dx) * half.x + Math.abs(dy) * half.y;
      const middle = { x: at.x + dx * reach, y: at.y + dy * reach };
      const box = {
        left: middle.x - half.x,
        right: middle.x + half.x,
        top: middle.y - half.y,
        bottom: middle.y + half.y,
      };
      if (!within(box, room) || taken.some((rect) => overlaps(rect, box))) continue;
      taken.push(box);
      beside.push({ ...label, middle, line: null });
      break;
    }
  }

  const names = byRank
    .flatMap((label) => {
      const at = label.toward ? null : inPicture(label, view);
      return at ? [{ label, at }] : [];
    })
    .slice(0, MOST_NAMES);
  const spots = placeInRows(
    names.map(({ label, at }) => ({
      ...at,
      foot: label.downTo && project(label.downTo).y,
      width: textWidth(label),
    })),
    { ...room, above: ABOVE, row: ROW, beside: 5, rows: ROWS, taken },
  );
  const above = names.flatMap(({ label, at }, i): PlacedLabel[] => {
    const spot = spots[i];
    if (!spot) return [];
    const middle = { x: spot.x, y: spot.y - ROW / 2 };
    const pole = { from: { x: at.x, y: spot.y - ROW + 2 }, to: at };
    return [{ ...label, middle, line: pole }];
  });
  return [...beside, ...above];
}

/** Where to put a name: at what it names, or where the line it stands on
 *  comes into the picture from above; null when nothing of it is in it. */
function inPicture(label: SceneLabel, { project, room }: LabelView): Spot | null {
  let at = project(label.at);
  const highest = room.top + ROW + ABOVE;
  if (at.y < highest && label.downTo) {
    const foot = project(label.downTo);
    if (foot.y <= highest) return null;
    const share = (highest - at.y) / (foot.y - at.y);
    at = { x: at.x + (foot.x - at.x) * share, y: highest };
  }
  const visible =
    at.x > room.left - EDGE && at.x < room.right + EDGE && at.y >= highest && at.y < room.bottom;
  return visible ? at : null;
}

const within = (box: Rect, room: Rect) =>
  box.left >= room.left &&
  box.right <= room.right &&
  box.top >= room.top &&
  box.bottom <= room.bottom;

/** A little way from a point in a direction. */
const moved = (at: Vec3, toward: Vec3): Vec3 => [
  at[0] + 0.05 * toward[0],
  at[1] + 0.05 * toward[1],
  at[2] + 0.05 * toward[2],
];

/** The direction from one point of the screen to another; up when they are
 *  the same, as for a line that points at the viewer. */
function direction(from: Spot, to: Spot): [number, number] {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const length = Math.hypot(dx, dy);
  return length < 1e-3 ? [0, -1] : [dx / length, dy / length];
}
