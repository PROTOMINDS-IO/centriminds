// Overall vibration velocity against bowl speed, over the zones of the rating,
// on request beside an earlier measurement of the same machine. Hover shows a
// crosshair and the readings nearest the cursor. Colours come from the theme
// tokens (the zone bands keep the fixed status colours).
import { useMemo, useState, type PointerEvent } from 'react';

import type { DecanterSeverity } from '../../api/types';
import { useI18n } from '../../i18n';
import { niceTicks } from '../../lib/ticks';
import LineKey from './LineKey';
import Readout from './Readout';
import ZoneFrame, { FONT_SIZE } from './ZoneFrame';
import { zonePlot } from './zonePlot';

interface Earlier {
  severity: DecanterSeverity;
  /** What to call it, and the measurement it is shown beside. */
  name: string;
  nameOfLater: string;
}

/** The earlier measurement has a reading for a speed up to this far (share of
 *  the speed axis) from its nearest spectrum. */
const NEAR = 0.03;

const nearest = (speeds: number[], rpm: number) =>
  speeds.reduce((best, s, i) => (Math.abs(s - rpm) < Math.abs(speeds[best] - rpm) ? i : best), 0);

export default function SpeedTrendChart({
  severity,
  earlier,
  width: W = 380,
  height: H = 230,
}: {
  severity: DecanterSeverity;
  earlier?: Earlier;
  /** The size it is drawn for, so that 10-unit text renders near 10 px: that
   *  of the Condition section of the measurement card (~340 px) unless given. */
  width?: number;
  height?: number;
}) {
  const { t, fmt } = useI18n();
  /** The speed at the pointer. */
  const [hovered, setHovered] = useState<number | null>(null);

  const { plot, x, rpmMax, series } = useMemo(() => {
    const all = earlier ? [earlier.severity, severity] : [severity];
    const rpmMax = Math.max(1, ...all.flatMap((s) => s.trend_rpm));
    const highest = Math.max(0, ...all.flatMap((s) => s.trend_mm_s));
    const plot = zonePlot(severity, highest, { width: W, height: H });
    const x = (rpm: number) => plot.left + (rpm / rpmMax) * plot.width;
    const series = all.map((s) => ({
      severity: s,
      isEarlier: s !== severity,
      path: s.trend_rpm
        .map(
          (rpm, i) =>
            `${i === 0 ? 'M' : 'L'}${x(rpm).toFixed(1)} ${plot.y(s.trend_mm_s[i]).toFixed(1)}`,
        )
        .join(' '),
    }));
    return { plot, x, rpmMax, series };
  }, [severity, earlier, W, H]);

  function onMove(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * W;
    const rpm = ((at - plot.left) / plot.width) * rpmMax;
    if (severity.trend_rpm.length > 0) {
      setHovered(severity.trend_rpm[nearest(severity.trend_rpm, rpm)]);
    }
  }

  const readings =
    hovered === null
      ? []
      : series
          .map((s) => {
            const i = nearest(s.severity.trend_rpm, hovered);
            return { ...s, rpm: s.severity.trend_rpm[i], mmS: s.severity.trend_mm_s[i] };
          })
          .filter((s) => Math.abs(s.rpm - hovered) <= NEAR * rpmMax);

  return (
    <figure className="space-y-2">
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full touch-none select-none"
          role="img"
          aria-label={t('workspace.trend.summary', {
            value: fmt.mmS(severity.sweep_max_mm_s),
            rpm: fmt.rpm(severity.sweep_max_rpm),
          })}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHovered(null)}
        >
          <ZoneFrame severity={severity} plot={plot} xTitle={t('workspace.trend.speedAxis')}>
            {niceTicks(0, rpmMax, 5).map((tick) => (
              <text
                key={tick}
                x={x(tick)}
                y={plot.top + plot.height + 14}
                textAnchor="middle"
                fontSize={FONT_SIZE}
                className="fill-ink-300"
              >
                {fmt.number(tick)}
              </text>
            ))}

            {series.map(({ severity: s, isEarlier, path }) => (
              <g key={String(isEarlier)}>
                <path
                  d={path}
                  fill="none"
                  className={isEarlier ? 'stroke-earlier' : 'stroke-accent-400'}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeDasharray={isEarlier ? '5 4' : undefined}
                />
                {/* Rated point at operating speed */}
                <circle
                  cx={x(s.operating_rpm)}
                  cy={plot.y(s.velocity_mm_s)}
                  r={4.5}
                  className={`${isEarlier ? 'fill-earlier' : 'fill-accent-400'} stroke-ink-800`}
                  strokeWidth={2}
                />
              </g>
            ))}

            {hovered !== null && (
              <g pointerEvents="none">
                <line
                  x1={x(hovered)}
                  x2={x(hovered)}
                  y1={plot.top}
                  y2={plot.top + plot.height}
                  className="stroke-ink-100"
                  strokeOpacity={0.4}
                />
                {readings.map(({ isEarlier, rpm, mmS }) => (
                  <circle
                    key={String(isEarlier)}
                    cx={x(rpm)}
                    cy={plot.y(mmS)}
                    r={4}
                    className={`${isEarlier ? 'fill-earlier' : 'fill-accent-400'} stroke-ink-800`}
                    strokeWidth={2}
                  />
                ))}
              </g>
            )}
          </ZoneFrame>
        </svg>

        {hovered !== null && (
          <Readout at={x(hovered) / W}>
            <div className="font-mono text-ink-300 tabular-nums">{fmt.rpm(hovered)}</div>
            {[...readings].reverse().map(({ isEarlier, mmS }) => (
              <div key={String(isEarlier)} className="flex items-center gap-1.5">
                {earlier && <LineKey earlier={isEarlier} />}
                <span className="font-mono text-ink-50 tabular-nums">{fmt.mmS(mmS)}</span>
              </div>
            ))}
          </Readout>
        )}
      </div>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-300">
        {earlier ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <LineKey />
              {earlier.nameOfLater}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <LineKey earlier />
              {earlier.name}
            </span>
          </>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <LineKey />
            {t('workspace.trend.series', {
              band: fmt.hzRange(severity.band_lo_hz, severity.band_hi_hz),
            })}
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span
            className={`h-2 w-2 rounded-full ${earlier ? 'bg-ink-300' : 'bg-accent-400'}`}
            aria-hidden
          />
          {t('workspace.trend.ratedPoint')}
        </span>
      </figcaption>
    </figure>
  );
}
