import { describe, expect, it } from 'vitest';

import { coastDown } from '../components/waterfall/testData';
import { shownUpTo } from './shownRange';

/** Spectra up to 400 Hz, silent but for one line. */
function withLineAt(hz: number, amplitude = 4) {
  const spec = coastDown(4, 41);
  spec.z_matrix = spec.z_matrix.map(() => spec.freq_axis.map(() => 0.01));
  spec.z_matrix[2][hz / 10] = amplitude;
  return spec;
}

describe('the frequencies shown', () => {
  it('end at the tick after the last line that matters', () => {
    expect(shownUpTo(withLineAt(260), 3000)).toBe(300);
  });

  it('reach four times the speed, however little there is to see', () => {
    expect(shownUpTo(withLineAt(30), 3000)).toBe(200);
  });

  it('reach as far as they are asked to', () => {
    expect(shownUpTo(withLineAt(30), 3000, 230)).toBe(250);
  });

  it('are all of them when that leaves out little, or when nothing stands out', () => {
    expect(shownUpTo(withLineAt(330), 3000)).toBe(400);
    expect(shownUpTo(withLineAt(30, 0.01), 3000)).toBe(400);
  });
});
