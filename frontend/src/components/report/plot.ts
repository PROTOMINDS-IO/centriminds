// Geometry of the report's charts, worked out apart from the drawing so it
// can be tested. The charts share one width (in SVG units, which print at
// about their size in pixels) and one frequency axis; y counts down from the
// top of the plot, so what stands above the plot has a negative one.
import type { SpectrogramRead } from '../../api/types';
import { placeInRows, type Spot } from '../../lib/labelRows';

export const CHART_WIDTH = 680;
export const PAD_LEFT = 48;
export const PAD_RIGHT = 12;
export const PLOT_WIDTH = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
/** Text in the charts. */
export const FONT_SIZE = 10;
/** The plot of the map of all spectra. */
export const MAP_HEIGHT = 220;
/** Its pixels, two for a unit of the drawing so that print stays sharp: the
 *  most spectra, and lines in each, it can show. */
export const MAP_PIXELS = { spectra: 2 * MAP_HEIGHT, lines: 2 * PLOT_WIDTH };

/** The spectrum at a speed: the closest one, and of several as close the one
 *  that is highest there. */
export function spectrumAt(spec: SpectrogramRead, rpm: number): number {
  const top = (row: number) => spec.z_matrix[row].reduce((a, b) => Math.max(a, b), 0);
  return spec.ref_speeds.reduce((best, speed, row) => {
    const closer = Math.abs(spec.ref_speeds[best] - rpm) - Math.abs(speed - rpm);
    return closer > 0 || (closer === 0 && top(row) > top(best)) ? row : best;
  }, 0);
}

export interface ChartLabel {
  text: string;
  /** What it names: the tip of a peak, or the end of a line. */
  x: number;
  y: number;
}

export interface PlacedLabel extends ChartLabel {
  at: Spot;
}

/** How wide a label comes out, near enough to keep labels apart. */
const textWidth = (text: string) => text.length * FONT_SIZE * 0.54;

/** The labels of a chart, each in a place of its own above what it names. */
export function placeLabels(labels: ChartLabel[]): PlacedLabel[] {
  const spots = placeInRows(
    // The line of a peak goes on down to the axis.
    labels.map((label) => ({ ...label, foot: Infinity, width: textWidth(label.text) })),
    {
      left: PAD_LEFT,
      right: CHART_WIDTH - PAD_RIGHT,
      above: 6,
      row: 13,
      beside: 4,
      // The charts have as many rows as it takes (roomAbove).
      rows: 2 * labels.length,
    },
  );
  return labels.map((label, i) => ({ ...label, at: spots[i]! }));
}

/** The room placed labels need above the plot, at least a margin. */
export const roomAbove = (labels: PlacedLabel[]) =>
  Math.max(6, ...labels.map(({ at }) => FONT_SIZE - at.y));
