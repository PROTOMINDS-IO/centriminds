// A button with a small panel of links and buttons under it: the account
// menu, the workspace's exports. A disclosure rather than an ARIA menu, so Tab
// moves through the items. Escape or a click outside closes it (Escape hands
// focus back to the button), and so does tabbing past its last item.
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';

/** A row of a menu, link or button. */
export const MENU_ITEM =
  'flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-ink-200 transition-colors hover:bg-ink-700/60 hover:text-ink-50 focus-visible:bg-ink-700/60 focus-visible:text-ink-50 focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-60 aria-[current=page]:text-accent-200';

export default function Menu({
  label,
  title = label,
  button,
  buttonClassName,
  buttonRef: outerRef,
  className = '',
  panelClassName = '',
  children,
}: {
  /** The button's accessible name, where what it shows does not say it. */
  label?: string;
  title?: string;
  /** What the button shows. */
  button: ReactNode;
  /** `group` in it lets the content follow `group-aria-expanded:`. */
  buttonClassName: string;
  /** For handing focus back to the button after something the menu opened. */
  buttonRef?: RefObject<HTMLButtonElement | null>;
  className?: string;
  panelClassName?: string;
  /** The panel's content; `close` is for the items that are done with it. */
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const ownRef = useRef<HTMLButtonElement | null>(null);
  const buttonRef = outerRef ?? ownRef;
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      // Taken: a card around the menu stays open.
      e.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, buttonRef]);

  return (
    <div
      ref={rootRef}
      className={`relative shrink-0 ${className}`}
      onBlur={(e) => {
        const next = e.relatedTarget;
        if (open && next instanceof Node && !e.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={label}
        title={title}
        onClick={() => setOpen((v) => !v)}
        className={buttonClassName}
      >
        {button}
      </button>
      {open && (
        <div
          id={panelId}
          className={`absolute right-0 z-10 mt-2 origin-top-right animate-pop overflow-hidden rounded-lg border border-edge/10 bg-ink-800 shadow-card-pop ${panelClassName}`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
