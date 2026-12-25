import { Link } from 'react-router';

import { useI18n } from '../i18n';

/** A project's page when there is no such project for this account. */
export default function ProjectNotFound() {
  const { t } = useI18n();
  return (
    <div className="grid h-full place-items-center p-6">
      <div className="card-glass max-w-sm space-y-3 text-center">
        <h1 className="text-lg font-semibold text-ink-50">{t('workspace.chrome.notFoundTitle')}</h1>
        <p className="text-sm text-ink-300">{t('workspace.chrome.notFoundText')}</p>
        <Link to="/" className="btn btn-primary inline-flex">
          {t('common.backToMeasurements')}
        </Link>
      </div>
    </div>
  );
}
