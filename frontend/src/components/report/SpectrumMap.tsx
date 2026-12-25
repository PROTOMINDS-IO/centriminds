// Every spectrum of the sweep, seen from above: frequency across, speed
// upwards, the vibration velocity as colour. On it the strongest order lines,
// whose rays show what follows the speed, and the likely resonances.
import { useEffect, useMemo, useRef } from 'react';

import type { PhysicsResults, SpectrogramRead } from '../../api/types';
import { useI18n } from '../../i18n';
import { colormap, colormapGradient } from '../../lib/colormaps';
import { isLikelyZone, isWeakMatch, lineLabel, strongestLines } from '../../lib/sources';
import { niceTicks } from '../../lib/ticks';
import { useSettingsStore } from '../../store/settingsStore';
import { legendTicks } from '../waterfall/legend';
import { ampScale, buildData } from '../waterfall/model';
import ChartLabels from './ChartLabels';
import FrequencyAxis, { AXIS_HEIGHT } from './FrequencyAxis';
import {
  CHART_WIDTH,
  FONT_SIZE,
  MAP_HEIGHT,
  MAP_PIXELS,
  PAD_LEFT,
  placeLabels,
  PLOT_WIDTH,
  roomAbove,
} from './plot';
import { rasterOf } from './raster';

/** Order lines drawn, the strongest ones. */
const LINES = 5;

export default function SpectrumMap({
  spectrogram,
  physics,
  freqMax,
}: {
  spectrogram: SpectrogramRead;
  /** For the lines and the resonances on it. */
  physics: PhysicsResults | undefined;
  /** Top of the frequency axis. */
  freqMax: number;
}) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const scheme = useSettingsStore((s) => s.colormap);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const { data, scale } = useMemo(() => {
    const data = buildData(spectrogram, {
      rpmFilter: null,
      freqFilter: { min: 0, max: freqMax },
    });
    return { data, scale: { ...ampScale(data, 'linear', 'balanced'), maxAmp: data.maxAmp } };
  }, [spectrogram, freqMax]);
  const { rpmMin, rpmMax } = data;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { width, height } = canvas;
    const colour = colormap(scheme, 'light');
    const image = ctx.createImageData(width, height);
    rasterOf(data, width, height, freqMax).forEach((value, i) => {
      const rgb = colour(scale.colourUnit(value));
      for (let c = 0; c < 3; c++) image.data[4 * i + c] = 255 * rgb[c];
      image.data[4 * i + 3] = 255;
    });
    ctx.putImageData(image, 0, 0);
  }, [data, scale, scheme, freqMax]);

  const x = (freq: number) => PAD_LEFT + (freq / freqMax) * PLOT_WIDTH;
  const y = (rpm: number) => MAP_HEIGHT * (1 - (rpm - rpmMin) / (rpmMax - rpmMin));

  const lines = (physics ? strongestLines(physics) : [])
    .filter(({ peak }) => !isWeakMatch(peak))
    .slice(0, LINES)
    .flatMap(({ line }) => physics?.order_lines?.find((l) => l.id === line?.id) ?? [])
    .map((line) => ({
      id: line.id,
      text: lineLabel(line, physics?.machine?.components, i18n, 2),
      points: line.rpm
        .map((rpm, i) => ({ x: x(line.freq_hz[i]), y: y(rpm) }))
        .filter((p) => p.x <= PAD_LEFT + PLOT_WIDTH),
    }))
    .filter(({ points }) => points.length > 1);
  // Named where they leave the plot, at the top or on the right.
  const labels = placeLabels(
    lines.map(({ text, points }) => ({ text, ...points[points.length - 1] })),
  );
  const zones = (physics?.resonance_zones ?? []).filter(
    (z) => isLikelyZone(z) && z.hi_hz <= freqMax,
  );

  const above = roomAbove(labels);
  const height = above + MAP_HEIGHT + AXIS_HEIGHT;
  const share = (value: number, of: number) => `${(100 * value) / of}%`;
  return (
    <figure>
      <div className="relative">
        <canvas
          ref={canvasRef}
          width={MAP_PIXELS.lines}
          height={MAP_PIXELS.spectra}
          aria-hidden
          className="absolute"
          style={{
            left: share(PAD_LEFT, CHART_WIDTH),
            top: share(above, height),
            width: share(PLOT_WIDTH, CHART_WIDTH),
            height: share(MAP_HEIGHT, height),
          }}
        />
        <svg
          viewBox={`0 ${-above} ${CHART_WIDTH} ${height}`}
          className="relative block w-full"
          role="img"
          aria-label={t('report.map')}
        >
          {zones.flatMap((z) =>
            [z.lo_hz, z.hi_hz].map((edge) => (
              <line
                key={`${z.center_hz}-${edge}`}
                x1={x(edge)}
                x2={x(edge)}
                y1={0}
                y2={MAP_HEIGHT}
                strokeDasharray="4 3"
                strokeOpacity={0.6}
                className="stroke-ink-50"
              />
            )),
          )}
          {lines.map(({ id, points }) => (
            <path
              key={id}
              d={points
                .map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                .join('')}
              fill="none"
              className="stroke-ink-50"
              strokeWidth={0.8}
              strokeOpacity={0.55}
            />
          ))}
          <ChartLabels labels={labels} />
          {niceTicks(rpmMin, rpmMax, 6).map((tick) => (
            <g key={tick}>
              <line
                x1={PAD_LEFT - 3}
                x2={PAD_LEFT}
                y1={y(tick)}
                y2={y(tick)}
                className="stroke-ink-500"
              />
              <text
                x={PAD_LEFT - 6}
                y={y(tick) + 3.5}
                textAnchor="end"
                fontSize={FONT_SIZE}
                className="fill-ink-300"
              >
                {fmt.number(tick)}
              </text>
            </g>
          ))}
          <text
            transform={`translate(10 ${MAP_HEIGHT / 2}) rotate(-90)`}
            textAnchor="middle"
            fontSize={FONT_SIZE}
            className="fill-ink-300"
          >
            {t('workspace.scene.speedAxis')}
          </text>
          <FrequencyAxis max={freqMax} y={MAP_HEIGHT} />
        </svg>
      </div>
      <figcaption
        className="mt-2 flex items-start justify-between gap-6 text-[11px] text-ink-300"
        style={{ paddingLeft: share(PAD_LEFT, CHART_WIDTH) }}
      >
        <span>
          {t('report.mapNote')}
          {zones.length > 0 && ` ${t('report.mapZones')}`}
        </span>
        <span className="flex shrink-0 items-start gap-2 pr-3 pb-4">
          {t('workspace.units.mmS')}
          <span className="relative mt-[3px] block h-2.5 w-44">
            <span
              className="absolute inset-0 ring-1 ring-edge/15"
              style={{ background: colormapGradient(scheme, 'light') }}
            />
            {legendTicks(scale, 0.2).map((tick) => (
              <span
                key={tick.value}
                className="absolute top-3 -translate-x-1/2 tabular-nums"
                style={{ left: share(tick.t, 1) }}
              >
                {fmt.number(Number(tick.value.toPrecision(2)), tick.value < 0.1 ? 2 : undefined)}
              </span>
            ))}
          </span>
        </span>
      </figcaption>
    </figure>
  );
}
