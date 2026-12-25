// The files on the upload page: what is waiting, what is on its way, what
// has arrived, and why one could not be read.
import { Link } from 'react-router';

import type { Project } from '../../api/types';
import { useI18n } from '../../i18n';
import FormError from '../FormError';
import { CheckIcon, CloseIcon } from '../ui/icons';

export interface UploadItem {
  key: string;
  file: File;
  /** While it is being sent: the fraction that has left. */
  progress?: number;
  /** Once the server has it. */
  project?: Project;
  /** Why the last attempt failed. */
  error?: unknown;
}

interface Props {
  items: UploadItem[];
  sending: boolean;
  onRemove: (key: string) => void;
}

export default function FileList({ items, sending, onRemove }: Props) {
  const { t, fmt } = useI18n();
  return (
    <ul
      aria-label={t('app.upload.files')}
      className="divide-y divide-edge/[0.08] rounded-xl border border-edge/10 bg-ink-800"
    >
      {items.map(({ key, file, progress, project, error }) => (
        <li key={key} className="space-y-2 px-4 py-2.5">
          <div className="flex min-h-8 items-center gap-3 text-sm">
            <span className="min-w-0 flex-1 truncate text-ink-50" title={file.name}>
              {file.name}
            </span>
            {progress === undefined && !project && (
              <span className="shrink-0 text-xs text-ink-300 tabular-nums">
                {file.size < 1024 * 1024
                  ? `${fmt.number(Math.ceil(file.size / 1024), 0)} kB`
                  : `${fmt.number(file.size / 1024 / 1024, 1)} MB`}
              </span>
            )}
            {progress !== undefined && (
              // Once every byte is sent, the server still reads and analyses it.
              <span className="shrink-0 text-xs text-ink-300 tabular-nums" aria-live="polite">
                {progress < 1
                  ? t('app.upload.progress', { percent: Math.round(progress * 100) })
                  : t('app.upload.reading')}
              </span>
            )}
            {project && (
              <Link
                to={`/projects/${project.id}`}
                className="link flex shrink-0 items-center gap-1.5 text-xs"
              >
                <CheckIcon />
                {t('app.upload.open')}
              </Link>
            )}
            {!sending && !project && (
              <button
                type="button"
                className="-mr-2 shrink-0 rounded-md p-2 text-ink-300 hover:bg-edge/[0.07] hover:text-ink-50"
                aria-label={t('app.upload.remove', { name: file.name })}
                onClick={() => onRemove(key)}
              >
                <CloseIcon />
              </button>
            )}
          </div>
          {progress !== undefined && (
            <div className="h-1.5 overflow-hidden rounded-full bg-ink-700">
              <div
                className={`h-full rounded-full bg-accent-400 transition-[width] duration-200 ${progress >= 1 ? 'animate-pulse' : ''}`}
                style={{ width: `${Math.max(4, Math.round(progress * 100))}%` }}
              />
            </div>
          )}
          <FormError error={error} />
        </li>
      ))}
    </ul>
  );
}
