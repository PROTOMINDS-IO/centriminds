import type { ReactNode } from 'react';

/** What a chart reads where the pointer is: a small box beside the crosshair,
 *  right of it, or left of it past 60 % of the chart's width. */
export default function Readout({ at, children }: { at: number; children: ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute top-1 rounded-md border border-edge/10 bg-ink-900/95 px-2 py-1 text-[11px] shadow-card"
      style={{
        left: `${at * 100}%`,
        transform: at > 0.6 ? 'translateX(calc(-100% - 8px))' : 'translateX(8px)',
      }}
    >
      {children}
    </div>
  );
}
