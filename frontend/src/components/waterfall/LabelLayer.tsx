// The writing of the 3D view: a flat canvas over the scene's, drawn with every
// frame of it. So the text has the same size on every screen and at any
// distance, in the page's own font, and nothing in the scene covers it. The
// layers say what to write with <Label>; sceneLabels.ts finds each a place.
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import type { ReactNode, RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

import { drawLabels, fontOf } from './drawLabels';
import type { Insets } from './framing';
import type { Vec3 } from './model';
import { useScenePalette } from './palette';
import { layoutLabels, type Cover, type PlacedLabel, type SceneLabel } from './sceneLabels';

const Labels = createContext<Map<string, SceneLabel> | null>(null);

/** Writes something in the scene. */
export function Label(label: SceneLabel) {
  const labels = useContext(Labels);
  const id = useId();
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    labels?.set(id, label);
    invalidate();
    return () => {
      labels?.delete(id);
      invalidate();
    };
  });
  return null;
}

/** Room (px) kept free at the edges of the view. */
const MARGIN = 4;

export function LabelLayer({
  canvasRef,
  insets,
  cover,
  placedRef,
  children,
}: {
  /** The canvas over the scene's, as large as it. */
  canvasRef: RefObject<HTMLCanvasElement | null>;
  insets: Insets;
  cover: Cover;
  /** Takes the labels of the frame drawn last, for the exported image. */
  placedRef: RefObject<PlacedLabel[]>;
  /** The layers with the labels. */
  children: ReactNode;
}) {
  const labels = useMemo(() => new Map<string, SceneLabel>(), []);
  const palette = useScenePalette();
  const widths = useRef(new Map<string, number>());
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => cover.watch(invalidate), [cover, invalidate]);

  // After the camera of this frame is set (CameraRig comes first in the
  // scene), before the scene is drawn: both show in the same picture.
  useFrame(({ camera, size, viewport }) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const [width, height] = [size.width, size.height].map((px) => Math.round(px * viewport.dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    camera.updateMatrixWorld();
    const point = new THREE.Vector3();
    const placed = layoutLabels([...labels.values()], {
      project: (at: Vec3) => {
        point.set(...at).project(camera);
        return { x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height };
      },
      textWidth: (label) => {
        const key = `${label.kind} ${label.text}`;
        let known = widths.current.get(key);
        if (known === undefined) {
          ctx.font = fontOf(label, canvas);
          known = ctx.measureText(label.text).width;
          widths.current.set(key, known);
        }
        return known;
      },
      room: {
        left: insets.left + MARGIN,
        right: size.width - insets.right - MARGIN,
        top: insets.top + MARGIN,
        bottom: size.height - insets.bottom - MARGIN,
      },
      taken: cover.parts(),
    });
    ctx.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    drawLabels(ctx, placed, palette, canvas);
    placedRef.current = placed;
  });

  return <Labels value={labels}>{children}</Labels>;
}
