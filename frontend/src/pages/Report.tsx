// The report of a measurement: a page to print, or to save as PDF from the
// browser's print dialog. The rating with what stands out, the vibration over
// speed, the spectra, the strongest lines, and the user's annotations and
// notes. On screen it is a sheet of paper, light in either theme. It has no
// top bar, so it sits outside the Layout, whose scroll area would cut the
// print off after a page.
import { useMemo, type ReactNode } from 'react';
import { useParams } from 'react-router';

import type { AnnotationRead, PhysicsResults, Project, SpectrogramRead } from '../api/types';
import BackLink from '../components/BackLink';
import SpeedTrendChart from '../components/charts/SpeedTrendChart';
import FindingsList from '../components/FindingsList';
import FormError from '../components/FormError';
import { DotMark } from '../components/Logo';
import PeakTable from '../components/PeakTable';
import ProjectNotFound from '../components/ProjectNotFound';
import Rating from '../components/Rating';
import { CHART_WIDTH, MAP_PIXELS, spectrumAt } from '../components/report/plot';
import SpectrumChart from '../components/report/SpectrumChart';
import SpectrumMap from '../components/report/SpectrumMap';
import { FOCUS_RING, Loading } from '../components/ui/controls';
import { DocumentIcon } from '../components/ui/icons';
import { annotationName, annotationPlace } from '../components/waterfall/annotationText';
import { useAnnotations, useAppConfig, useSpectrogramPreview } from '../hooks/queries';
import { useAnalysedProject } from '../hooks/useAnalysedProject';
import { useMeasurementBefore } from '../hooks/useMeasurementBefore';
import { usePageTitle } from '../hooks/usePageTitle';
import { useI18n } from '../i18n';
import { ratingChanges } from '../lib/changes';
import { findings } from '../lib/findings';
import { projectMachine, SENSOR_DIRECTIONS } from '../lib/machineName';
import { measuredAt, sourceFile } from '../lib/measurement';
import { shownUpTo, WORTH_SHOWING } from '../lib/shownRange';
import { useWide } from '../lib/viewport';

export default function Report() {
  const { t } = useI18n();
  const projectId = Number(useParams().id);
  const { project, notFound, physics, current, analyzeError, reanalyse } =
    useAnalysedProject(projectId);
  const spectrogram = useSpectrogramPreview(projectId, MAP_PIXELS);
  const annotations = useAnnotations(projectId);
  const { before, isPending } = useMeasurementBefore(project);
  usePageTitle(project && `${project.name} – ${t('report.title')}`);

  if (notFound) return <ProjectNotFound />;
  const error = analyzeError ?? spectrogram.error ?? annotations.error;
  // Nothing to print before all of it is there, nor with the results of an
  // earlier machine profile or earlier limits.
  const ready = project && physics && current && spectrogram.data && annotations.data && !isPending;
  return (
    <main className="min-h-full bg-ink-950 print:bg-white">
      <div className="mx-auto flex max-w-[52rem] items-center justify-between gap-4 px-4 py-3 print:hidden">
        <BackLink to={`/projects/${projectId}`} label={t('report.back')} />
        <button
          type="button"
          disabled={!ready}
          onClick={() => window.print()}
          className="btn btn-primary"
        >
          <DocumentIcon />
          {t('report.print')}
        </button>
      </div>
      {ready ? (
        <Sheet
          project={project}
          physics={physics}
          before={before}
          spectrogram={spectrogram.data}
          annotations={annotations.data}
        />
      ) : error ? (
        <div className="mx-auto max-w-md space-y-3 p-6">
          <FormError error={error} />
          {analyzeError && (
            <button type="button" onClick={reanalyse} className="btn btn-outline">
              {t('workspace.condition.reanalyse')}
            </button>
          )}
        </div>
      ) : (
        <div className="h-64">
          <Loading>{t('report.preparing')}</Loading>
        </div>
      )}
    </main>
  );
}

function Sheet({
  project,
  physics,
  before,
  spectrogram,
  annotations,
}: {
  project: Project;
  physics: PhysicsResults;
  /** The machine's measurement before this one. */
  before: Project | undefined;
  spectrogram: SpectrogramRead;
  annotations: AnnotationRead[];
}) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const version = useAppConfig().data?.version ?? '';
  const found = useMemo(
    () => findings(physics, project.freq_step_hz, i18n),
    [physics, project.freq_step_hz, i18n],
  );
  const { severity } = physics;
  if (!severity) return null;
  const row = spectrumAt(spectrogram, severity.operating_rpm);
  const freqMax = shownUpTo(spectrogram, severity.operating_rpm);
  const spectrumTitle = t('report.spectrum', { rpm: fmt.rpm(spectrogram.ref_speeds[row]) });
  const components = physics.machine?.components ?? [];
  const cutOff = freqMax < project.freq_max_hz && (
    <p className="text-[11px] text-ink-300">
      {t('workspace.range.upTo', {
        frequency: fmt.hz(freqMax, 0),
        percent: fmt.percent(WORTH_SHOWING),
      })}
    </p>
  );

  return (
    <div className="pb-10 print:pb-0">
      <article
        data-theme="light"
        // As wide as the charts are drawn, so that their text has its size.
        style={{ maxWidth: `calc(${CHART_WIDTH}px + 6rem)` }}
        className="mx-auto space-y-7 bg-ink-800 p-5 text-ink-100 shadow-card [print-color-adjust:exact] md:p-12 print:max-w-none! print:space-y-5 print:p-0 print:shadow-none"
      >
        <header className="flex items-start justify-between gap-6 border-b border-ink-600 pb-4">
          <div className="min-w-0">
            <p className="text-xs text-ink-300">
              {t('report.title')} · {fmt.date(new Date())}
            </p>
            <h1 className="text-2xl font-semibold text-ink-50">{project.name}</h1>
            <p className="mt-1 text-sm text-ink-200">{projectMachine(project, i18n)}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-[11px] text-ink-300">
            CentriMinds {version}
            <DotMark size={40} intensity={0} hovered={false} />
          </div>
        </header>

        <Facts project={project} />

        <div className="grid gap-7 sm:grid-cols-[15rem_1fr] sm:gap-8 print:grid-cols-[15rem_1fr]">
          <Section title={t('report.rating')}>
            <Rating severity={severity} />
            <p className="text-[11px] text-ink-300">
              {t('report.basis', { band: fmt.hzRange(severity.band_lo_hz, severity.band_hi_hz) })}
            </p>
          </Section>
          {found.length > 0 && (
            <Section title={t('findings.title')}>
              <FindingsList findings={found} />
              <p className="text-[11px] text-ink-400">{t('findings.note')}</p>
            </Section>
          )}
        </div>

        {before?.severity && (
          <Section title={t('history.since', { date: fmt.date(measuredAt(before)) })}>
            <FindingsList findings={ratingChanges(before.severity, severity, i18n)} />
          </Section>
        )}

        <Section title={t('workspace.condition.trend')}>
          <Chart title={t('workspace.condition.trend')}>
            <SpeedTrendChart severity={severity} width={CHART_WIDTH} height={180} />
          </Chart>
        </Section>

        <Section title={spectrumTitle}>
          <Chart title={spectrumTitle}>
            <SpectrumChart
              spectrogram={spectrogram}
              row={row}
              physics={physics}
              freqMax={freqMax}
            />
          </Chart>
          {cutOff}
        </Section>

        {physics.is_sweep !== false && (
          <Section title={t('report.map')}>
            <Chart title={t('report.map')}>
              <SpectrumMap spectrogram={spectrogram} physics={physics} freqMax={freqMax} />
            </Chart>
          </Section>
        )}

        <Section title={t('workspace.sources.strongest')} note={t('report.highestAt')}>
          <PeakTable physics={physics} limit={6} />
        </Section>

        {annotations.length > 0 && (
          <Section title={t('report.annotations')}>
            <ul className="space-y-1.5 text-xs">
              {annotations.map((a) => (
                <li key={a.id}>
                  <span className="font-medium">{annotationName(a, i18n)}</span>
                  {' · '}
                  <span className="tabular-nums">{annotationPlace(a, components, i18n)}</span>
                  {a.payload.text && (
                    <p className="whitespace-pre-wrap text-ink-200">{a.payload.text}</p>
                  )}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {project.notes_markdown.trim() && (
          <Section title={t('workspace.machine.notes')}>
            <p className="text-xs leading-relaxed whitespace-pre-wrap">
              {project.notes_markdown.trim()}
            </p>
          </Section>
        )}
      </article>
    </div>
  );
}

/** A chart, not drawn smaller than can be read: on a phone it scrolls
 *  sideways, with the arrow keys too. */
function Chart({ title, children }: { title: string; children: ReactNode }) {
  const wide = useWide();
  return (
    <div
      role="group"
      aria-label={title}
      tabIndex={wide ? undefined : 0}
      className={`overflow-x-auto print:overflow-visible ${FOCUS_RING}`}
    >
      <div className="min-w-160 print:min-w-0">{children}</div>
    </div>
  );
}

/** A part of the report, kept on one page. */
function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="min-w-0 break-inside-avoid space-y-3">
      <header className="flex items-baseline justify-between gap-4">
        <h2 className="text-sm font-semibold text-ink-50">{title}</h2>
        {note && <p className="text-[11px] text-ink-300">{note}</p>}
      </header>
      {children}
    </section>
  );
}

/** What was measured, where and how. What nobody filled in is left out. */
function Facts({ project }: { project: Project }) {
  const { t, fmt } = useI18n();
  const meta = project.measurement_metadata;
  const direction = SENSOR_DIRECTIONS.find((d) => d === meta?.sensor_direction);
  const facts: [string, string | null | undefined][] = [
    [t('workspace.machine.measuredOn'), project.measured_at && fmt.date(project.measured_at)],
    [t('workspace.machine.site'), meta?.site],
    [t('workspace.machine.sensorPosition'), meta?.sensor_location],
    [t('workspace.machine.direction'), direction && t(`workspace.machine.directions.${direction}`)],
    [t('workspace.machine.operator'), meta?.operator],
    [t('workspace.machine.speed'), fmt.rpmRange(project.rpm_min, project.rpm_max)],
    [
      t('workspace.machine.frequency'),
      t('workspace.machine.frequencyValue', {
        range: fmt.hzRange(project.freq_min_hz, project.freq_max_hz),
        step: `${fmt.number(project.freq_step_hz, 3)}\u00a0Hz`,
      }),
    ],
    [t('workspace.machine.spectra'), fmt.number(project.n_blocks, 0)],
    [t('workspace.machine.fileName'), sourceFile(project)],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs sm:grid-cols-3 print:grid-cols-3">
      {facts
        .filter(([, value]) => value)
        .map(([name, value]) => (
          <div key={name} className="min-w-0">
            <dt className="text-[11px] text-ink-300">{name}</dt>
            <dd className="break-words text-ink-100 tabular-nums">{value}</dd>
          </div>
        ))}
    </dl>
  );
}
