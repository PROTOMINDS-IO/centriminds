import { useI18n } from '../../i18n';
import { niceTicks } from '../../lib/ticks';
import { FONT_SIZE, PAD_LEFT, PLOT_WIDTH } from './plot';

/** The room it takes under a plot. */
export const AXIS_HEIGHT = 30;

/** The ticks and title of the frequency axis under a chart of the report,
 *  whose plot ends at `y`. */
export default function FrequencyAxis({ max, y }: { max: number; y: number }) {
  const { t, fmt } = useI18n();
  return (
    <g fontSize={FONT_SIZE} textAnchor="middle" className="fill-ink-300">
      {niceTicks(0, max, 8).map((tick) => {
        const x = PAD_LEFT + (tick / max) * PLOT_WIDTH;
        return (
          <g key={tick}>
            <line x1={x} x2={x} y1={y} y2={y + 3} className="stroke-ink-500" />
            <text x={x} y={y + 14}>
              {fmt.number(tick)}
            </text>
          </g>
        );
      })}
      <text x={PAD_LEFT + PLOT_WIDTH / 2} y={y + 27}>
        {t('workspace.scene.frequencyAxis')}
      </text>
    </g>
  );
}
