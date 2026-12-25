// What the charts of vibration velocities share: the zones of the rating as
// bands behind the plot, named on its right edge so that no state relies on
// colour alone, and the velocity axis on its left.
import type { ReactNode } from 'react';

import type { ProjectSeverity } from '../../api/types';
import { useI18n } from '../../i18n';
import { ZONES, zoneLabel } from '../../lib/severity';
import { niceTicks } from '../../lib/ticks';
import type { ZonePlot } from './zonePlot';

/** Text in the charts, in SVG units: they are drawn for the size they show at. */
export const FONT_SIZE = 10.5;

export default function ZoneFrame({
  severity,
  plot,
  xTitle,
  children,
}: {
  /** Whose limits the zones have. */
  severity: ProjectSeverity;
  plot: ZonePlot;
  /** What the other axis shows, under its labels. */
  xTitle?: string;
  children: ReactNode;
}) {
  const { t, fmt } = useI18n();
  const right = plot.left + plot.width;
  const bottom = plot.top + plot.height;
  const bands = [
    { zone: 'good' as const, lo: 0, hi: severity.good_below },
    { zone: 'usable' as const, lo: severity.good_below, hi: severity.alarm_at },
    { zone: 'alarm' as const, lo: severity.alarm_at, hi: severity.shutdown_at },
    { zone: 'shutdown' as const, lo: severity.shutdown_at, hi: plot.max },
  ].map(({ zone, lo, hi }) => ({ zone, y: plot.y(hi), height: plot.y(lo) - plot.y(hi) }));

  return (
    <>
      {bands.map(({ zone, y, height }) => (
        <g key={zone}>
          <rect
            x={plot.left}
            y={y}
            width={plot.width}
            height={height}
            fill={ZONES[zone].hex}
            opacity={0.1}
          />
          <rect
            x={right + 6}
            y={y + 2}
            width={3}
            height={Math.max(0, height - 4)}
            rx={1.5}
            fill={ZONES[zone].hex}
            opacity={0.8}
          />
          {height > 14 && (
            <text
              x={right + 13}
              y={y + height / 2 + 3.5}
              fontSize={FONT_SIZE}
              className="fill-ink-200"
            >
              {zoneLabel(zone, t)}
            </text>
          )}
        </g>
      ))}

      {niceTicks(0, plot.max, 5).map((tick) => (
        <g key={tick}>
          <line
            x1={plot.left}
            x2={right}
            y1={plot.y(tick)}
            y2={plot.y(tick)}
            className="stroke-edge"
            strokeOpacity={0.07}
          />
          <text
            x={plot.left - 6}
            y={plot.y(tick) + 3.5}
            textAnchor="end"
            fontSize={FONT_SIZE}
            className="fill-ink-300"
          >
            {fmt.number(tick)}
          </text>
        </g>
      ))}
      <text
        transform={`translate(11 ${plot.top + plot.height / 2}) rotate(-90)`}
        textAnchor="middle"
        fontSize={FONT_SIZE}
        className="fill-ink-300"
      >
        {t('workspace.trend.velocityAxis')}
      </text>
      {xTitle && (
        <text
          x={plot.left + plot.width / 2}
          y={bottom + 27}
          textAnchor="middle"
          fontSize={FONT_SIZE}
          className="fill-ink-300"
        >
          {xTitle}
        </text>
      )}
      {children}
    </>
  );
}
