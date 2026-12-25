import type { Project } from '../api/types';
import { useI18n } from '../i18n';
import { zoneLabel } from '../lib/severity';
import { WarningIcon } from './ui/icons';
import ZoneBadge from './ZoneBadge';

/** How a project is rated, in a list: the zone with the value, and a warning
 *  sign where the machine passes the alarm level below operating speed. An
 *  older rating pulses while a new one is worked out (`pending`). */
export default function RatingCell({ project, pending }: { project: Project; pending: boolean }) {
  const { t, fmt } = useI18n();
  const { severity } = project;
  if (!severity) {
    return (
      <span className="text-xs text-ink-400">
        {t(pending ? 'workspace.condition.analysing' : 'app.dashboard.notAnalysed')}
      </span>
    );
  }
  const { zone, velocity_mm_s, sweep_max_zone, sweep_max_mm_s, sweep_max_rpm } = severity;
  const below =
    zone !== 'alarm' &&
    zone !== 'shutdown' &&
    (sweep_max_zone === 'alarm' || sweep_max_zone === 'shutdown') &&
    t('findings.below', {
      value: fmt.mmS(sweep_max_mm_s),
      rpm: fmt.rpm(sweep_max_rpm),
      zone: zoneLabel(sweep_max_zone, t),
    });
  return (
    <span
      className={`inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${pending ? 'animate-pulse' : ''}`}
      title={pending ? t('workspace.condition.analysing') : undefined}
    >
      <ZoneBadge zone={zone} />
      <span className="font-mono text-ink-200 tabular-nums">{fmt.mmS(velocity_mm_s)}</span>
      {below && (
        <span title={below}>
          <WarningIcon className="text-zone-alarm-text" />
          <span className="sr-only">{below}</span>
        </span>
      )}
    </span>
  );
}
