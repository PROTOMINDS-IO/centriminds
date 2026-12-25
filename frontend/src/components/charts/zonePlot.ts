import type { ProjectSeverity } from '../../api/types';

/** Room for the axis labels, and on the right for the names of the zones. */
const PAD = { left: 34, right: 84, top: 10, bottom: 30 };

/** Where a chart of vibration velocities (ZoneFrame) draws, in SVG units. */
export interface ZonePlot {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Of the velocity axis, in mm/s. */
  max: number;
  y: (mmS: number) => number;
}

/** The plot of a chart of this size. It always reaches above the shutdown
 *  level, so that the zones read in context, and above the `highest` value. */
export function zonePlot(
  severity: ProjectSeverity,
  highest: number,
  chart: { width: number; height: number },
): ZonePlot {
  const width = chart.width - PAD.left - PAD.right;
  const height = chart.height - PAD.top - PAD.bottom;
  const max = Math.ceil(Math.max(highest, severity.shutdown_at) * 1.12);
  return {
    left: PAD.left,
    top: PAD.top,
    width,
    height,
    max,
    y: (mmS) => PAD.top + height * (1 - Math.min(mmS, max) / max),
  };
}
