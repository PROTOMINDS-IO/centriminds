// The project list (/): each measurement with its spectrum thumbnail,
// machine, rating and date. Search, the condition filter and the sort work in
// the browser on the one list the server sends.
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import type { Project } from '../api/types';
import BuiltBy from '../components/brand/BuiltBy';
import FormError from '../components/FormError';
import PageScroll from '../components/PageScroll';
import RatingCell from '../components/RatingCell';
import SpectrogramThumbnail from '../components/SpectrogramThumbnail';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { MachineIcon, SearchIcon, TrashIcon, UploadIcon } from '../components/ui/icons';
import { FileChip, RichText } from '../components/ui/RichText';
import { useAddSamples, useDeleteProject } from '../hooks/queries';
import { usePageTitle } from '../hooks/usePageTitle';
import { useRatedProjects } from '../hooks/useRatedProjects';
import { useI18n } from '../i18n';
import { projectMachine } from '../lib/machineName';
import { byDate, sourceFile } from '../lib/measurement';
import { ZONE_ORDER } from '../lib/severity';

type SortKey = 'recent' | 'measured' | 'severity' | 'name';
type ConditionFilter = 'all' | 'attention' | 'unrated';

const SORT_KEYS: SortKey[] = ['recent', 'measured', 'severity', 'name'];
const CONDITION_FILTERS: ConditionFilter[] = ['all', 'attention', 'unrated'];

/** Index in ZONE_ORDER (2 = alarm); -1 when not rated. */
function zoneRank(p: Project) {
  return p.severity ? ZONE_ORDER.indexOf(p.severity.zone) : -1;
}

/** Columns from sm up, shared by the header row and the rows. */
const GRID = 'sm:grid-cols-[168px_minmax(0,1fr)_150px_190px_130px_40px]';

export default function Dashboard() {
  const { t, fmt, locale } = useI18n();
  usePageTitle(t('common.measurements'));
  const navigate = useNavigate();
  const { data, isLoading, error, isPending } = useRatedProjects();
  const del = useDeleteProject();
  const samples = useAddSamples();
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [condition, setCondition] = useState<ConditionFilter>('all');

  const projects = useMemo(() => {
    if (!data) return [] as Project[];
    const q = search.trim().toLowerCase();
    const out = data.filter((p) => {
      if (condition === 'attention' && zoneRank(p) < 2) return false;
      if (condition === 'unrated' && p.severity) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.odx_filename.toLowerCase().includes(q) ||
        (p.odx_header_path?.toLowerCase().includes(q) ?? false) ||
        projectMachine(p, { t }).toLowerCase().includes(q)
      );
    });
    return [...out].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name, locale);
      if (sortBy === 'measured') return byDate(b, a);
      if (sortBy === 'severity') {
        return (b.severity?.velocity_mm_s ?? -1) - (a.severity?.velocity_mm_s ?? -1);
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [data, search, sortBy, condition, locale, t]);

  const attentionCount = data?.filter((p) => zoneRank(p) >= 2).length ?? 0;

  return (
    <PageScroll>
      <div className="mx-auto flex min-h-full max-w-(--breakpoint-2xl) flex-col px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-ink-50">{t('common.measurements')}</h1>
            <p className="text-sm text-ink-300">
              {data ? (
                <>
                  {t('app.dashboard.count', { count: data.length })}
                  {attentionCount > 0 &&
                    ` · ${t('app.dashboard.attention', { count: attentionCount })}`}
                </>
              ) : (
                t('common.loading')
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/machines" className="btn btn-outline">
              <MachineIcon />
              {t('app.machines.title')}
            </Link>
            <Link to="/upload" className="btn btn-primary">
              <UploadIcon />
              {t('app.upload.title')}
            </Link>
          </div>
        </div>

        {data && data.length > 0 && (
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-400" />
              <input
                className="input pl-9"
                placeholder={t('app.dashboard.searchPlaceholder')}
                aria-label={t('app.dashboard.searchLabel')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:flex">
              <select
                className="select sm:w-auto"
                aria-label={t('app.dashboard.conditionLabel')}
                value={condition}
                onChange={(e) => setCondition(e.target.value as ConditionFilter)}
              >
                {CONDITION_FILTERS.map((c) => (
                  <option key={c} value={c}>
                    {t(`app.dashboard.condition.${c}`)}
                  </option>
                ))}
              </select>
              <select
                className="select sm:w-auto"
                aria-label={t('app.dashboard.sortLabel')}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
              >
                {SORT_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {t(`app.dashboard.sort.${k}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {isLoading && <p className="text-ink-300">{t('common.loading')}</p>}
        {(error ?? del.error) && (
          <div className="mb-5 text-sm">
            <FormError error={error ?? del.error} />
          </div>
        )}

        {!isLoading && data && data.length === 0 && (
          <div className="card-glass mx-auto mt-8 max-w-lg space-y-4 text-center">
            <h2 className="text-lg font-semibold text-ink-50">{t('app.dashboard.empty.title')}</h2>
            <p className="text-sm text-ink-300">
              <RichText
                text={t('app.dashboard.empty.body')}
                parts={{ odx: <FileChip type=".odx" />, csv: <FileChip type=".csv" /> }}
              />
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/upload" className="btn btn-primary">
                {t('app.dashboard.empty.action')}
              </Link>
              <button
                type="button"
                className="btn btn-outline"
                disabled={samples.isPending}
                onClick={() => samples.mutate(locale)}
              >
                {samples.isPending ? t('common.loading') : t('app.dashboard.empty.samples')}
              </button>
            </div>
            <p className="text-xs text-ink-300">{t('app.dashboard.empty.samplesHint')}</p>
            <FormError error={samples.error} />
          </div>
        )}

        {projects.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-edge/10 bg-ink-800 shadow-card">
            <div
              className={`hidden items-center gap-4 border-b border-edge/10 bg-ink-900/70 px-4 py-2 text-[11px] tracking-wider text-ink-300 uppercase sm:grid ${GRID}`}
            >
              <span>{t('app.dashboard.columns.spectrum')}</span>
              <span>{t('app.dashboard.columns.measurement')}</span>
              <span>{t('app.dashboard.columns.machine')}</span>
              <span>{t('app.dashboard.columns.condition')}</span>
              <span>{t('app.dashboard.columns.measured')}</span>
              <span />
            </div>

            <ul className="divide-y divide-edge/[0.08]">
              {projects.map((p) => (
                <li
                  key={p.id}
                  className={`group grid cursor-pointer grid-cols-[88px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-3 transition-colors hover:bg-ink-700/40 sm:gap-4 sm:px-4 ${GRID}`}
                  onClick={() => navigate(`/projects/${p.id}`)}
                >
                  <SpectrogramThumbnail
                    projectId={p.id}
                    width={168}
                    height={48}
                    fluid
                    className="row-span-2 transition-shadow group-hover:shadow-glow-sm group-hover:ring-accent-400/40 sm:row-span-1"
                  />

                  <div className="min-w-0">
                    <Link
                      to={`/projects/${p.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="line-clamp-2 font-medium text-ink-50 group-hover:text-accent-200 sm:line-clamp-1"
                    >
                      {p.name}
                    </Link>
                    <div className="truncate text-xs text-ink-300">
                      {/* A phone has no column for the date. */}
                      {p.measured_at && (
                        <span className="sm:hidden">{fmt.date(p.measured_at)} · </span>
                      )}
                      {sourceFile(p)}
                    </div>
                  </div>

                  <div className="hidden text-xs sm:block">
                    {p.machine_profile_id === null ? (
                      <div className="truncate text-ink-100">{projectMachine(p, { t })}</div>
                    ) : (
                      <Link
                        to={`/machines/${p.machine_profile_id}/history`}
                        onClick={(e) => e.stopPropagation()}
                        title={t('history.of', { name: p.machine_name })}
                        className="block truncate text-ink-100 hover:text-accent-200 hover:underline"
                      >
                        {p.machine_name}
                      </Link>
                    )}
                    <div className="text-ink-300 tabular-nums">
                      {fmt.rpmRange(p.rpm_min, p.rpm_max)}
                    </div>
                  </div>

                  <div className="col-start-2 row-start-2 flex items-center gap-2 text-xs sm:col-start-auto sm:row-start-auto">
                    <RatingCell project={p} pending={isPending(p)} />
                  </div>

                  <div className="hidden text-xs text-ink-300 sm:block">
                    {p.measured_at && (
                      <time dateTime={p.measured_at} className="block text-ink-100">
                        {fmt.date(p.measured_at)}
                      </time>
                    )}
                    <time dateTime={p.created_at} title={fmt.dateTime(p.created_at)}>
                      {t('app.dashboard.added', { when: fmt.relative(p.created_at) })}
                    </time>
                  </div>

                  <div className="row-span-2 flex justify-end sm:row-span-1">
                    <button
                      type="button"
                      className="rounded-md p-2 text-ink-400 opacity-70 transition group-hover:opacity-100 hover:bg-danger/10 hover:text-danger-text focus-visible:opacity-100"
                      aria-label={t('app.dashboard.deleteLabel', { name: p.name })}
                      title={t('app.dashboard.deleteTitle')}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleting(p);
                      }}
                      disabled={del.isPending}
                    >
                      <TrashIcon size={16} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {data && data.length > 0 && projects.length === 0 && (
          <p className="mt-6 text-center text-sm text-ink-300">{t('app.dashboard.noMatch')}</p>
        )}

        {deleting && (
          <ConfirmDialog
            title={t('app.dashboard.deleteQuestion', { name: deleting.name })}
            action={t('common.delete')}
            onConfirm={() => del.mutate(deleting.id)}
            onClose={() => setDeleting(null)}
          >
            {t('app.dashboard.deleteBody')}
          </ConfirmDialog>
        )}

        <BuiltBy className="mt-auto justify-center pt-10" />
      </div>
    </PageScroll>
  );
}
