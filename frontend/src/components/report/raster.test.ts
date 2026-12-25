import { describe, expect, it } from 'vitest';

import { buildData } from '../waterfall/model';
import { coastDown } from '../waterfall/testData';
import { rasterOf } from './raster';

const NOISE = 0.01;
const MAINS = 50;
/** Twice the rotor's speed. */
const lineAt = (rpm: number) => (2 * rpm) / 60;

/** Spectra every 250 rpm, up to 120 Hz with a value each hertz: the line of a
 *  rotating part, 5 mm/s, which moves on by 8 Hz from one to the next, and the
 *  mains, 3 mm/s. Both are 3 Hz wide. */
function sweep() {
  const spec = coastDown(12, 121);
  spec.freq_axis = spec.freq_axis.map((_, hz) => hz);
  spec.z_matrix = spec.ref_speeds.map((rpm) =>
    spec.freq_axis.map((hz) => {
      if (Math.abs(hz - lineAt(rpm)) <= 1.5) return 5;
      return Math.abs(hz - MAINS) <= 1.5 ? 3 : NOISE;
    }),
  );
  return buildData(spec, { rpmFilter: null, freqFilter: null });
}

describe('the map of all spectra', () => {
  const [width, height, freqMax] = [241, 221, 120];
  const pixels = rasterOf(sweep(), width, height, freqMax);
  const rows = Array.from({ length: height }, (_, py) => ({
    rpm: 3000 - (py / (height - 1)) * (3000 - 250),
    at: (hz: number) => pixels[py * width + Math.round((hz / freqMax) * (width - 1))],
  }));

  it('draws the line of a rotating part unbroken between the measured speeds', () => {
    for (const { rpm, at } of rows) expect(at(lineAt(rpm))).toBeCloseTo(5);
  });

  it('keeps the mains a straight line, with nothing beside it', () => {
    for (const { rpm, at } of rows) {
      expect(at(MAINS)).toBeGreaterThanOrEqual(3 - 1e-6);
      // Away from the other line, which crosses it at 1500 rpm.
      if (Math.abs(rpm - 1500) < 400) continue;
      expect(at(MAINS - 4)).toBeCloseTo(NOISE);
      expect(at(MAINS + 4)).toBeCloseTo(NOISE);
    }
  });
});
