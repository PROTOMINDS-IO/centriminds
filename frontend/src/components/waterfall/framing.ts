// How the camera sees the waterfall: from where, and through which lens. The
// lens (camera zoom and view offset) makes the whole box as large as the room
// allows that the floating cards leave, with a margin for what is written
// around it. The orbit is the user's: framing never turns or moves the camera,
// and picking stays exact because it uses the same projection.
import { HALF_Z, type Box, type Vec3 } from './model';

/** Where the camera stands and what it looks at. */
export interface Viewpoint {
  position: Vec3;
  target: Vec3;
}

/** Vertical field of view (degrees) at a zoom of 1: narrow, so that heights
 *  in front and at the back compare. */
export const FOV = 30;

/** What the view turns about, in either mode: the middle of the box, about. */
const CENTRE: Vec3 = [0, 0.3, 0];
const DISTANCE = 7;

/** From the front right, a little above. The low frequencies, where a
 *  decanter's lines are, stand free on the left, and an order line runs across
 *  the picture instead of away from it, so its height over the speed shows. */
export const VIEW_3D: Viewpoint = viewFrom(32, 27);

export const VIEW_TOP: Viewpoint = {
  // Straight down, nudged toward +z: looking exactly along the camera's up
  // axis leaves its orientation undefined, and the nudge puts slow speeds
  // at the bottom of the screen.
  position: [0, DISTANCE, 0.0001],
  target: [0, 0, 0],
};

/** A viewpoint so many degrees to the right of the front, and above the floor. */
function viewFrom(right: number, above: number): Viewpoint {
  const [a, b] = [(right * Math.PI) / 180, (above * Math.PI) / 180];
  return {
    position: [
      CENTRE[0] + DISTANCE * Math.sin(a) * Math.cos(b),
      CENTRE[1] + DISTANCE * Math.sin(b),
      CENTRE[2] + DISTANCE * Math.cos(a) * Math.cos(b),
    ],
    target: CENTRE,
  };
}

/** Room (px) kept free on each side of the view. */
export interface Insets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const NO_INSETS: Insets = { left: 0, right: 0, top: 0, bottom: 0 };

export const addInsets = (a: Insets, b: Insets): Insets => ({
  left: a.left + b.left,
  right: a.right + b.right,
  top: a.top + b.top,
  bottom: a.bottom + b.bottom,
});

export interface Framing {
  /** Camera zoom; below 1 the lens is wider than the camera's own fov. */
  zoom: number;
  /** Shift of the picture in px, to the right and down. */
  shiftX: number;
  shiftY: number;
}

/** Smallest room (px) the box is fitted into, however much is covered. */
const LEAST_ROOM = 120;

/** The lens that shows the box, seen from a viewpoint, as large as possible in
 *  the room a pane has inside its insets, and in the middle of it. */
export function frameBox(
  view: Viewpoint,
  box: Box,
  pane: { width: number; height: number },
  insets: Insets,
): Framing {
  const room = {
    width: Math.max(LEAST_ROOM, pane.width - insets.left - insets.right),
    height: Math.max(LEAST_ROOM, pane.height - insets.top - insets.bottom),
  };
  const outline = boxOutline(view, box);
  // Pixels of a unit of the outline at a zoom of 1.
  const scale = pane.height / 2 / Math.tan((FOV * Math.PI) / 360);
  const zoom = Math.min(
    room.width / ((outline.right - outline.left) * scale),
    room.height / ((outline.top - outline.bottom) * scale),
  );
  return {
    zoom,
    shiftX:
      insets.left +
      room.width / 2 -
      pane.width / 2 -
      ((outline.left + outline.right) / 2) * scale * zoom,
    shiftY:
      insets.top +
      room.height / 2 -
      pane.height / 2 +
      ((outline.top + outline.bottom) / 2) * scale * zoom,
  };
}

/** What the eight corners of the box span as the camera sees them: distances
 *  from the middle of the view, per unit of depth. */
function boxOutline({ position, target }: Viewpoint, { halfX, height }: Box) {
  const forward = unit(minus(target, position));
  const right = unit(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const outline = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
  for (const x of [-halfX, halfX]) {
    for (const y of [0, height]) {
      for (const z of [-HALF_Z, HALF_Z]) {
        const from = minus([x, y, z], position);
        const depth = dot(from, forward);
        const [across, upwards] = [dot(from, right) / depth, dot(from, up) / depth];
        outline.left = Math.min(outline.left, across);
        outline.right = Math.max(outline.right, across);
        outline.bottom = Math.min(outline.bottom, upwards);
        outline.top = Math.max(outline.top, upwards);
      }
    }
  }
  return outline;
}

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => {
  const length = Math.hypot(...a);
  return [a[0] / length, a[1] / length, a[2] / length];
};

/** The sides of the box that face the camera: right (1) or left (-1), front
 *  (1) or back (-1). The axes run along these edges of the floor, outside the
 *  data; the walls stand on the other two. */
export interface Side {
  x: 1 | -1;
  z: 1 | -1;
}

/** From straight above, the axes are where a chart has them. */
export const SIDE_TOP: Side = { x: -1, z: 1 };

export const sideOf = (camera: { x: number; z: number }): Side => ({
  x: camera.x >= 0 ? 1 : -1,
  z: camera.z >= 0 ? 1 : -1,
});
