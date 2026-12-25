// Condition section: the rating, what stands out, what has changed since the
// machine's last measurement, the speed trend behind the rating, and the known
// structural modes. Machine inputs live on the Machine section.
import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';

import type { DecanterSeverity, PhysicsResults, Project, StructuralModeCheck } from '../api/types';
import { useMeasurementBefore } from '../hooks/useMeasurementBefore';
import { useI18n } from '../i18n';
import { ratingChanges } from '../lib/changes';
import { findings } from '../lib/findings';
import { structuralModeName } from '../lib/machineName';
import { measuredAt } from '../lib/measurement';
import { sourceLabel, type Components } from '../lib/sources';
import SpeedTrendChart from './charts/SpeedTrendChart';
import FindingsList from './FindingsList';
import Rating from './Rating';
import { Spinner } from './ui/controls';
import Panel from './ui/Panel';
import { RichText } from './ui/RichText';

interface Props {
  project: Project | undefined;
  physics: PhysicsResults | undefined;
  isAnalyzing: boolean;
  /** Jump to where the machine's own limits are entered. */
  onEnterLimits: () => void;
}

export default function ConditionPanel({ project, physics, isAnalyzing, onEnterLimits }: Props) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const sev = physics?.severity;
  /** Distance between the measurement's spectrum lines. */
  const freqStepHz = project?.freq_step_hz ?? 0;
  const found = useMemo(
    () => (physics ? findings(physics, freqStepHz, i18n) : []),
    [physics, freqStepHz, i18n],
  );

  if (!sev) {
    return (
      <Panel>
        <div className="flex items-center gap-3 text-sm text-ink-300">
          <Spinner />
          {isAnalyzing ? t('workspace.condition.analysingLong') : t('workspace.condition.waiting')}
        </div>
      </Panel>
    );
  }

  return (
    <div className="space-y-4">
      <Panel>
        <Rating severity={sev} onEnterLimits={onEnterLimits} />
      </Panel>

      {found.length > 0 && (
        <Panel title={t('findings.title')}>
          <FindingsList findings={found} />
          <p className="text-[11px] text-ink-400">{t('findings.note')}</p>
        </Panel>
      )}

      {project && <SinceBefore project={project} severity={sev} />}

      <Panel
        title={t('workspace.condition.trend')}
        meta={
          <RichText
            text={t('workspace.condition.sweepMax')}
            parts={{
              value: <Num>{fmt.mmS(sev.sweep_max_mm_s)}</Num>,
              rpm: <Num>{fmt.rpm(sev.sweep_max_rpm)}</Num>,
            }}
          />
        }
      >
        <SpeedTrendChart severity={sev} />
      </Panel>

      {physics?.structural_modes?.map((m) => (
        <ModeCard key={m.name} mode={m} components={physics.machine?.components} />
      ))}
    </div>
  );
}

/** What has changed since the measurement of the same machine before this one. */
function SinceBefore({ project, severity }: { project: Project; severity: DecanterSeverity }) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const { before, isPending } = useMeasurementBefore(project);
  if (isPending || !before?.severity) return null;
  return (
    <Panel title={t('history.since', { date: fmt.date(measuredAt(before)) })}>
      <FindingsList findings={ratingChanges(before.severity, severity, i18n)} />
      <Link
        to={`/machines/${project.machine_profile_id}/history?after=${project.id}`}
        className="link text-[11px]"
      >
        {t('history.more')}
      </Link>
    </Panel>
  );
}

/** One structural mode of the machine profile: its frequency and source, the
 *  speed at which the reference component's 1× (the profile's first
 *  mechanical one, usually the bowl) crosses it, if within the sweep, and the
 *  strongest response measured near it anywhere in the sweep (none when the
 *  spectra have no lines near it). */
function ModeCard({
  mode,
  components,
}: {
  mode: StructuralModeCheck;
  components: Components | undefined;
}) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const { response_mm_s: value, response_freq_hz: freq, response_rpm: rpm } = mode;
  return (
    <Panel
      title={structuralModeName(mode.name, i18n)}
      meta={
        <span className="font-mono text-xs text-mode tabular-nums">{fmt.hz(mode.freq_hz, 2)}</span>
      }
    >
      <p className="-mt-1.5 text-xs leading-relaxed text-ink-300">
        {mode.source}
        {mode.crossing_rpm != null && (
          <>
            {'; '}
            <RichText
              text={t('workspace.condition.modeCrossing', {
                component: sourceLabel(mode.crossing_component, components, i18n),
              })}
              parts={{ rpm: <Num>{fmt.rpm(mode.crossing_rpm)}</Num> }}
            />
          </>
        )}
        {'.'}
        {value != null && freq != null && rpm != null && (
          <>
            {' '}
            <RichText
              text={t('workspace.condition.modeResponse')}
              parts={{
                value: <Num>{fmt.mmS(value)}</Num>,
                frequency: <Num>{fmt.hz(freq, 2)}</Num>,
                rpm: <Num>{fmt.rpm(rpm)}</Num>,
              }}
            />
          </>
        )}
      </p>
    </Panel>
  );
}

/** A value inside running text: brighter, with aligned digits. */
function Num({ children }: { children: ReactNode }) {
  return <span className="text-ink-100 tabular-nums">{children}</span>;
}
