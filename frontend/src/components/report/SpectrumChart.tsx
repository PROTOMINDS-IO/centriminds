// One spectrum, with its strongest lines named.
import type { PhysicsResults, SpectrogramRead } from '../../api/types';
import { useI18n } from '../../i18n';
import { isWeakMatch, lineLabel, strongestLines } from '../../lib/sources';
import { ticksReaching } from '../../lib/ticks';
import ChartLabels from './ChartLabels';
import FrequencyAxis, { AXIS_HEIGHT } from './FrequencyAxis';
import { CHART_WIDTH, FONT_SIZE, PAD_LEFT, placeLabels, PLOT_WIDTH, roomAbove } from './plot';

const PLOT_HEIGHT = 120;
/** Named: at most this many lines, from this share of the highest. */
const NAMED = 5;
const NAMED_FROM = 0.1;

export default function SpectrumChart({
  spectrogram: spec,
  row,
  physics,
  freqMax,
}: {
  spectrogram: SpectrogramRead;
  /** Which of its spectra. */
  row: number;
  physics: PhysicsResults;
  /** Top of the frequency axis. */
  freqMax: number;
}) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const rpm = spec.ref_speeds[row];
  const points = spec.freq_axis
    .map((freq, i) => ({ freq, value: spec.z_matrix[row][i] }))
    .filter((p) => p.freq <= freqMax);
  const named = strongestLines({
    peaks: physics.peaks.filter((p) => Math.abs(p.rpm - rpm) < 0.5 && p.freq_hz <= freqMax),
    order_lines: physics.order_lines,
  }).filter(
    ({ peak }, i, all) => i < NAMED && peak.amplitude >= NAMED_FROM * all[0].peak.amplitude,
  );

  const ticks = ticksReaching(
    [...points.map((p) => p.value), ...named.map(({ peak }) => peak.amplitude)].reduce(
      (a, b) => Math.max(a, b),
      0.1,
    ),
    4,
  );
  const top = ticks[ticks.length - 1];
  const x = (freq: number) => PAD_LEFT + (freq / freqMax) * PLOT_WIDTH;
  const y = (value: number) => PLOT_HEIGHT * (1 - value / top);
  const labels = placeLabels(
    named.map(({ peak, line }) => ({
      x: x(peak.freq_hz),
      y: y(peak.amplitude),
      text:
        line && !isWeakMatch(peak)
          ? lineLabel(line, physics.machine?.components, i18n, 2)
          : fmt.hz(peak.freq_hz),
    })),
  );
  const above = roomAbove(labels);

  return (
    <svg
      viewBox={`0 ${-above} ${CHART_WIDTH} ${above + PLOT_HEIGHT + AXIS_HEIGHT}`}
      className="block w-full"
      role="img"
      aria-label={t('report.spectrum', { rpm: fmt.rpm(rpm) })}
    >
      {ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={PAD_LEFT}
            x2={PAD_LEFT + PLOT_WIDTH}
            y1={y(tick)}
            y2={y(tick)}
            className="stroke-ink-700"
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
        transform={`translate(10 ${PLOT_HEIGHT / 2}) rotate(-90)`}
        textAnchor="middle"
        fontSize={FONT_SIZE}
        className="fill-ink-300"
      >
        {t('workspace.units.mmS')}
      </text>
      <path
        d={points
          .map((p, i) => `${i ? 'L' : 'M'}${x(p.freq).toFixed(1)} ${y(p.value).toFixed(1)}`)
          .join('')}
        fill="none"
        className="stroke-accent-400"
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      <ChartLabels labels={labels} />
      <FrequencyAxis max={freqMax} y={PLOT_HEIGHT} />
    </svg>
  );
}
