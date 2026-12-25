// What to take away from a measurement: the report, to print or save as PDF,
// every spectrum as a CSV table, and the view as an image.
import { Link } from 'react-router';

import type { Project } from '../../api/types';
import { useDownloadSpectra } from '../../hooks/queries';
import { useI18n } from '../../i18n';
import { hasWebGL } from '../../lib/webgl';
import { useUIStore } from '../../store/uiStore';
import FormError from '../FormError';
import { CHROME_BUTTON, CHROME_OFF, Spinner } from '../ui/controls';
import { DocumentIcon, DownloadIcon, ImageIcon, TableIcon } from '../ui/icons';
import Menu, { MENU_ITEM } from '../ui/Menu';

export default function ExportMenu({ project }: { project: Project }) {
  const { t } = useI18n();
  const saveImage = useUIStore((s) => s.requestExport);
  const spectra = useDownloadSpectra(project);
  return (
    <Menu
      label={t('workspace.export.title')}
      buttonClassName={`${CHROME_BUTTON} ${CHROME_OFF} w-8 md:w-auto md:px-2.5`}
      button={
        <>
          <DownloadIcon />
          <span className="hidden md:inline">{t('workspace.export.title')}</span>
        </>
      }
      panelClassName="w-64"
    >
      {(close) => (
        <>
          <ul className="py-1">
            <li>
              <Link to={`/projects/${project.id}/report`} className={MENU_ITEM}>
                <DocumentIcon className="shrink-0" />
                <Item name={t('workspace.export.report')} hint={t('workspace.export.reportHint')} />
              </Link>
            </li>
            <li>
              <button
                type="button"
                disabled={spectra.isPending}
                onClick={() => spectra.mutate(undefined, { onSuccess: close })}
                className={MENU_ITEM}
              >
                <TableIcon className="shrink-0" />
                <Item name={t('workspace.export.csv')} hint={t('workspace.export.csvHint')} />
                {spectra.isPending && <Spinner />}
              </button>
            </li>
            {hasWebGL() && (
              <li>
                <button
                  type="button"
                  onClick={() => {
                    saveImage();
                    close();
                  }}
                  className={MENU_ITEM}
                >
                  <ImageIcon className="shrink-0" />
                  <Item name={t('workspace.export.image')} hint={t('workspace.export.imageHint')} />
                </button>
              </li>
            )}
          </ul>
          {spectra.error && (
            <div className="px-3 pb-3">
              <FormError error={spectra.error} />
            </div>
          )}
        </>
      )}
    </Menu>
  );
}

function Item({ name, hint }: { name: string; hint: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block">{name}</span>
      <span className="block text-[11px] text-ink-300">{hint}</span>
    </span>
  );
}
