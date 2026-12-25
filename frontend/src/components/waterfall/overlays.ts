// What the analysis overlays draw, worked out apart from three.js so it can
// be tested: which order lines and zones show, the points of a line laid on
// the surface, and what a reading under the pointer lies on.
import type {
  AnnotationRead,
  AttributedPeak,
  OrderLine,
  PhysicsResults,
  ResonanceZone,
  StationaryLine,
} from '../../api/types';
import { isLikelyZone } from '../../lib/sources';
import type { ZoneFilter } from '../../store/uiStore';
import type { Side } from './framing';
import type { Vec3, WaterfallModel } from './model';
import { heightAt, type DrawnSurface } from './surface';

export function zoneShown(zone: ResonanceZone, filter: ZoneFilter): boolean {
  return filter === 'all' || isLikelyZone(zone);
}

/** Lines whose lowest order is at most `maxOrder` and that draw at least one
 *  component the user has not hidden. */
export function linesShown(
  lines: OrderLine[],
  maxOrder: number,
  hidden: readonly string[],
): OrderLine[] {
  return lines.filter(
    (l) =>
      Math.min(...l.members.map((m) => m.order)) <= maxOrder &&
      l.members.some((m) => !hidden.includes(m.component)),
  );
}

/** Linear interpolation of `ys` over ascending `xs` at x (null outside). */
function interpolate(xs: number[], ys: number[], x: number): number | null {
  const n = xs.length;
  if (n === 0 || x < xs[0] || x > xs[n - 1]) return null;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid;
  }
  const span = xs[hi] - xs[lo];
  return span > 0 ? ys[lo] + ((ys[hi] - ys[lo]) * (x - xs[lo])) / span : ys[lo];
}

/** A row of peaks in the data: an order line, or a speed-independent one. */
export interface Ridge {
  /** How high it is: the highest reading that is its own. */
  strength: number;
  /** Whether its frequency changes with the speed. */
  moves: boolean;
  freqAt: (rpm: number) => number | null;
}

/** Whether a line carries vibration, beside the strongest one: from a 50th of
 *  its height. */
export const carries = (strength: number, strongest: number) =>
  strength > 0 && strength >= 0.02 * strongest;

export function ridges(physics: PhysicsResults | undefined): Ridge[] {
  const lines = physics?.order_lines ?? [];
  const strongest = Math.max(0, ...lines.map((l) => l.peak_amp));
  return [
    ...lines
      .filter((l) => carries(l.peak_amp, strongest))
      .map((line) => ({
        strength: line.peak_amp,
        moves: true,
        freqAt: (rpm: number) => lineFreqAt(line, rpm),
      })),
    ...(physics?.stationary_lines ?? []).map((s) => ({
      strength: s.median_amp,
      moves: false,
      freqAt: () => s.freq_hz,
    })),
  ];
}

/** How high a line's ridge is. The mains' lines are not tracked with the
 *  speed: theirs is that of the speed-independent line at their frequency. */
export function strengthOf(line: OrderLine, stationary: StationaryLine[] = []): number {
  if (line.kind === 'mechanical') return line.peak_amp;
  const own = stationary.find(
    (s) => s.source === line.members[0].component && s.order === line.members[0].order,
  );
  return own?.median_amp ?? 0;
}

/** How far a ridge reaches to each side, in lines of the spectrum. */
const RIDGE_BINS = 2.5;
/** What lies on a ridge for more than this share of its length runs along it
 *  and does not cross it. */
const CROSSING = 0.25;

/**
 * A line given as frequency against speed, laid on the surface: one point per
 * row, just above it, so it traces the ridge an order makes. Where it crosses
 * one of the ridges `under`, it goes on straight below that one instead of
 * climbing over it. Split where it leaves the frequency range.
 */
export function surfacePath(
  { model, grid, positions }: DrawnSurface,
  freqAt: (rpm: number) => number | null,
  under: Ridge[] = [],
  lift = 0.008,
): Vec3[][] {
  const reach = (RIDGE_BINS * (model.freqMax - model.freqMin)) / Math.max(1, model.nBins - 1);
  const out: Vec3[][] = [];
  let run: Vec3[] = [];
  let crosses: boolean[] = [];
  const end = () => {
    if (run.length > 1) out.push(level(run, crosses));
    run = [];
    crosses = [];
  };
  for (let r = 0; r < grid.nRows; r++) {
    const rpm = grid.rpm[r];
    const f = freqAt(rpm);
    if (f == null || f < model.freqMin || f > model.freqMax) {
      end();
      continue;
    }
    const x = model.xOfFreq(f);
    const z = grid.rowZ[r];
    run.push([x, heightAt(grid, positions, model.halfX, x, z) + lift, z]);
    crosses.push(under.some((ridge) => Math.abs((ridge.freqAt(rpm) ?? Infinity) - f) <= reach));
  }
  end();
  return out;
}

/** The points with those of each crossing brought to the height the line has
 *  before and after it. */
function level(points: Vec3[], crosses: boolean[]): Vec3[] {
  const out = [...points];
  for (let from = 0; from < points.length; from++) {
    if (!crosses[from]) continue;
    let to = from;
    while (crosses[to + 1]) to++;
    const [before, after] = [
      points[from - 1] ?? points[to + 1],
      points[to + 1] ?? points[from - 1],
    ];
    if (before && after && to - from + 1 <= CROSSING * points.length) {
      for (let i = from; i <= to; i++) {
        const share = (i - from + 1) / (to - from + 2);
        const [x, y, z] = points[i];
        out[i] = [x, Math.min(y, before[1] * (1 - share) + after[1] * share), z];
      }
    }
    from = to;
  }
  return out;
}

/** The frequency of an order line at a speed (null outside its samples). */
export function lineFreqAt(line: Pick<OrderLine, 'rpm' | 'freq_hz'>, rpm: number): number | null {
  return interpolate(line.rpm, line.freq_hz, rpm);
}

/** The line passing nearest to a reading, within `tolHz`. */
export function lineNear(
  lines: OrderLine[],
  rpm: number,
  freqHz: number,
  tolHz: number,
): OrderLine | null {
  let best: OrderLine | null = null;
  let bestDelta = tolHz;
  for (const line of lines) {
    const f = lineFreqAt(line, rpm);
    if (f == null) continue;
    const d = Math.abs(f - freqHz);
    if (d <= bestDelta) {
      best = line;
      bestDelta = d;
    }
  }
  return best;
}

/** What a reading lies on: an attributed peak or an order line. */
export type ReadingSource =
  { kind: 'peak'; peak: AttributedPeak } | { kind: 'line'; line: OrderLine };

/** What the reading at `rpm`, `freqHz` lies on: the attributed peak at that
 *  speed nearest to it, else the line (of those shown) passing there. Peaks
 *  come from the full-resolution spectra and the preview pools its bins,
 *  hence a tolerance of 1.5 preview bins (at least 0.5 Hz). */
export function readingSource(
  model: Pick<WaterfallModel, 'freqMin' | 'freqMax' | 'nBins'>,
  peaks: AttributedPeak[],
  lines: OrderLine[],
  reading: { rpm: number; freqHz: number },
): ReadingSource | null {
  const binWidth = (model.freqMax - model.freqMin) / Math.max(1, model.nBins - 1);
  const tol = Math.max(0.5, binWidth * 1.5);
  let best: AttributedPeak | null = null;
  for (const p of peaks) {
    if (!p.source_id || Math.abs(p.rpm - reading.rpm) > 0.5) continue;
    const d = Math.abs(p.freq_hz - reading.freqHz);
    if (d <= tol && (!best || d < Math.abs(best.freq_hz - reading.freqHz))) best = p;
  }
  if (best) return { kind: 'peak', peak: best };
  const line = lineNear(lines, reading.rpm, reading.freqHz, tol);
  return line ? { kind: 'line', line } : null;
}

/** The frequency a user's order line has at a speed: `order` × the measured
 *  speed, or, pinned to a component, `order` × that component's own speed. */
export function userOrderFreq(
  ann: Pick<AnnotationRead, 'payload'>,
  physics: PhysicsResults | undefined,
  rpm: number,
): number | null {
  const order = Number(ann.payload.order);
  if (!(order > 0)) return null;
  const component = ann.payload.component;
  if (!component) return (order * rpm) / 60;
  const lines = physics?.component_lines;
  const freqs = lines?.freq_hz[component];
  if (!lines || !freqs) return null;
  const f = interpolate(lines.rpm, freqs, rpm);
  return f == null ? null : f * order;
}

/** The end of a line on the surface that is further from the camera: where it
 *  meets the back wall, unless it leaves the frequencies shown before. */
export function farEnd(segments: Vec3[][], side: Side): Vec3 | null {
  return (side.z > 0 ? segments.at(-1)?.at(-1) : segments[0]?.[0]) ?? null;
}

/** The surface along one speed (world z), as a line across it. */
export function spectrumPath(
  { model, grid, positions }: DrawnSurface,
  z: number,
  lift = 0.008,
): Vec3[] {
  return model.freq.map((_, b) => {
    const x = model.xOfBin(b);
    return [x, heightAt(grid, positions, model.halfX, x, z) + lift, z];
  });
}
