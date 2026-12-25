import { useMemo, useState } from 'react';

import type { Project } from '../../api/types';
import { useCondition } from '../../hooks/queries';
import { useI18n } from '../../i18n';
import { changes } from '../../lib/changes';
import { tellApart } from '../../lib/measurement';
import FitWidth from '../charts/FitWidth';
import SpeedTrendChart from '../charts/SpeedTrendChart';
import FindingsList from '../FindingsList';
import FormError from '../FormError';
import { Loading } from '../ui/controls';
import Card from './Card';
import LineTable from './LineTable';

/** Two measurements of a machine side by side: what has changed in words, the
 *  vibration over speed, and the lines at operating speed. */
export default function Comparison({ before, after }: { before: Project; after: Project }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { data: earlier, error: earlierError } = useCondition(before);
  const { data: later, error: laterError } = useCondition(after);
  const next = useMemo(
    () => earlier && later && { earlier, later, names: tellApart(before, after, i18n) },
    [earlier, later, before, after, i18n],
  );
  // The last two stay until the next are there, so that the page does not jump.
  const [shown, setShown] = useState(next);
  if (next && next !== shown) setShown(next);

  if (earlierError || laterError) {
    return (
      <Card title={t('history.changes.title')} className="lg:col-span-2">
        <Problem project={before} error={earlierError} />
        <Problem project={after} error={laterError} />
      </Card>
    );
  }
  const waiting = shown && !next ? 'opacity-60 transition-opacity delay-300' : '';
  return (
    <>
      <Card title={t('history.changes.title')} className={`lg:col-span-2 ${waiting}`}>
        {shown ? (
          <>
            <FindingsList findings={changes(shown.earlier, shown.later, i18n)} />
            <p className="text-[11px] text-ink-400">{t('findings.note')}</p>
          </>
        ) : (
          <div className="h-32">
            <Loading>{t('workspace.condition.analysing')}</Loading>
          </div>
        )}
      </Card>
      <Card title={t('history.overSpeed')} className={waiting}>
        {shown ? (
          <FitWidth>
            {(width) => (
              <SpeedTrendChart
                severity={shown.later.severity}
                earlier={{
                  severity: shown.earlier.severity,
                  name: shown.names[0],
                  nameOfLater: shown.names[1],
                }}
                width={width}
              />
            )}
          </FitWidth>
        ) : (
          <div className="h-64" />
        )}
      </Card>
      <Card
        title={t('history.lines.title')}
        meta={t('workspace.condition.unit')}
        className={waiting}
      >
        {shown && (
          <LineTable
            before={shown.earlier}
            after={shown.later}
            nameOfEarlier={shown.names[0]}
            nameOfLater={shown.names[1]}
          />
        )}
      </Card>
    </>
  );
}

/** Why a measurement cannot be compared, if it cannot. */
function Problem({ project, error }: { project: Project; error: unknown }) {
  if (!error) return null;
  return (
    <div className="space-y-1 text-sm">
      <p className="text-ink-100">{project.name}</p>
      <FormError error={error} />
    </div>
  );
}
