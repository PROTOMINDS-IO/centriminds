import type { ReactNode } from 'react';

import { useI18n } from '../../i18n';
import Dialog from './Dialog';

/** Asks before something that cannot be undone. Focus starts on Cancel, so a
 *  stray Enter changes nothing. */
export default function ConfirmDialog({
  title,
  action,
  onConfirm,
  onClose,
  children,
}: {
  /** The question. */
  title: string;
  /** What the button that goes ahead says: the verb, not "OK". */
  action: string;
  onConfirm: () => void;
  onClose: () => void;
  /** What will be lost. */
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Dialog
      role="alertdialog"
      title={title}
      onClose={onClose}
      actions={
        <>
          <button type="button" data-autofocus className="btn btn-outline" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              onClose();
              onConfirm();
            }}
          >
            {action}
          </button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}
