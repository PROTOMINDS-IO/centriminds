import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { useI18n } from '../../i18n';
import { CloseIcon } from './icons';

/**
 * A modal dialog, a bottom sheet on phones. Escape, the close button or a
 * click outside closes it. Focus moves in (to the element marked
 * `data-autofocus`, else the first control), stays in, and returns to
 * whatever opened the dialog.
 */
export default function Dialog({
  title,
  role = 'dialog',
  actions,
  onClose,
  children,
}: {
  title: string;
  /** `alertdialog` for a question that has to be answered. */
  role?: 'dialog' | 'alertdialog';
  /** The buttons that end it. */
  actions?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const id = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement;
    const dialog = dialogRef.current;
    (dialog?.querySelector<HTMLElement>('[data-autofocus]') ?? controlsIn(dialog)[0])?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) {
        opener.focus();
      }
    };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'Tab') keepFocusIn(dialogRef.current, e);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // In the body: `fixed` counts from the nearest ancestor with a backdrop
  // filter, such as the top bar, and not from the window.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/70 backdrop-blur-xs sm:items-center sm:p-6 light:bg-edge/40"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role={role}
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={role === 'alertdialog' ? `${id}-body` : undefined}
        className="max-h-[85dvh] w-full overflow-y-auto rounded-t-2xl border border-edge/10 bg-ink-900 p-6 shadow-card-pop sm:max-w-md sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={`${id}-title`} className="min-w-0 text-lg font-semibold break-words text-ink-50">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            title={t('common.close')}
            className="-mt-1 -mr-2 rounded-md p-2 text-ink-300 transition-colors hover:bg-ink-700/60 hover:text-ink-50"
          >
            <CloseIcon size={16} />
          </button>
        </div>
        <div id={`${id}-body`} className="mt-3 text-sm leading-relaxed text-ink-200">
          {children}
        </div>
        {actions && <div className="mt-6 flex flex-wrap justify-end gap-2">{actions}</div>}
      </div>
    </div>,
    document.body,
  );
}

function controlsIn(dialog: HTMLElement | null): HTMLElement[] {
  return [
    ...(dialog?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled])',
    ) ?? []),
  ];
}

/** Tab past the last control goes to the first, Shift+Tab before the first
 *  to the last. */
function keepFocusIn(dialog: HTMLElement | null, e: KeyboardEvent) {
  const controls = controlsIn(dialog);
  if (!dialog || controls.length === 0) return;
  const first = controls[0];
  const last = controls[controls.length - 1];
  const inside = dialog.contains(document.activeElement);
  if (e.shiftKey && (!inside || document.activeElement === first)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
    e.preventDefault();
    first.focus();
  }
}
