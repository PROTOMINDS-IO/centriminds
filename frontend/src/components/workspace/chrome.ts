// Behaviour and geometry shared by the floating cards over the 3D view: their
// expanded widths (the view fits the diagram into the room they leave), and
// Escape to collapse.
import { useEffect, useMemo, type RefObject } from 'react';

import type { Rect } from '../../lib/labelRows';
import { useWide } from '../../lib/viewport';
import { hasWebGL } from '../../lib/webgl';
import { useUIStore } from '../../store/uiStore';
import type { Insets } from '../waterfall/framing';
import type { Cover } from '../waterfall/sceneLabels';

/** Expanded widths (rem): the measurement card (left) and the view card (right). */
export const LEFT_CARD_REM = 24;
export const RIGHT_CARD_REM = 22;
/** Room (rem) the expanded view card leaves free at the bottom for the
 *  colour legend: its offset (bottom-8), its height and a gap. */
export const LEGEND_RESERVE_REM = 12.5;
/** Cards sit this far from the view's edges (top-3, left-3, right-3). */
const MARGIN_PX = 12;

/** Room an expanded card takes from the view: margin, card, gap to the surface. */
export const insetFor = (widthRem: number) => MARGIN_PX + widthRem * 16 + MARGIN_PX;

/** Height of the measurement card with nothing open. */
const CARD_PX = { wide: 104, phone: 84 };
/** Height of the panel with the spectrum at one speed, about. */
const SLICE_PX = { wide: 224, phone: 172 };

/** How much of the view is covered on each side: by the cards that are
 *  expanded (none on phones, where sections open as sheets), and by the
 *  spectrum at one speed, which is there to be read while pointing at the
 *  surface. The measurement card with nothing open covers the top on phones,
 *  and the corner where the names of the lines are in the view from above. */
export function useViewInsets(): Insets {
  const wide = useWide();
  const leftOpen = useUIStore((s) => s.analysisPanel !== null);
  const rightOpen = useUIStore((s) => s.displayOpen);
  const slice = useUIStore((s) => s.showSlice);
  const fromAbove = useUIStore((s) => s.viewMode === 'top') || !hasWebGL();
  return useMemo(() => {
    const size = wide ? 'wide' : 'phone';
    return {
      left: wide && leftOpen ? insetFor(LEFT_CARD_REM) : 0,
      right: wide && rightOpen ? insetFor(RIGHT_CARD_REM) : 0,
      top: !wide || (fromAbove && !leftOpen) ? MARGIN_PX + CARD_PX[size] : 0,
      bottom: slice ? MARGIN_PX + SLICE_PX[size] : 0,
    };
  }, [wide, leftOpen, rightOpen, slice, fromAbove]);
}

/** What lies over the view: the cards (data-chrome) and whatever else carries
 *  data-over-view. */
export function useCover(viewRef: RefObject<HTMLElement | null>): Cover {
  return useMemo(() => {
    const parts = () =>
      Array.from(viewRef.current?.querySelectorAll('[data-chrome], [data-over-view]') ?? []);
    return {
      parts: () => {
        const { left = 0, top = 0 } = viewRef.current?.getBoundingClientRect() ?? {};
        return parts().map((part): Rect => {
          const box = part.getBoundingClientRect();
          return {
            left: box.left - left,
            right: box.right - left,
            top: box.top - top,
            bottom: box.bottom - top,
          };
        });
      },
      // They grow and shrink, come and go, and slide into their place.
      watch: (changed) => {
        const view = viewRef.current;
        if (!view) return () => {};
        const sizes = new ResizeObserver(changed);
        const follow = () => [view, ...parts()].forEach((part) => sizes.observe(part));
        const content = new MutationObserver(follow);
        follow();
        content.observe(view, { childList: true, subtree: true });
        view.addEventListener('animationend', changed);
        return () => {
          sizes.disconnect();
          content.disconnect();
          view.removeEventListener('animationend', changed);
        };
      },
    };
  }, [viewRef]);
}

export type Side = 'left' | 'right';

/**
 * Escape collapses what a card has open, unless it was pressed in a field
 * (there it discards the edit), while working in the other card, or
 * elsewhere on the page (the account menu in the page header closes on its
 * own Escape).
 * Chrome elements carry data-chrome="left|right" to tell the cards apart;
 * the workspace's root carries data-workspace.
 */
export function useCloseOnEscape(open: boolean, close: () => void, side: Side) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const owner = target?.closest('[data-chrome]')?.getAttribute('data-chrome');
      if (owner) {
        if (owner !== side) return;
      } else if (target && target !== document.body && !target.closest('[data-workspace]')) {
        return;
      }
      close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close, side]);
}

/** Whether keyboard focus is inside a card (or its sheet) right now. */
export function focusIsIn(side: Side): boolean {
  return document.activeElement?.closest(`[data-chrome="${side}"]`) != null;
}
