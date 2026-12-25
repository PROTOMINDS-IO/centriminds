import { Link } from 'react-router';

import { useI18n } from '../../i18n';

/** In place of a profile that does not exist: deleted, or another account's. */
export default function ProfileNotFound() {
  const { t } = useI18n();
  return (
    <div className="card-glass mx-auto mt-8 max-w-sm space-y-3 text-center">
      <h1 className="text-lg font-semibold text-ink-50">{t('app.profile.notFoundTitle')}</h1>
      <p className="text-sm text-ink-300">{t('app.profile.notFoundText')}</p>
      <Link to="/machines" className="btn btn-primary inline-flex">
        {t('app.machines.title')}
      </Link>
    </div>
  );
}
