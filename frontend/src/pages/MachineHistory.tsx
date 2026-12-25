// A machine over time (/machines/:id/history): its measurements at one
// measuring point, how the vibration has developed, and what has changed
// between two of them. Which two is in the address, so that a comparison can
// be linked to.
import { useId } from 'react';
import type { ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';

import type { Project } from '../api/types';
import BackLink from '../components/BackLink';
import BuiltBy from '../components/brand/BuiltBy';
import FitWidth from '../components/charts/FitWidth';
import LineKey from '../components/charts/LineKey';
import OverTimeChart, { type RatedProject } from '../components/charts/OverTimeChart';
import FormError from '../components/FormError';
import Card from '../components/history/Card';
import Comparison from '../components/history/Comparison';
import MeasurementTable from '../components/history/MeasurementTable';
import ProfileNotFound from '../components/machines/ProfileNotFound';
import PageScroll from '../components/PageScroll';
import { Loading } from '../components/ui/controls';
import { PencilIcon, UploadIcon } from '../components/ui/icons';
import { useProfiles } from '../hooks/queries';
import { usePageTitle } from '../hooks/usePageTitle';
import { useRatedProjects } from '../hooks/useRatedProjects';
import { useI18n } from '../i18n';
import { profileName } from '../lib/machineName';
import { byDate, measuredAt, measuringPoints, pointName, samePoint } from '../lib/measurement';

export default function MachineHistory() {
  const i18n = useI18n();
  const { t } = i18n;
  const profileId = Number(useParams().id);
  const ofThisMachine = (all: Project[]) => all.filter((p) => p.machine_profile_id === profileId);
  const profiles = useProfiles();
  const projects = useRatedProjects(ofThisMachine);
  const profile = profiles.data?.find((p) => p.id === profileId);
  const name = profile && profileName(profile, i18n);
  usePageTitle(name && t('history.of', { name }));

  const measurements = ofThisMachine(projects.data ?? []).sort(byDate);
  // A new one is likely to be of the measuring point on show.
  const shown = useSearchParams()[0].get('after') ?? measurements.at(-1)?.id;
  return (
    <PageScroll>
      <div className="mx-auto flex min-h-full max-w-5xl flex-col px-4 py-6 sm:px-6 sm:py-10">
        <BackLink to="/machines" label={t('app.machines.title')} className="mb-3 self-start" />
        <FormError error={profiles.error ?? projects.error} />
        {profiles.data && !profile && <ProfileNotFound />}
        {(profiles.isLoading || projects.isLoading) && <Loading />}
        {profile && projects.data && (
          <>
            <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-semibold text-ink-50">{name}</h1>
                {measurements.length > 0 && (
                  <p className="mt-1 text-sm text-ink-300">
                    {t('history.count', { count: measurements.length })}
                  </p>
                )}
              </div>
              {!profile.builtin && (
                <div className="flex flex-wrap gap-2">
                  <Link to={`/machines/${profileId}`} className="btn btn-outline">
                    <PencilIcon />
                    {t('history.editProfile')}
                  </Link>
                  <Link
                    to={`/upload?machine=${profileId}&point=${shown ?? ''}`}
                    className="btn btn-primary"
                  >
                    <UploadIcon />
                    {t('app.upload.title')}
                  </Link>
                </div>
              )}
            </header>
            {profile.builtin ? (
              <Note title={t('history.generic')}>{t('history.genericText')}</Note>
            ) : measurements.length === 0 ? (
              <Note title={t('history.none')}>{t('history.noneText')}</Note>
            ) : (
              <Measurements measurements={measurements} isPending={projects.isPending} />
            )}
          </>
        )}
        <BuiltBy className="mt-auto justify-center pt-10" />
      </div>
    </PageScroll>
  );
}

function Note({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="card-glass mx-auto mt-8 max-w-lg space-y-2 text-center">
      <h2 className="text-lg font-semibold text-ink-50">{title}</h2>
      <p className="text-sm text-ink-300">{children}</p>
    </div>
  );
}

/** Which measurements to show: those at the measuring point of the one asked
 *  for (else of the latest), and the two of them to compare. */
function choose(measurements: Project[], afterId: number, beforeId: number) {
  const latest = measurements[measurements.length - 1];
  const asked = measurements.find((p) => p.id === afterId) ?? latest;
  const series = measurements.filter((p) => samePoint(p, asked));
  if (asked === series[0]) {
    // Nothing was before the first one: it is what the latest compares with.
    return {
      series,
      after: series[series.length - 1],
      before: series.length > 1 ? asked : undefined,
    };
  }
  const earlier = series.slice(0, series.indexOf(asked));
  const before = earlier.find((p) => p.id === beforeId) ?? earlier[earlier.length - 1];
  return { series, after: asked, before };
}

function Measurements({
  measurements,
  isPending,
}: {
  /** At least one, oldest first. */
  measurements: Project[];
  isPending: (project: Project) => boolean;
}) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const [params, setParams] = useSearchParams();
  const { series, after, before } = choose(
    measurements,
    Number(params.get('after')),
    Number(params.get('before')),
  );
  const compare = (after: string, before: string | null = params.get('before')) =>
    setParams({ after, ...(before && { before }) }, { replace: true });

  const points = measuringPoints(measurements);
  const label = (p: Project) => `${fmt.date(measuredAt(p))} · ${p.name}`;
  const rated = series.filter((p): p is RatedProject => p.severity !== null);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2 lg:auto-cols-fr lg:grid-flow-col">
        {points.length > 1 && (
          <Choice
            label={t('history.point')}
            value={points.find((p) => samePoint(p, after))!.id}
            options={points.map((p) => [p.id, pointName(p, i18n) || t('history.noPoint')])}
            onChange={(id) => compare(id, null)}
          />
        )}
        {before && (
          <>
            <Choice
              label={t('history.measurement')}
              mark={<LineKey />}
              value={after.id}
              options={series
                .slice(1)
                .reverse()
                .map((p) => [p.id, label(p)])}
              onChange={(id) => compare(id)}
            />
            <Choice
              label={t('history.comparedWith')}
              mark={<LineKey earlier />}
              value={before.id}
              options={series
                .slice(0, series.indexOf(after))
                .reverse()
                .map((p) => [p.id, label(p)])}
              onChange={(id) => compare(String(after.id), id)}
            />
          </>
        )}
      </div>

      {before ? (
        <Comparison before={before} after={after} />
      ) : (
        <p className="text-sm text-ink-300 lg:col-span-2">
          {t(points.length > 1 ? 'history.firstHere' : 'history.first')}
        </p>
      )}

      {rated.length > 1 && (
        <Card title={t('history.overTime.title')}>
          <FitWidth>
            {(width) => (
              <OverTimeChart
                measurements={rated}
                after={rated.find((p) => p === after) ?? rated[rated.length - 1]}
                before={before}
                width={width}
              />
            )}
          </FitWidth>
          {series.some((p) => p.measured_at === null) && (
            <p className="text-[11px] text-ink-300">{t('history.overTime.uploaded')}</p>
          )}
        </Card>
      )}
      <Card title={t('history.all.title')} className={rated.length > 1 ? '' : 'lg:col-span-2'}>
        <MeasurementTable measurements={series} isPending={isPending} />
      </Card>
    </div>
  );
}

/** A labelled select of measurements, by id. */
function Choice({
  label,
  mark,
  value,
  options,
  onChange,
}: {
  label: string;
  /** The key of the measurement's line in the charts. */
  mark?: ReactNode;
  value: number;
  options: [id: number, label: string][];
  onChange: (id: string) => void;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="label flex! items-center gap-1.5">
        {mark}
        {label}
      </label>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}
