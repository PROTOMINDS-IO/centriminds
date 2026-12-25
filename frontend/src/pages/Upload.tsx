// Upload page (/upload): choose or drop measurements (.odx exports or CSV
// tables), pick their machine profile (by default each gets the one whose
// match patterns its file carries) and where on it they were taken, if that is
// known from earlier ones, and send them, one after the other. The address can
// choose both: ?machine= a profile, ?point= a measurement taken at the same
// place. Type and size are checked before sending. The server rates each one as it comes
// in; a single one opens afterwards, several are there to see in the list.
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import BackLink from '../components/BackLink';
import BuiltBy from '../components/brand/BuiltBy';
import FormError from '../components/FormError';
import PageScroll from '../components/PageScroll';
import { UploadIcon } from '../components/ui/icons';
import { FileChip, RichText } from '../components/ui/RichText';
import FileList, { type UploadItem } from '../components/upload/FileList';
import TableFormat from '../components/upload/TableFormat';
import { useAppConfig, useCreateProject, useProfiles, useProjects } from '../hooks/queries';
import { usePageTitle } from '../hooks/usePageTitle';
import { useI18n } from '../i18n';
import { profileName } from '../lib/machineName';
import { measuringPoints, pointName, samePoint } from '../lib/measurement';

const FILE_TYPES = ['.odx', '.csv', '.txt'];
const hasKnownType = (f: File) => FILE_TYPES.some((type) => f.name.toLowerCase().endsWith(type));
const nameOf = (f: File) => f.name.replace(/\.\w+$/, '');
/** Tells files apart: the same for one that is chosen again. */
const keyOf = (f: File) => [f.name, f.size, f.lastModified].join('/');

export default function Upload() {
  const i18n = useI18n();
  const { t } = i18n;
  usePageTitle(t('app.upload.title'));
  const navigate = useNavigate();
  const create = useCreateProject();
  const profiles = useProfiles();
  const projects = useProjects();
  // The server's cap, checked here so users hear about it before uploading.
  const maxMb = useAppConfig().data?.max_upload_mb;

  const [items, setItems] = useState<UploadItem[]>([]);
  /** Asked for when there is one file; several are named after theirs. */
  const [name, setName] = useState('');
  const [params] = useSearchParams();
  /** '' = recognise from the file. */
  const [machine, setMachine] = useState(params.get('machine') ?? '');
  const profile = profiles.data?.find((p) => String(p.id) === machine);
  /** A measurement at the same place; '' = not given. */
  const [point, setPoint] = useState(params.get('point') ?? '');
  const ofThisMachine = projects.data?.filter((p) => p.machine_profile_id === profile?.id) ?? [];
  const points = measuringPoints(ofThisMachine).filter((p) => pointName(p, i18n));
  const like = ofThisMachine.find((p) => String(p.id) === point);
  const place = like && points.find((p) => samePoint(p, like));
  const [refused, setRefused] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [sending, setSending] = useState(false);

  // Uploads go on when the user leaves the page, but must not take them back.
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const waiting = items.filter((item) => !item.project);
  const single = items.length === 1 ? items[0] : undefined;

  function add(files: File[]) {
    const wrongType = files.filter((f) => !hasKnownType(f));
    const tooLarge = files.filter((f) => maxMb && f.size > maxMb * 1024 * 1024);
    const list = (some: File[]) => some.map((f) => f.name).join(', ');
    setRefused(
      wrongType.length > 0
        ? t('app.upload.wrongType', { files: list(wrongType) })
        : tooLarge.length > 0
          ? t('app.upload.tooLarge', { files: list(tooLarge), max_mb: maxMb })
          : null,
    );
    const byKey = new Map(items.map((item) => [item.key, item]));
    for (const file of files) {
      const key = keyOf(file);
      if (!wrongType.includes(file) && !tooLarge.includes(file) && !byKey.has(key)) {
        byKey.set(key, { key, file });
      }
    }
    const all = [...byKey.values()];
    if (items.length === 0 && all[0]) setName(nameOf(all[0].file));
    setItems(all);
  }

  const change = (key: string, patch: Partial<UploadItem>) =>
    setItems((now) => now.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  async function send(e: FormEvent) {
    e.preventDefault();
    setSending(true);
    let failed = false;
    let opened = 0;
    for (const { key, file } of waiting) {
      const form = new FormData();
      form.set('file', file);
      form.set('name', (single && name.trim()) || nameOf(file));
      if (profile) form.set('machine_profile_id', String(profile.id));
      const at = place?.measurement_metadata;
      if (at?.sensor_location) form.set('sensor_location', at.sensor_location);
      if (at?.sensor_direction) form.set('sensor_direction', at.sensor_direction);
      change(key, { progress: 0, error: undefined });
      try {
        const project = await create.mutateAsync({
          form,
          onProgress: (progress) => change(key, { progress }),
        });
        change(key, { project, progress: undefined });
        opened = project.id;
      } catch (error) {
        change(key, { error, progress: undefined });
        failed = true;
      }
    }
    setSending(false);
    if (here.current && !failed) navigate(single ? `/projects/${opened}` : '/');
  }

  return (
    <PageScroll>
      <div className="mx-auto flex min-h-full max-w-2xl flex-col px-4 py-6 sm:px-6 sm:py-10">
        <div className="mb-8">
          <BackLink className="mb-3" />
          <h1 className="text-2xl font-semibold text-ink-50">{t('app.upload.title')}</h1>
          <p className="mt-1 text-sm text-ink-300">
            <RichText
              text={t('app.upload.intro')}
              parts={{ odx: <FileChip type=".odx" />, csv: <FileChip type=".csv" /> }}
            />
          </p>
        </div>

        <form onSubmit={(e) => void send(e)} className="space-y-6">
          <div className="space-y-3">
            <label
              className={`block cursor-pointer rounded-2xl border-2 border-dashed transition-colors has-focus-visible:ring-2 has-focus-visible:ring-accent-400/50 ${
                dragOver
                  ? 'border-accent-400 bg-accent-500/10'
                  : 'border-ink-700 bg-ink-900/40 hover:border-ink-600'
              } ${sending ? 'pointer-events-none opacity-60' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                add([...e.dataTransfer.files]);
              }}
            >
              <input
                type="file"
                multiple
                accept={FILE_TYPES.join(',')}
                disabled={sending}
                className="sr-only"
                onChange={(e) => {
                  add([...(e.target.files ?? [])]);
                  e.target.value = ''; // so that a removed file can be chosen again
                }}
              />
              <div
                className={`flex flex-col items-center gap-3 px-6 text-center ${items.length > 0 ? 'py-6' : 'py-12'}`}
              >
                <div className="grid h-12 w-12 place-items-center rounded-xl bg-accent-500/15 text-accent-300 ring-1 ring-accent-400/30">
                  <UploadIcon size={22} />
                </div>
                <div>
                  <div className="text-sm font-medium text-ink-100">
                    {items.length > 0 ? t('app.upload.more') : t('app.upload.drop')}
                  </div>
                  <div className="mt-1 min-h-4 text-xs text-ink-300">
                    {maxMb && t('app.upload.limit', { max_mb: maxMb })}
                  </div>
                </div>
              </div>
            </label>
            <FormError error={refused} />
            {items.length > 0 && (
              <FileList
                items={items}
                sending={sending}
                onRemove={(key) => setItems(items.filter((item) => item.key !== key))}
              />
            )}
            <TableFormat />
          </div>

          {single && (
            <div>
              <label className="label" htmlFor="project-name">
                {t('app.upload.name')}
              </label>
              <input
                id="project-name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('app.upload.namePlaceholder')}
                disabled={sending}
              />
            </div>
          )}

          <div>
            <label className="label" htmlFor="project-machine">
              {t('app.upload.machine')}
            </label>
            <select
              id="project-machine"
              className="select"
              value={profile?.id ?? ''}
              onChange={(e) => setMachine(e.target.value)}
              disabled={sending}
            >
              <option value="">{t('app.upload.machineAuto')}</option>
              {profiles.data?.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {profileName(p, { t })}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-ink-300">
              {t('app.upload.machineHint')}{' '}
              <Link to="/machines" className="link">
                {t('app.upload.manageMachines')}
              </Link>
            </p>
          </div>

          {points.length > 0 && (
            <div>
              <label className="label" htmlFor="project-point">
                {t('history.point')}
              </label>
              <select
                id="project-point"
                className="select"
                value={place?.id ?? ''}
                onChange={(e) => setPoint(e.target.value)}
                disabled={sending}
              >
                <option value="">{t('history.noPoint')}</option>
                {points.map((p) => (
                  <option key={p.id} value={p.id}>
                    {pointName(p, i18n)}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-ink-300">{t('app.upload.pointHint')}</p>
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => navigate('/')}
              disabled={sending}
            >
              {t(waiting.length < items.length ? 'common.backToMeasurements' : 'common.cancel')}
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={waiting.length === 0 || sending}
            >
              {sending
                ? t('app.upload.submitting')
                : waiting.length > 1
                  ? t('app.upload.submitMany', { count: waiting.length })
                  : t('app.upload.submit')}
            </button>
          </div>
        </form>
        <BuiltBy className="mt-auto justify-center pt-10" />
      </div>
    </PageScroll>
  );
}
