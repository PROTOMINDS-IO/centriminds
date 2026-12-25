// How far up the frequency axis there is anything to see: the measured range
// often goes on far above the last line of any height, and drawn in full it
// squeezes what matters into a corner. The workspace opens with it and the
// report is drawn with it; both say so.
import type { SpectrogramRead } from '../api/types';
import { niceTicks } from './ticks';

/** The share of the highest line a frequency has to reach to be shown. */
export const WORTH_SHOWING = 0.03;

/** The top of the frequency axis: the tick after the last line worth showing,
 *  after four times the frequency the rotor turns at, and after `atLeast`
 *  (Hz); all of the measured range when little would be left out. */
export function shownUpTo(spec: SpectrogramRead, rpm: number, atLeast = 0): number {
  const { freq_axis: freq, z_matrix: rows } = spec;
  const end = freq[freq.length - 1] ?? 1;
  let highest = 0;
  for (const row of rows) for (const v of row) if (v > highest) highest = v;
  let last = freq.length - 1;
  while (last > 0 && !rows.some((row) => row[last] >= WORTH_SHOWING * highest)) last--;
  const wanted = Math.max(freq[last], (4 * rpm) / 60, atLeast);
  const [zero, step] = niceTicks(0, wanted, 6);
  const top = Math.ceil(wanted / (step - zero)) * (step - zero);
  return top > 0.8 * end || !Number.isFinite(top) ? end : top;
}
