import { useMemo } from 'react';

import { colormap, type RGB } from '../lib/colormaps';
import { useResolvedTheme } from '../lib/theme';
import { useSettingsStore } from '../store/settingsStore';

/** The user's surface colour scheme, in its variant for the theme in effect:
 *  t in [0, 1] (0 = no vibration) → rgb 0–1. Stable until the scheme or the
 *  theme changes. */
export function useColormap(): (t: number) => RGB {
  const id = useSettingsStore((s) => s.colormap);
  const theme = useResolvedTheme();
  return useMemo(() => colormap(id, theme), [id, theme]);
}
