import type { Condition } from '../../api/types';
import { useI18n } from '../../i18n';
import { lineChanges } from '../../lib/changes';
import { lineLabel } from '../../lib/sources';
import LineKey from '../charts/LineKey';

/** The most lines listed. */
const LIMIT = 8;

/** The highest lines at operating speed, in both measurements. */
export default function LineTable({
  before,
  after,
  nameOfEarlier,
  nameOfLater,
}: {
  before: Condition;
  after: Condition;
  nameOfEarlier: string;
  nameOfLater: string;
}) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const rows = lineChanges(before, after).slice(0, LIMIT);
  const hidden = rows.some((row) => row.before === null || row.after === null);
  const value = (mmS: number | null) => (mmS === null ? '–' : fmt.number(mmS, 2));
  const cell = 'py-1.5 pl-3 text-right tabular-nums';
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="text-[11px] text-ink-300">
            <tr className="border-b border-ink-700 [&>th]:align-bottom [&>th]:font-medium">
              <th className="py-1.5 text-left">{t('history.lines.line')}</th>
              <th className={cell}>{t('workspace.units.hz')}</th>
              <th className={cell}>
                <LineKey earlier className="mb-1 ml-auto" />
                {nameOfEarlier}
              </th>
              <th className={cell}>
                <LineKey className="mb-1 ml-auto" />
                {nameOfLater}
              </th>
              <th className={cell}>{t('history.lines.change')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={`${row.members.length}-${row.freq_hz}`}
                className="border-b border-ink-700/60"
              >
                <td
                  className={`py-1.5 ${row.members.length > 0 ? 'text-ink-100' : 'text-ink-300'}`}
                >
                  {row.members.length > 0
                    ? lineLabel(row, after.components, i18n, 2)
                    : t('sources.unattributed')}
                </td>
                <td className={cell}>{fmt.number(row.freq_hz, 1)}</td>
                <td className={cell}>{value(row.before)}</td>
                <td className={`${cell} text-ink-50`}>{value(row.after)}</td>
                <td className={cell}>
                  {row.before === null || row.after === null
                    ? '–'
                    : fmt.change(row.before, row.after)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hidden && <p className="text-[11px] text-ink-300">{t('history.lines.unknown')}</p>}
    </div>
  );
}
