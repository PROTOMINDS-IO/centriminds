import { Link } from 'react-router';

import type { Project } from '../../api/types';
import { useI18n } from '../../i18n';
import { measuredAt } from '../../lib/measurement';
import RatingCell from '../RatingCell';
import { FOCUS_RING } from '../ui/controls';

/** A machine's measurements, the latest first, each a link to it. */
export default function MeasurementTable({
  measurements,
  isPending,
}: {
  /** Oldest first. */
  measurements: Project[];
  isPending: (project: Project) => boolean;
}) {
  const { t, fmt } = useI18n();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="text-[11px] text-ink-300">
          <tr className="border-b border-ink-700 [&>th]:font-medium">
            <th className="py-1.5 text-left">{t('history.all.date')}</th>
            <th className="py-1.5 pl-3 text-left">{t('history.measurement')}</th>
            <th className="py-1.5 pl-3 text-left">{t('history.overTime.rated')}</th>
          </tr>
        </thead>
        <tbody>
          {[...measurements].reverse().map((p) => (
            <tr key={p.id} className="border-b border-ink-700/60">
              <td className="py-1.5 whitespace-nowrap text-ink-300 tabular-nums">
                <time dateTime={measuredAt(p)}>{fmt.date(measuredAt(p))}</time>
              </td>
              <td className="py-1.5 pl-3">
                <Link
                  to={`/projects/${p.id}`}
                  className={`rounded-sm font-medium text-ink-50 hover:text-accent-200 hover:underline ${FOCUS_RING}`}
                >
                  {p.name}
                </Link>
              </td>
              <td className="py-1.5 pl-3">
                <RatingCell project={p} pending={isPending(p)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
