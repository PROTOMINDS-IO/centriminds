import type { ReactNode } from 'react';

/** A titled part of the history page. */
export default function Card({
  title,
  meta,
  className = '',
  children,
}: {
  title: string;
  /** Short secondary text on the right of the title, such as the unit. */
  meta?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`min-w-0 space-y-3 rounded-xl border border-edge/10 bg-ink-800 p-4 shadow-card ${className}`}
    >
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink-100">{title}</h2>
        {meta && <span className="text-[11px] text-ink-300">{meta}</span>}
      </header>
      {children}
    </section>
  );
}
