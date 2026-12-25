// Colour legend of the waterfall: the colour scheme as a bar with amplitude
// ticks where each value falls, so the spread of the colours can be read off.
// Always in the bottom-right corner of the view, above the controls hint,
// whatever the cards expand (the open view card ends above it); gives way to
// the slice panel and stays off phones.
import { useMemo } from 'react';

import { useI18n } from '../../i18n';
import { colormapGradient } from '../../lib/colormaps';
import { useResolvedTheme } from '../../lib/theme';
import { useSettingsStore } from '../../store/settingsStore';
import { useUIStore } from '../../store/uiStore';
import { legendText, legendTicks, useLegendStore } from './legend';

export default function ColourLegend() {
  const { t, fmt } = useI18n();
  const scale = useLegendStore((s) => s.scale);
  const colormap = useSettingsStore((s) => s.colormap);
  const theme = useResolvedTheme();
  const slice = useUIStore((s) => s.showSlice);
  const ticks = useMemo(() => (scale ? legendTicks(scale) : []), [scale]);
  if (!scale || slice || ticks.length === 0) return null;

  const bar = colormapGradient(colormap, theme, 'to top');
  return (
    <figure
      data-over-view
      className="float pointer-events-none absolute right-3 bottom-8 z-10 hidden animate-enter rounded-lg px-2.5 pt-2 pb-2.5 text-[10px] md:block"
      aria-label={t('workspace.legend.label')}
    >
      <figcaption className="mb-2 font-medium text-ink-200">mm/s</figcaption>
      <div className="flex gap-2">
        <div className="h-28 w-2.5 rounded-sm ring-1 ring-edge/15" style={{ background: bar }} />
        <div className="relative h-28 w-9">
          {ticks.map((tick) => (
            <span
              key={tick.value}
              className="absolute left-0 translate-y-1/2 font-mono whitespace-nowrap text-ink-300 tabular-nums"
              style={{ bottom: `${tick.t * 100}%` }}
            >
              {legendText(tick, fmt)}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}
