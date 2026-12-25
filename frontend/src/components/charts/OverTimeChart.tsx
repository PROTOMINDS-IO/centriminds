// A machine's measurements over time, on the zones of the rating: the
// velocity at operating speed, which is what is rated, and the highest over all
// speeds. The two measurements that are compared carry the colours they have
// in the chart over speed. Hover reads the measurement nearest the cursor.
import { useState, type PointerEvent } from 'react';

import type { Project, ProjectSeverity } from '../../api/types';
import { useI18n } from '../../i18n';
import { measuredAt } from '../../lib/measurement';
import Readout from './Readout';
import ZoneFrame, { FONT_SIZE } from './ZoneFrame';
import { zonePlot } from './zonePlot';

export type RatedProject = Project & { severity: ProjectSeverity };

/** Free on either side of the first and the last measurement (share of the
 *  plot's width). */
const MARGIN = 0.06;

export default function OverTimeChart({
  measurements,
  after,
  before,
  width: W,
  height: H = 230,
}: {
  /** At least one, oldest first. */
  measurements: RatedProject[];
  /** The two that are compared; the zones are the later one's. */
  after: RatedProject;
  before: Project | undefined;
  /** The size it is drawn for. */
  width: number;
  height?: number;
}) {
  const { t, fmt } = useI18n();
  const [hovered, setHovered] = useState<number | null>(null);

  const highest = Math.max(...measurements.map((p) => p.severity.sweep_max_mm_s));
  const plot = zonePlot(after.severity, highest, { width: W, height: H });
  const times = measurements.map((p) => Date.parse(measuredAt(p)));
  const [start, end] = [times[0], times[times.length - 1]];
  const points = measurements.map((project, i) => {
    const share = end > start ? (times[i] - start) / (end - start) : 0.5;
    return {
      project,
      x: plot.left + plot.width * (MARGIN + (1 - 2 * MARGIN) * share),
      rated: plot.y(project.severity.velocity_mm_s),
      highest: plot.y(project.severity.sweep_max_mm_s),
    };
  });
  const line = (y: 'rated' | 'highest') =>
    points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p[y].toFixed(1)}`).join('');

  // As many dates as fit, the latest first.
  const dates: { x: number; text: string }[] = [];
  for (const { x, project } of [...points].reverse()) {
    const text = fmt.date(measuredAt(project));
    if (dates.every((d) => d.x - x > (text.length + 1) * 0.55 * FONT_SIZE)) dates.push({ x, text });
  }

  function onMove(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * W;
    setHovered(
      points.reduce(
        (best, p, i) => (Math.abs(p.x - at) < Math.abs(points[best].x - at) ? i : best),
        0,
      ),
    );
  }

  const read = hovered === null ? undefined : points[hovered];
  const first = measurements[0];
  const last = measurements[measurements.length - 1];
  return (
    <figure className="space-y-2">
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full touch-none select-none"
          role="img"
          aria-label={t('history.overTime.summary', {
            from: fmt.mmS(first.severity.velocity_mm_s),
            start: fmt.date(measuredAt(first)),
            to: fmt.mmS(last.severity.velocity_mm_s),
            end: fmt.date(measuredAt(last)),
          })}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHovered(null)}
        >
          <ZoneFrame severity={after.severity} plot={plot}>
            {dates.map(({ x, text }) => (
              <text
                key={x}
                x={x}
                y={plot.top + plot.height + 14}
                textAnchor="middle"
                fontSize={FONT_SIZE}
                className="fill-ink-300"
              >
                {text}
              </text>
            ))}
            {read && (
              <line
                x1={read.x}
                x2={read.x}
                y1={plot.top}
                y2={plot.top + plot.height}
                className="stroke-ink-100"
                strokeOpacity={0.4}
              />
            )}
            <path d={line('highest')} fill="none" className="stroke-ink-400" strokeWidth={1} />
            <path d={line('rated')} fill="none" className="stroke-ink-200" strokeWidth={2} />
            {points.map(({ project, x, highest }) => (
              <circle
                key={project.id}
                cx={x}
                cy={highest}
                r={3}
                className="fill-ink-800 stroke-ink-300"
                strokeWidth={1.5}
              />
            ))}
            {points.map(({ project, x, rated }) => {
              const colour =
                project.id === after.id
                  ? 'fill-accent-400'
                  : project.id === before?.id
                    ? 'fill-earlier'
                    : null;
              return (
                <circle
                  key={project.id}
                  cx={x}
                  cy={rated}
                  r={colour ? 5.5 : 4}
                  className={`${colour ?? 'fill-ink-200'} stroke-ink-800`}
                  strokeWidth={2}
                />
              );
            })}
          </ZoneFrame>
        </svg>

        {read && (
          <Readout at={read.x / W}>
            <div className="max-w-48 truncate text-ink-100">{read.project.name}</div>
            <div className="text-ink-300">{fmt.date(measuredAt(read.project))}</div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <Dot />
              <span className="font-mono text-ink-50 tabular-nums">
                {fmt.mmS(read.project.severity.velocity_mm_s)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Dot open />
              <span className="font-mono text-ink-50 tabular-nums">
                {fmt.mmS(read.project.severity.sweep_max_mm_s)}
              </span>
            </div>
          </Readout>
        )}
      </div>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-300">
        <span className="inline-flex items-center gap-1.5">
          <Dot />
          {t('history.overTime.rated')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Dot open />
          {t('history.overTime.highest')}
        </span>
      </figcaption>
    </figure>
  );
}

/** The key of the two series: filled at operating speed, open for the highest. */
function Dot({ open = false }: { open?: boolean }) {
  return (
    <span
      aria-hidden
      className={`h-2 w-2 shrink-0 rounded-full ${open ? 'border-[1.5px] border-ink-300' : 'bg-ink-200'}`}
    />
  );
}
