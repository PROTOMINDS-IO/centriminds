import { useState } from 'react';
import { useFrame } from '@react-three/fiber';

import { SIDE_TOP, sideOf, VIEW_3D, type Side } from './framing';

/** The sides of the box that face the camera, as it is turned round. */
export function useSide(top: boolean): Side {
  const [side, setSide] = useState(() =>
    sideOf({ x: VIEW_3D.position[0], z: VIEW_3D.position[2] }),
  );
  useFrame(({ camera }) => {
    const now = sideOf(camera.position);
    if (now.x !== side.x || now.z !== side.z) setSide(now);
  });
  return top ? SIDE_TOP : side;
}
