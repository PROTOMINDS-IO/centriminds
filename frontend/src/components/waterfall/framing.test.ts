import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import {
  addInsets,
  FOV,
  frameBox,
  NO_INSETS,
  sideOf,
  VIEW_3D,
  VIEW_TOP,
  type Insets,
  type Viewpoint,
} from './framing';
import { HALF_Z, TALL_BOX, WIDE_BOX, type Box } from './model';

const PANE = { width: 1440, height: 844 };

/** Where the box comes out on the screen (px), drawn the way CameraRig sets
 *  the camera up. */
function onScreen(
  view: Viewpoint,
  box: Box,
  pane: { width: number; height: number },
  insets: Insets,
) {
  const { zoom, shiftX, shiftY } = frameBox(view, box, pane, insets);
  const camera = new THREE.PerspectiveCamera(FOV, pane.width / pane.height, 0.1, 100);
  camera.position.set(...view.position);
  camera.lookAt(...view.target);
  camera.zoom = zoom;
  camera.setViewOffset(pane.width, pane.height, -shiftX, -shiftY, pane.width, pane.height);
  camera.updateMatrixWorld();
  const xs: number[] = [];
  const ys: number[] = [];
  for (const x of [-box.halfX, box.halfX]) {
    for (const y of [0, box.height]) {
      for (const z of [-HALF_Z, HALF_Z]) {
        const at = new THREE.Vector3(x, y, z).project(camera);
        xs.push(((at.x + 1) / 2) * pane.width);
        ys.push(((1 - at.y) / 2) * pane.height);
      }
    }
  }
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

describe('frameBox', () => {
  it.each([
    ['nothing open', PANE, NO_INSETS],
    ['a card on the left', PANE, { left: 408, right: 0, top: 84, bottom: 60 }],
    ['cards on both sides', PANE, { left: 408, right: 376, top: 84, bottom: 60 }],
    ['a phone', { width: 390, height: 788 }, { left: 40, right: 48, top: 160, bottom: 60 }],
    ['a very wide pane', { width: 3000, height: 700 }, { left: 0, right: 0, top: 84, bottom: 60 }],
  ])('fills the room left with the whole box: %s', (_name, pane, insets) => {
    for (const view of [VIEW_3D, VIEW_TOP]) {
      for (const box of [WIDE_BOX, TALL_BOX, { halfX: 1.5, height: 3 }]) {
        const edges = onScreen(view, box, pane, insets);
        const room = {
          left: insets.left,
          right: pane.width - insets.right,
          top: insets.top,
          bottom: pane.height - insets.bottom,
        };
        expect(edges.left).toBeGreaterThan(room.left - 0.01);
        expect(edges.right).toBeLessThan(room.right + 0.01);
        expect(edges.top).toBeGreaterThan(room.top - 0.01);
        expect(edges.bottom).toBeLessThan(room.bottom + 0.01);
        // In the middle, and as large as one of the two directions allows.
        expect(edges.left - room.left).toBeCloseTo(room.right - edges.right, 3);
        expect(edges.top - room.top).toBeCloseTo(room.bottom - edges.bottom, 3);
        expect(Math.min(edges.left - room.left, edges.top - room.top)).toBeCloseTo(0, 3);
      }
    }
  });

  it('still shows the box when the cards leave next to nothing', () => {
    const { zoom } = frameBox(VIEW_3D, WIDE_BOX, PANE, { ...NO_INSETS, left: 800, right: 700 });
    expect(zoom).toBeGreaterThan(0);
  });

  it('adds up what the cards take and what is written around the box', () => {
    const card = { left: 408, right: 0, top: 0, bottom: 0 };
    const margin = { left: 56, right: 64, top: 84, bottom: 60 };
    expect(addInsets(card, margin)).toEqual({ left: 464, right: 64, top: 84, bottom: 60 });
  });
});

describe('sideOf', () => {
  it('names the two sides of the box that face the camera', () => {
    const [x, , z] = VIEW_3D.position;
    expect(sideOf({ x, z })).toEqual({ x: 1, z: 1 });
    expect(sideOf({ x: -2, z: 3 })).toEqual({ x: -1, z: 1 });
    expect(sideOf({ x: 0.5, z: -3 })).toEqual({ x: 1, z: -1 });
  });
});
