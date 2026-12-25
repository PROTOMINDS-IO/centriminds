// Machine section. What drives the analysis: the machine profile (whose
// components the peaks and order lines come from), this measurement's values
// of the profile's parameters (the differential speed of this run, the
// mains frequency) and the vibration limits it is rated against. A change to
// any of them makes the latest analysis out of date, and the workspace runs
// it again. The rest is record-keeping about the measurement. A field saves
// when it is left, a choice as soon as it is made; the limits save together.
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import type { MachineProfileRead, Project, ProjectUpdate, VibrationLimits } from '../api/types';
import { useProfiles, useProjects, useUpdateProject } from '../hooks/queries';
import { useSyncedValues } from '../hooks/useSyncedDraft';
import { useI18n } from '../i18n';
import { profileName, SENSOR_DIRECTIONS } from '../lib/machineName';
import { dayOf, sourceFile } from '../lib/measurement';
import { GENERAL_LIMITS, goodLimit, LEVELS } from '../lib/severity';
import FormError from './FormError';
import { CommitInput, CommitTextarea } from './ui/CommitInput';
import { FOCUS_RING, Field } from './ui/controls';
import Panel from './ui/Panel';

interface Props {
  project: Project;
}

type MetaKey = 'sensor_location' | 'sensor_direction' | 'operator' | 'site';

/** The first of the limits' fields, so other sections can take the user there. */
export const LIMITS_FIELD = 'limit-good_below';

export default function MachineInfoCard({ project }: Props) {
  const { t, fmt } = useI18n();
  const update = useUpdateProject();
  const profilesQ = useProfiles();
  const meta = project.measurement_metadata;
  const profiles = profilesQ.data ?? [];
  const generic = profiles.find((p) => p.builtin);
  const profile =
    profiles.find((p) => p.id === project.machine_profile_id) ??
    (project.machine_profile_id == null ? generic : undefined);
  /** Where this machine was measured before: measurements compare only where
   *  the position is written the same. */
  const positions = new Set(
    useProjects()
      .data?.filter((p) => p.machine_profile_id === project.machine_profile_id)
      .map((p) => p.measurement_metadata?.sensor_location?.trim()),
  );

  function patch(body: ProjectUpdate) {
    // A failure shows in the section (update.error).
    update.mutate({ id: project.id, body });
  }

  const saveMeta = (key: MetaKey, value: string) =>
    patch({ measurement_metadata: { [key]: value.trim() || null } });

  function saveDay(text: string) {
    // A day without a time is saved as its noon. One to come, or a year half
    // typed, is not saved, and the field shows it as invalid.
    const noon = text === '' ? null : new Date(`${text}T12:00`);
    if (noon && !(noon.getTime() > 0 && dayOf(noon) <= dayOf(new Date()))) return;
    patch({ measured_at: noon && noon.toISOString() });
  }

  function chooseProfile(id: number) {
    const chosen = profiles.find((p) => p.id === id);
    // Values set for another profile's parameters would not mean the same.
    patch({ machine_profile_id: chosen?.builtin ? null : id, machine_parameters: {} });
  }

  return (
    <div className="space-y-4">
      <FormError error={update.error} />

      <Panel title={t('workspace.machine.machine')}>
        <Field label={t('workspace.machine.profile')} htmlFor="profile">
          <select
            id="profile"
            className="select"
            value={profile?.id ?? ''}
            onChange={(e) => chooseProfile(Number(e.target.value))}
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {profileName(p, { t })}
              </option>
            ))}
          </select>
        </Field>
        <p className="-mt-1 text-[11px] leading-relaxed text-ink-300">
          {profile && !profile.builtin ? (
            <>
              <Link to={`/machines/${profile.id}`} className="link">
                {t('workspace.machine.editProfile')}
              </Link>
              {' · '}
              <Link to={`/machines/${profile.id}/history?after=${project.id}`} className="link">
                {t('workspace.machine.history')}
              </Link>
            </>
          ) : (
            <>
              {t('workspace.machine.genericNote')}{' '}
              <Link to="/machines" className="link">
                {t('workspace.machine.manageProfiles')}
              </Link>
            </>
          )}
        </p>
      </Panel>

      <Limits
        limits={project.vibration_limits}
        otherwise={profile?.data.vibration_limits ?? GENERAL_LIMITS}
        onChange={(limits) => patch({ vibration_limits: limits })}
      />

      {profile && profile.data.parameters.length > 0 && (
        <RunParameters
          profile={profile}
          values={project.machine_parameters}
          onChange={(values) => patch({ machine_parameters: values })}
        />
      )}

      <Panel title={t('workspace.machine.measurement')}>
        <p className="-mt-1 text-[11px] leading-relaxed text-ink-300">
          {t('workspace.machine.limitsNote')}
        </p>
        <Field label={t('workspace.machine.measuredOn')} htmlFor="measured">
          <CommitInput
            id="measured"
            type="date"
            min="1970-01-02"
            max={dayOf(new Date())}
            className="input invalid:border-danger invalid:ring-danger/30"
            value={project.measured_at ? dayOf(new Date(project.measured_at)) : ''}
            onCommit={saveDay}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('workspace.machine.sensorPosition')} htmlFor="loc">
            <CommitInput
              id="loc"
              className="input"
              placeholder={t('workspace.machine.sensorPlaceholder')}
              list="positions"
              value={meta?.sensor_location ?? ''}
              onCommit={(v) => saveMeta('sensor_location', v)}
            />
            <datalist id="positions">
              {[...positions].map((name) => name && <option key={name} value={name} />)}
            </datalist>
          </Field>
          <Field label={t('workspace.machine.direction')} htmlFor="dir">
            <select
              id="dir"
              className="select"
              value={meta?.sensor_direction ?? ''}
              onChange={(e) => saveMeta('sensor_direction', e.target.value)}
            >
              <option value="">–</option>
              {SENSOR_DIRECTIONS.map((d) => (
                <option key={d} value={d}>
                  {t(`workspace.machine.directions.${d}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('workspace.machine.site')} htmlFor="site">
            <CommitInput
              id="site"
              className="input"
              value={meta?.site ?? ''}
              onCommit={(v) => saveMeta('site', v)}
            />
          </Field>
          <Field label={t('workspace.machine.operator')} htmlFor="op">
            <CommitInput
              id="op"
              className="input"
              value={meta?.operator ?? ''}
              onCommit={(v) => saveMeta('operator', v)}
            />
          </Field>
        </div>
        <Field label={t('workspace.machine.notes')} htmlFor="notes">
          <CommitTextarea
            id="notes"
            className="input min-h-[4.5rem] resize-y"
            value={project.notes_markdown ?? ''}
            onCommit={(v) => patch({ notes_markdown: v })}
            placeholder={t('workspace.machine.notesPlaceholder')}
          />
        </Field>
      </Panel>

      <Panel title={t('workspace.machine.file')}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
          <Fact label={t('workspace.machine.fileName')}>{sourceFile(project)}</Fact>
          <Fact label={t('workspace.machine.exported')}>{project.odx_export_human ?? '–'}</Fact>
          <Fact label={t('workspace.machine.speed')}>
            {fmt.rpmRange(project.rpm_min, project.rpm_max)}
          </Fact>
          <Fact label={t('workspace.machine.frequency')}>
            {t('workspace.machine.frequencyValue', {
              range: fmt.hzRange(project.freq_min_hz, project.freq_max_hz),
              step: fmt.hz(project.freq_step_hz, 3),
            })}
          </Fact>
          <Fact label={t('workspace.machine.spectra')}>{fmt.number(project.n_blocks, 0)}</Fact>
        </dl>
      </Panel>
    </div>
  );
}

type Levels = { [K in keyof VibrationLimits]: number | null };

/** Whether the alarm and the shutdown level are there, and each level is
 *  above the one before. */
function areLimits(levels: Levels): levels is VibrationLimits {
  const given = LEVELS.map(({ key }) => levels[key]).filter((v) => v !== null);
  return (
    levels.alarm_at !== null &&
    levels.shutdown_at !== null &&
    given.every((v, i) => v > (given[i - 1] ?? 0))
  );
}

/** The vibration limits of this measurement alone. They count as a set, so
 *  they are saved once they make one. All empty leaves it to those the
 *  measurement has `otherwise`, which the fields show as placeholders. */
function Limits({
  limits,
  otherwise,
  onChange,
}: {
  limits: VibrationLimits | null;
  /** The machine profile's, or the general ones. */
  otherwise: VibrationLimits;
  onChange: (limits: VibrationLimits | null) => void;
}) {
  const { t, fmt } = useI18n();
  const [levels, setLevels] = useSyncedValues<Levels>(
    limits ?? { good_below: null, alarm_at: null, shutdown_at: null },
  );
  const empty = (l: Levels) => LEVELS.every(({ key }) => l[key] === null);
  const unsaved = !empty(levels) && !areLimits(levels);

  function save(key: keyof Levels, text: string) {
    const next = { ...levels, [key]: text.trim() === '' ? null : Number(text) };
    setLevels(next);
    if (areLimits(next)) onChange(next);
    else if (empty(next)) onChange(null);
  }

  /** What counts for a level left empty. */
  function placeholder(key: keyof Levels) {
    const set = empty(levels) ? otherwise : areLimits(levels) ? levels : null;
    return set ? fmt.number(key === 'good_below' ? goodLimit(set) : set[key]) : '';
  }

  return (
    <Panel title={t('workspace.machine.limits')} meta={t('workspace.condition.unit')}>
      <p
        role="status"
        className={`-mt-2 text-[11px] leading-relaxed ${unsaved ? 'text-danger-text' : 'text-ink-300'}`}
      >
        {t(unsaved ? 'workspace.machine.limitsUnsaved' : 'workspace.machine.limitsHint')}
      </p>
      <div
        role="group"
        aria-label={t('workspace.machine.limits')}
        className="grid grid-cols-3 gap-3"
      >
        {LEVELS.map(({ key, name }) => (
          <Field key={key} label={t(name)} htmlFor={`limit-${key}`}>
            <CommitInput
              id={`limit-${key}`}
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              className="input font-mono tabular-nums"
              placeholder={placeholder(key)}
              value={levels[key] === null ? '' : String(levels[key])}
              onCommit={(text) => save(key, text)}
            />
          </Field>
        ))}
      </div>
    </Panel>
  );
}

/** This measurement's values of the profile's parameters: the run-specific
 *  ones (differential speed, mains frequency) shown, the rest on request.
 *  An empty field uses the profile's value, shown as its placeholder. */
function RunParameters({
  profile,
  values,
  onChange,
}: {
  profile: MachineProfileRead;
  values: Record<string, number>;
  onChange: (values: Record<string, number>) => void;
}) {
  const { t } = useI18n();
  const params = profile.data.parameters;
  const [local, setLocal] = useSyncedValues(values);
  const overridden = params.filter((p) => !p.run_specific && local[p.key] != null);
  const [all, setAll] = useState(overridden.length > 0);
  const shown = all ? params : params.filter((p) => p.run_specific);

  function save(key: string, text: string) {
    const v = text.trim() === '' ? null : Number(text);
    if (v !== null && !Number.isFinite(v)) return;
    const next = { ...local };
    if (v === null) delete next[key];
    else next[key] = v;
    setLocal(next);
    onChange(next);
  }

  return (
    <Panel
      title={t('workspace.machine.runParameters')}
      meta={
        Object.keys(local).length > 0
          ? t('workspace.machine.overridden', { count: Object.keys(local).length })
          : undefined
      }
    >
      <p className="-mt-2 text-[11px] leading-relaxed text-ink-300">
        {t('workspace.machine.runParametersHint')}
      </p>
      <div className="grid grid-cols-2 gap-3">
        {shown.map((p) => (
          <Field
            key={p.key}
            label={p.unit ? `${p.label} (${p.unit})` : p.label}
            htmlFor={`param-${p.key}`}
          >
            <CommitInput
              id={`param-${p.key}`}
              type="number"
              inputMode="decimal"
              step="any"
              className="input font-mono tabular-nums"
              placeholder={String(p.value)}
              value={local[p.key] != null ? String(local[p.key]) : ''}
              onCommit={(text) => save(p.key, text)}
            />
          </Field>
        ))}
      </div>
      {params.some((p) => !p.run_specific) && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          aria-expanded={all}
          className={`rounded-sm text-[11px] text-accent-300 hover:text-accent-200 ${FOCUS_RING}`}
        >
          {all ? t('workspace.machine.fewerParameters') : t('workspace.machine.allParameters')}
        </button>
      )}
    </Panel>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-ink-300">{label}</dt>
      <dd className="min-w-0 truncate text-ink-100 tabular-nums">{children}</dd>
    </>
  );
}
