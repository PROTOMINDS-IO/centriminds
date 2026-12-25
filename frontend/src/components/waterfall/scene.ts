// What the layers of the 3D view are drawn on, for all of them.
import { createContext, useContext } from 'react';

import type { Side } from './framing';
import type { Ridge } from './overlays';
import type { DrawnSurface } from './surface';

export interface Scene extends DrawnSurface {
  /** The sides of the box that face the camera. */
  side: Side;
  /** The ridges in the data: lines that cross them pass below. */
  ridges: Ridge[];
}

export const SceneContext = createContext<Scene | null>(null);

export function useScene(): Scene {
  const scene = useContext(SceneContext);
  if (!scene) throw new Error('used outside of the 3D scene');
  return scene;
}
