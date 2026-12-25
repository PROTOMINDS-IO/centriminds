// Says which part of the frequency axis is drawn when it is not all of it, and
// changes that. The workspace opens without the frequencies where there is
// nothing to see (hooks/useShownSpectra.ts); nobody should have to guess that.
import type { ShownSpectra } from '../../hooks/useShownSpectra';
import { useI18n } from '../../i18n';
import { WORTH_SHOWING } from '../../lib/shownRange';
import { useUIStore } from '../../store/uiStore';

export default function RangeNote({
  range,
  worthShowingUpTo,
  freqMax,
}: Pick<ShownSpectra, 'range' | 'worthShowingUpTo'> & {
  /** Where the measurement ends (Hz). */
  freqMax: number;
}) {
  const { t, fmt } = useI18n();
  const wanted = useUIStore((s) => s.freqRange);
  const show = useUIStore((s) => s.setFreqRange);
  if (!range && worthShowingUpTo === null) return null;

  const hz = (v: number) => fmt.hz(v, 0);
  return (
    <p className="text-ink-300">
      {wanted === 'auto' &&
        t('workspace.range.upTo', {
          frequency: hz(worthShowingUpTo ?? freqMax),
          percent: fmt.percent(WORTH_SHOWING),
        })}
      {typeof wanted === 'object' &&
        t('workspace.range.between', { from: fmt.number(wanted.min), to: hz(wanted.max) })}{' '}
      <button
        type="button"
        onClick={() => show(range ? 'all' : 'auto')}
        className="link pointer-events-auto"
      >
        {range
          ? t('workspace.range.showAll', { frequency: hz(freqMax) })
          : t('workspace.range.showLess', { frequency: hz(worthShowingUpTo ?? freqMax) })}
      </button>
    </p>
  );
}
