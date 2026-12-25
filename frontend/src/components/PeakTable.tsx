import type { PhysicsResults } from '../api/types';
import { useI18n } from '../i18n';
import { isWeakMatch, lineLabel, sourceLabel, strongestLines, WEAK_MATCH } from '../lib/sources';

interface Props {
  physics: PhysicsResults;
  limit?: number;
}

/** The `limit` strongest lines, each by its highest peak: the component
 *  orders on it, frequency, speed, amplitude (mm/s) and match confidence. */
export default function PeakTable({ physics, limit = 10 }: Props) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const components = physics.machine?.components;
  const top = strongestLines(physics).slice(0, limit);

  if (top.length === 0) {
    return <p className="text-sm text-ink-300">{t('workspace.sources.noPeaks')}</p>;
  }
  return (
    <div className="-mx-1 overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="text-[11px] text-ink-300">
          <tr className="border-b border-ink-700">
            <th className="px-1 py-1.5 text-left font-medium">
              {t('workspace.sources.columns.source')}
            </th>
            <th className="px-1 py-1.5 text-right font-medium">
              {t('workspace.sources.columns.frequency')}
            </th>
            <th className="px-1 py-1.5 text-right font-medium">{t('units.rpm')}</th>
            <th className="px-1 py-1.5 text-right font-medium">
              {t('workspace.sources.columns.amplitude')}
            </th>
            <th className="px-1 py-1.5 text-right font-medium">
              {t('workspace.sources.columns.match')}
            </th>
          </tr>
        </thead>
        <tbody>
          {top.map(({ peak: p, line }) => {
            // The label of a weak match is a guess, so it is dimmed.
            const weak = isWeakMatch(p);
            return (
              <tr key={`${p.block_idx}-${p.freq_hz}`} className="border-b border-ink-700/60">
                <td className={`px-1 py-1.5 ${weak ? 'text-ink-400' : 'text-ink-100'}`}>
                  {line ? lineLabel(line, components, i18n) : sourceLabel(null, components, i18n)}
                </td>
                <td className="px-1 py-1.5 text-right tabular-nums">{fmt.number(p.freq_hz, 2)}</td>
                <td className="px-1 py-1.5 text-right tabular-nums">{fmt.number(p.rpm, 0)}</td>
                <td className="px-1 py-1.5 text-right tabular-nums">
                  {fmt.number(p.amplitude, 2)}
                </td>
                <td className={`px-1 py-1.5 text-right tabular-nums ${weak ? 'text-ink-400' : ''}`}>
                  {line ? fmt.percent(p.confidence) : '–'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {top.some(({ peak, line }) => line && isWeakMatch(peak)) && (
        <p className="mt-2 px-1 text-[11px] text-ink-400">
          {t('workspace.sources.weakNote', { percent: fmt.percent(WEAK_MATCH) })}
        </p>
      )}
    </div>
  );
}
