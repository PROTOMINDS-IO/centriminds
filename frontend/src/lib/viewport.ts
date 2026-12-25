// The breakpoint (md) of the workspace: from it up, the floating cards expand
// in place; below it, what they hold opens as a bottom sheet over the view.
import { useSyncExternalStore } from 'react';

const WIDE_QUERY = '(min-width: 768px)';

/** Whether the window is at least that wide now (also where media queries
 *  are unavailable). */
export function isWide(): boolean {
  return window.matchMedia?.(WIDE_QUERY).matches ?? true;
}

function subscribe(onChange: () => void) {
  const mq = window.matchMedia?.(WIDE_QUERY);
  mq?.addEventListener('change', onChange);
  return () => mq?.removeEventListener('change', onChange);
}

/** The same, re-rendering when it changes. */
export function useWide(): boolean {
  return useSyncExternalStore(subscribe, isWide, () => true);
}
