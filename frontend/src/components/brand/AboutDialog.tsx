import { useAppConfig } from '../../hooks/queries';
import { useI18n } from '../../i18n';
import Dialog from '../ui/Dialog';
import { LINKS } from './links';

const ENTRIES = ['source', 'releases', 'problem', 'licences'] as const;

/** What this is, which version runs, and where to find its source, its
 *  releases and help. Opened from the account menu and the vendor line. */
export default function AboutDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const version = useAppConfig().data?.version ?? '';
  return (
    <Dialog title={`CentriMinds ${version}`.trim()} onClose={onClose}>
      <div className="space-y-4">
        <p>{t('app.about.body')}</p>
        <p className="text-xs text-ink-300">{t('app.about.notice')}</p>
        <ul className="space-y-1.5">
          {ENTRIES.map((entry) => (
            <li key={entry}>
              <a href={LINKS[entry]} target="_blank" rel="noopener noreferrer" className="link">
                {t(`app.about.${entry}`)}
                <span className="sr-only"> {t('app.brand.newTab')}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}
