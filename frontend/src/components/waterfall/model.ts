// Layout of the waterfall in world space, shared by every layer so the
// surface, the pointer picking, the axes and all overlays agree exactly.
//
//   x ∈ [-w, w]  frequency, linear, left → right; w = half the box's width
//   z ∈ [-1, 1]  speed, linear in rpm: slowest row in front (+1), fastest at
//                the back (-1) — rows are sorted by rpm, whatever order the
//                sweep was recorded in (run-up or coast-down)
//   y ∈ [0, h]   amplitude, linear or log (dB below the highest amplitude
//                shown); h = the box's height times the user's height scale,
//                flattened in the top view
import type { ColourSpread, FrequencyRange, SpectrogramRead } from '../../api/types';
import type { AmpScaleMode } from '../../store/uiStore';

/** A point of the scene, or a direction in it: x, y, z. */
export type Vec3 = [number, number, number];

/** Half the depth of the floor (world units): z spans ±HALF_Z. */
export const HALF_Z = 1;

/** The box the waterfall stands in. */
export interface Box {
  /** Half its width: x spans ±halfX. */
  halfX: number;
  height: number;
}

/** Its shape by the pane's: frequency gets the most room, but in a pane taller
 *  than wide (a phone) the room is above. */
export const WIDE_BOX: Box = { halfX: 1.5, height: 1 };
export const TALL_BOX: Box = { halfX: 1, height: 2 };

/** Dynamic range of the log scale, in dB below the highest amplitude shown. */
const LOG_RANGE_DB = 50;

/** How far down the colour scheme reaches on the linear scale, in dB below the
 *  highest amplitude shown; null when it follows the amplitude in proportion
 *  ("even"). Spectra are extremely skewed, with most lines 60–80 dB below the
 *  peak, so the other two colour logarithmically: small waves and their peaks
 *  take a real part of the scheme while heights stay true. "balanced" starts at
 *  twice the level that half of the readings stay below, so that the noise has
 *  the colour of the floor and every line above it shows; "detail" shows the
 *  noise as well. On the log scale the colour follows the height as it is. */
function spreadRangeDb(
  spread: ColourSpread,
  { maxAmp, noise }: Pick<WaterfallData, 'maxAmp' | 'noise'>,
): number | null {
  if (spread === 'even') return null;
  if (spread === 'detail') return 80;
  return Math.max(30, Math.min(60, 20 * Math.log10(maxAmp / (2 * noise))));
}

/** The rows and lines a spectrogram shows under the current filters, laid
 *  out on the floor. Independent of the amplitude scale and the height, so
 *  the expensive part (slicing and sorting the matrix) is only redone when
 *  the data or a filter changes. */
export interface WaterfallData {
  nBins: number;
  nRows: number;
  /** Frequency of each bin (Hz). */
  freq: number[];
  /** Speed of each row (rpm), ascending. */
  rpm: number[];
  /** Index of each row in the spectrogram (before sorting and filtering).
   *  Speeds can repeat, so the speed alone does not identify a row. */
  specRow: number[];
  /** Amplitude (mm/s), rows in `rpm` order. */
  rows: number[][];
  freqMin: number;
  freqMax: number;
  rpmMin: number;
  rpmMax: number;
  /** Highest amplitude of the rows shown (mm/s), the top of the scale; 1
   *  when there is no signal. */
  maxAmp: number;
  /** The level half of the readings shown stay below (mm/s). */
  noise: number;
  /** Half the width of the box: x spans ±halfX. */
  halfX: number;
  /** World z of each row. */
  rowZ: Float64Array;
  xOfFreq: (hz: number) => number;
  /** World x of a frequency bin (bins are evenly spaced). */
  xOfBin: (bin: number) => number;
  /** World z of a speed. When all rows shown share one speed they are laid
   *  out by index, and every speed maps to the middle (0). */
  zOfRpm: (rpm: number) => number;
  /** The row at world z, with a fraction between two of them (they are not
   *  evenly spaced). */
  rowAtZ: (z: number) => number;
}

/** How amplitude maps to the 0..1 of the height and of the colour scheme. */
export interface AmpScale {
  scale: AmpScaleMode;
  /** Amplitude → 0..1 on the active scale. */
  unit: (amp: number) => number;
  /** Inverse of `unit`, for axis ticks. */
  ampOfUnit: (u: number) => number;
  /** How far down the colour scheme reaches, in dB below the maximum; null when
   *  it follows the height in proportion. */
  colourRangeDb: number | null;
  /** Amplitude → 0..1 position in the colour scheme. */
  colourUnit: (amp: number) => number;
  /** Inverse of `colourUnit`, for the colour legend. */
  ampOfColourUnit: (t: number) => number;
}

export interface WaterfallModel extends WaterfallData, AmpScale {
  /** World y of `maxAmp`. */
  height: number;
  yOfAmp: (amp: number) => number;
}

/** Display options of the waterfall: what `buildModel` takes. */
export interface ModelOptions {
  scale: AmpScaleMode;
  height: number;
  rpmFilter: { min: number; max: number } | null;
  /** Only the lines within it (all if fewer than two would be left). */
  freqFilter?: FrequencyRange | null;
  /** Half the width of the box. */
  halfX?: number;
  /** Colour spread on the linear scale (ignored on the log scale). */
  spread?: ColourSpread;
}

/** The waterfall of a spectrogram for the current display options: the rows
 *  inside the speed filter (all of them if none is), sorted by speed, and
 *  the lines inside the frequency window, with amplitude mapped to height
 *  and to colour. The three steps apart, for callers that keep each one
 *  while only a later option changes (Waterfall3D). */
export function buildModel(spec: SpectrogramRead, opts: ModelOptions): WaterfallModel {
  const data = buildData(spec, opts);
  return placeModel(data, ampScale(data, opts.scale, opts.spread), opts.height);
}

/** First and last index of the frequency window in `axis` (ascending): the
 *  lines within `filter`, or all of them if it holds fewer than two. */
export function freqWindow(
  axis: number[],
  filter: FrequencyRange | null | undefined,
): [number, number] {
  if (filter) {
    const inside = axis.flatMap((f, j) => (f >= filter.min && f <= filter.max ? [j] : []));
    if (inside.length >= 2) return [inside[0], inside[inside.length - 1]];
  }
  return [0, axis.length - 1];
}

/** The rows inside the speed filter, sorted by speed, and the lines inside
 *  the frequency window, laid out on the floor. */
export function buildData(
  spec: SpectrogramRead,
  opts: Pick<ModelOptions, 'rpmFilter' | 'freqFilter' | 'halfX'>,
): WaterfallData {
  const { halfX = WIDE_BOX.halfX } = opts;
  const order: number[] = [];
  spec.ref_speeds.forEach((r, i) => {
    if (!opts.rpmFilter || (r >= opts.rpmFilter.min && r <= opts.rpmFilter.max)) order.push(i);
  });
  // An empty filter window would leave nothing to draw — show everything.
  if (order.length === 0) spec.ref_speeds.forEach((_, i) => order.push(i));
  order.sort((a, b) => spec.ref_speeds[a] - spec.ref_speeds[b] || a - b);

  const [b0, b1] = freqWindow(spec.freq_axis, opts.freqFilter);
  const rpm = order.map((i) => spec.ref_speeds[i]);
  const rows = order.map((i) => (spec.z_matrix[i] ?? []).slice(b0, b1 + 1));
  const freq = spec.freq_axis.slice(b0, b1 + 1);
  const nBins = freq.length;
  const nRows = rows.length;

  const readings = Float64Array.from(rows.flat()).sort();
  const maxAmp = readings.at(-1) || 1;
  const noise = readings[readings.length >> 1] ?? 0;

  const freqMin = freq[0] ?? 0;
  const freqMax = freq[nBins - 1] ?? 1;
  const rpmMin = rpm[0] ?? 0;
  const rpmMax = rpm[nRows - 1] ?? 1;
  const rpmSpan = rpmMax - rpmMin;
  // A constant-speed recording has no rpm spread: lay rows out by index.
  const byIndex = rpmSpan < 1e-6;

  const rowZ = new Float64Array(nRows);
  for (let r = 0; r < nRows; r++) {
    const t = byIndex ? r / Math.max(1, nRows - 1) : (rpm[r] - rpmMin) / rpmSpan;
    rowZ[r] = HALF_Z - t * 2 * HALF_Z;
  }

  const xOfFreq = (hz: number) =>
    -halfX + ((hz - freqMin) / Math.max(1e-9, freqMax - freqMin)) * 2 * halfX;
  const zOfRpm = (r: number) => (byIndex ? 0 : HALF_Z - ((r - rpmMin) / rpmSpan) * 2 * HALF_Z);

  return {
    nBins,
    nRows,
    freq,
    rpm,
    specRow: order,
    rows,
    freqMin,
    freqMax,
    rpmMin,
    rpmMax,
    maxAmp,
    noise,
    halfX,
    rowZ,
    xOfFreq,
    xOfBin: (b) => -halfX + (b / Math.max(1, nBins - 1)) * 2 * halfX,
    zOfRpm,
    rowAtZ: (z) => rowAt(rowZ, z),
  };
}

/** The place of a z among rows whose own (descending) are `rowZ`: a row, with
 *  a fraction between two of them. */
export function rowAt(rowZ: Float64Array, z: number): number {
  const last = rowZ.length - 1;
  if (last < 1 || z >= rowZ[0]) return 0;
  if (z <= rowZ[last]) return last;
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (rowZ[mid] > z) lo = mid;
    else hi = mid;
  }
  const span = rowZ[lo] - rowZ[hi];
  return span > 0 ? lo + (rowZ[lo] - z) / span : lo;
}

/**
 * The spectrum at a row, or between two of them (`row` with a fraction), as a
 * function of the frequency.
 *
 * Between two measured speeds it blends their spectra. That alone would break
 * the line of a rotating part into beads where the line has moved on by more
 * than its width at the next speed. So whatever both spectra have at the same
 * multiple of their speed is filled in between them as well.
 */
export function spectrumBetween(data: WaterfallData, row: number): (hz: number) => number {
  const { rows, rpm, nBins, nRows, freqMin, freqMax } = data;
  const step = (freqMax - freqMin) / Math.max(1, nBins - 1) || 1;
  const read = (values: number[], hz: number) => {
    const bin = Math.max(0, Math.min(nBins - 1, (hz - freqMin) / step));
    const left = Math.floor(bin);
    const share = bin - left;
    return share > 0 ? values[left] * (1 - share) + values[left + 1] * share : values[left];
  };
  const lower = Math.max(0, Math.min(nRows - 1, Math.floor(row)));
  const upper = Math.min(nRows - 1, lower + 1);
  const share = row - lower;
  const [below, above] = [rows[lower], rows[upper]];
  if (!(share > 0)) return (hz) => read(below, hz);
  const speed = rpm[lower] * (1 - share) + rpm[upper] * share;
  const [toBelow, toAbove] = speed > 0 ? [rpm[lower] / speed, rpm[upper] / speed] : [1, 1];
  return (hz) =>
    Math.max(
      read(below, hz) * (1 - share) + read(above, hz) * share,
      Math.min(read(below, hz * toBelow), read(above, hz * toAbove)),
    );
}

/** Amplitude on the linear or log scale, and in the colour scheme. */
export function ampScale(
  data: Pick<WaterfallData, 'maxAmp' | 'noise'>,
  scale: AmpScaleMode,
  spread: ColourSpread = 'even',
): AmpScale {
  const { maxAmp } = data;
  const logFloor = maxAmp * 10 ** (-LOG_RANGE_DB / 20);
  const unit =
    scale === 'log'
      ? (a: number) =>
          a <= logFloor ? 0 : Math.min(1, 1 + (20 * Math.log10(a / maxAmp)) / LOG_RANGE_DB)
      : (a: number) => Math.max(0, Math.min(1, a / maxAmp));
  const ampOfUnit =
    scale === 'log'
      ? (u: number) => maxAmp * 10 ** (((u - 1) * LOG_RANGE_DB) / 20)
      : (u: number) => u * maxAmp;
  const rangeDb = scale === 'log' ? null : spreadRangeDb(spread, data);
  const colourFloor = rangeDb === null ? 0 : maxAmp * 10 ** (-rangeDb / 20);
  const colourUnit =
    rangeDb === null
      ? unit
      : (a: number) =>
          a <= colourFloor ? 0 : Math.min(1, 1 + (20 * Math.log10(a / maxAmp)) / rangeDb);
  const ampOfColourUnit =
    rangeDb === null
      ? ampOfUnit
      : (t: number) => maxAmp * 10 ** (((Math.max(0, Math.min(1, t)) - 1) * rangeDb) / 20);
  return { scale, unit, ampOfUnit, colourRangeDb: rangeDb, colourUnit, ampOfColourUnit };
}

/** The model at a height: cheap, so the height slider redoes only this. */
export function placeModel(data: WaterfallData, amp: AmpScale, height: number): WaterfallModel {
  return { ...data, ...amp, height, yOfAmp: (a) => amp.unit(a) * height };
}
