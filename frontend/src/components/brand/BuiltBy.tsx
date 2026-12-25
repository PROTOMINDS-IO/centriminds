import { useState } from 'react';

import { useI18n } from '../../i18n';
import AboutDialog from './AboutDialog';
import { LINKS } from './links';
import ProtomindsLogo from './ProtomindsLogo';

/**
 * Vendor attribution and the way to the About dialog, in a quiet proportion:
 * 11px, muted, out of the way of the work.
 */
export default function BuiltBy({ className = '' }: { className?: string }) {
  const { t } = useI18n();
  const [aboutOpen, setAboutOpen] = useState(false);

  return (
    <>
      <p
        className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-300 ${className}`}
      >
        <a
          href={LINKS.vendor}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 transition-colors hover:text-ink-50"
        >
          <span>{t('common.productBy')}</span>
          <ProtomindsLogo withWordmark className="text-ink-100" />
          <span className="sr-only">{t('app.brand.newTab')}</span>
        </a>
        <span aria-hidden className="text-ink-500">
          ·
        </span>
        <button
          type="button"
          onClick={() => setAboutOpen(true)}
          className="underline underline-offset-2 transition-colors hover:text-ink-50"
        >
          {t('app.about.open')}
        </button>
      </p>
      {aboutOpen && <AboutDialog onClose={() => setAboutOpen(false)} />}
    </>
  );
}
