// The waterfall surface itself and the classic line waterfall drawn on it.
//
// The surface keeps one geometry while the grid's shape stays: its triangle
// indices (~600k for a full preview) depend on the shape alone, and the
// positions (surface.ts) are written into the existing attribute. The colours
// are worked out on the graphics card (heightColours.ts), so a new scheme
// touches no vertex.
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

import { useUIStore } from '../../store/uiStore';
import { heightColours, type HeightColouring } from './heightColours';
import type { Vec3 } from './model';
import { spectrumPath } from './overlays';
import { useScenePalette } from './palette';
import { buildGridIndex, type DrawnSurface } from './surface';

export function Surface({
  nRows,
  nBins,
  positions,
  colouring,
  lit,
}: {
  nRows: number;
  nBins: number;
  /** xyz per vertex (surfacePositions). */
  positions: Float32Array;
  colouring: HeightColouring;
  /** Shaded by the scene's lights (perspective); unlit for the top view. */
  lit: boolean;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const size = nRows * nBins * 3;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(size), 3));
    g.setIndex(buildGridIndex(nRows, nBins));
    return g;
  }, [nRows, nBins]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  // Written before the frame is drawn; on-demand rendering needs to be told.
  useLayoutEffect(() => {
    const attr = geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.copyArray(positions);
    attr.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    invalidate();
  }, [geometry, positions, invalidate]);
  const [colours] = useState(heightColours);
  useLayoutEffect(() => {
    colours.set(colouring);
    invalidate();
  }, [colours, colouring, invalidate]);
  useEffect(() => () => colours.dispose(), [colours]);

  // Lit, it is matt (Lambert), so the lights alone set how bright a patch is
  // and an upward-facing one shows the legend's colours (palette.ts
  // `lights`). A shiny material's highlight would grey the dark floors
  // wherever the camera catches a light's reflection. The top view is a
  // colour plan and unlit, every patch in the legend's colour: its flattened
  // surface still has slopes (a step from zero to the maximum between two
  // of 512 bins tilts it by about 14°), which light would shade.
  //
  // Both sides: the triangles face down (buildGridIndex), so the camera
  // above sees their backs; three.js flips the normals to match.
  return (
    <mesh geometry={geometry}>
      {lit ? (
        <meshLambertMaterial onBeforeCompile={colours.apply} side={THREE.DoubleSide} />
      ) : (
        <meshBasicMaterial onBeforeCompile={colours.apply} side={THREE.DoubleSide} />
      )}
    </mesh>
  );
}

/** Classic line waterfall: the spectrum of every n-th speed, drawn on the surface. */
export function SpectrumLines({ surface }: { surface: DrawnSurface }) {
  const palette = useScenePalette();
  const show = useUIStore((s) => s.showSpectrumLines);
  const geometry = useMemo(() => {
    const { model } = surface;
    if (!show || model.nRows < 2 || model.nBins < 2) return null;
    // About 36 lines, whatever the number of speeds.
    const stride = Math.max(1, Math.round(model.nRows / 36));
    const points: Vec3[] = [];
    for (let r = 0; r < model.nRows; r += stride) {
      // Just above the surface, below the hovered row's line.
      const line = spectrumPath(surface, model.rowZ[r], 0.004);
      line.slice(1).forEach((point, b) => points.push(line[b], point));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    return g;
  }, [show, surface]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial
        color={palette.spectrumLines}
        transparent
        opacity={palette.spectrumLinesOpacity}
      />
    </lineSegments>
  );
}
