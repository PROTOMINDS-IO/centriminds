import { afterEach, describe, expect, it } from 'vitest';

import type { Condition, DecanterSeverity, OperatingSpectrum } from '../api/types';
import { condition, severity } from '../components/workspace/fixtures';
import { getI18n } from '../i18n';
import { useSettingsStore } from '../store/settingsStore';
import { changes, lineChanges, ratingChanges } from './changes';

/** A measurement at 3200 rpm with this vibration, all of it in the bowl's 1×,
 *  and no more than that at any other speed. */
function measured(
  velocity: number,
  over: Partial<DecanterSeverity> = {},
  operating: Partial<OperatingSpectrum> = {},
): Condition {
  return {
    ...condition,
    severity: {
      ...severity,
      zone:
        velocity < severity.good_below ? 'good' : velocity < severity.alarm_at ? 'usable' : 'alarm',
      velocity_mm_s: velocity,
      operating_rpm: 3200,
      sweep_max_mm_s: velocity,
      sweep_max_rpm: 3200,
      ...over,
    },
    operating: {
      rpm: 3200,
      lines: [{ id: 'bowl@1+scroll@1', freq_hz: 53.3, amplitude: velocity }],
      unexplained: [],
      ...operating,
    },
  };
}

/** By id, with plain spaces. */
function found(before: Condition, after: Condition) {
  const list = changes(before, after, getI18n());
  const plain = (text: string | undefined) => text?.replaceAll('\u00a0', ' ');
  return Object.fromEntries(
    list.map(({ id, warning, text, advice }) => [
      id,
      { warning, text: plain(text), advice: plain(advice) },
    ]),
  );
}

describe('lineChanges', () => {
  const lines = (before: Partial<OperatingSpectrum>, after: Partial<OperatingSpectrum>) =>
    lineChanges(measured(5, {}, before), measured(5, {}, after)).map((row) => [
      row.members.map((m) => `${m.component}@${m.order}`).join('+'),
      row.freq_hz,
      row.before,
      row.after,
    ]);

  it('puts every line beside the same one before, the highest first', () => {
    expect(
      lines(
        {
          lines: [
            { id: 'bowl@1', freq_hz: 53.3, amplitude: 2 },
            { id: 'bowl@2', freq_hz: 106.7, amplitude: 4 },
          ],
        },
        {
          lines: [
            { id: 'bowl@1', freq_hz: 53.3, amplitude: 3 },
            { id: 'bowl@2', freq_hz: 106.7, amplitude: 1 },
          ],
        },
      ),
    ).toEqual([
      ['bowl@2', 106.7, 4, 1],
      ['bowl@1', 53.3, 2, 3],
    ]);
  });

  it('knows a line again that another resolution keeps apart from its neighbour', () => {
    expect(
      lines(
        { lines: [{ id: 'bowl@1+scroll@1', freq_hz: 53.3, amplitude: 2 }] },
        {
          lines: [
            { id: 'bowl@1', freq_hz: 53.3, amplitude: 3 },
            { id: 'scroll@1', freq_hz: 53.5, amplitude: 1 },
          ],
        },
      ),
    ).toEqual([
      ['bowl@1', 53.3, 2, 3],
      ['scroll@1', 53.5, null, 1],
    ]);
  });

  it('pairs peaks without a part by their frequency', () => {
    expect(
      lines(
        {
          lines: [],
          unexplained: [
            { freq_hz: 71, amplitude: 2 },
            { freq_hz: 120, amplitude: 1 },
          ],
        },
        {
          lines: [],
          unexplained: [
            { freq_hz: 72, amplitude: 3 },
            { freq_hz: 130, amplitude: 0.5 },
          ],
        },
      ),
    ).toEqual([
      ['', 72, 2, 3],
      ['', 120, 1, null],
      ['', 130, null, 0.5],
    ]);
  });
});

describe('changes', () => {
  afterEach(() => useSettingsStore.setState({ language: 'auto' }));

  it('warns of a rise by a quarter of the alarm level, whatever the rating', () => {
    expect(found(measured(2.5), measured(5.8)).rated).toEqual({
      warning: true,
      text: 'At operating speed the vibration has risen by 132%, from 2.50 mm/s to 5.80 mm/s.',
      advice: expect.stringMatching(/^That is a significant rise \(3\.00 mm\/s or more,/),
    });
  });

  it('names the zones where they differ', () => {
    expect(found(measured(5), measured(11)).rated!.text).toBe(
      'At operating speed the vibration has risen by 120%, from 5.00 mm/s (Good) to 11.0 mm/s (Usable).',
    );
  });

  it('does not warn of a smaller rise, nor of any fall', () => {
    expect(found(measured(4), measured(6)).rated).toMatchObject({
      warning: false,
      advice: expect.stringMatching(/^That is less than a significant change/),
    });
    expect(found(measured(5.8), measured(2.5)).rated).toMatchObject({
      warning: false,
      text: 'At operating speed the vibration has fallen by 57%, from 5.80 mm/s to 2.50 mm/s.',
      advice: expect.stringMatching(/^That is a significant change .* measured in the same way\.$/),
    });
  });

  it('has nothing but that to say of much the same vibration', () => {
    expect(found(measured(5), measured(5.3))).toEqual({
      rated: {
        warning: false,
        text: 'At operating speed the vibration is much the same: 5.30 mm/s, 5.00 mm/s before.',
        advice: undefined,
      },
    });
  });

  it('looks for the cause in the support where one speed has grown more', () => {
    const list = changes(
      measured(8.7, { sweep_max_mm_s: 10.9, sweep_max_rpm: 2300 }),
      measured(5.2, { sweep_max_mm_s: 16.4, sweep_max_rpm: 2310 }),
      getI18n(),
    );
    // The warning comes before the better news.
    expect(list.map((f) => f.id)).toEqual(['highest', 'rated', 'line']);
    expect(list[0]).toMatchObject({
      warning: true,
      text: 'The highest vibration over all speeds has risen by 50%, from 10.9\u00a0mm/s to 16.4\u00a0mm/s at 2,310\u00a0rpm.',
      advice: expect.stringMatching(/the bolts and the foundation\.$/),
    });
  });

  it('does not blame the support for what has grown at every speed', () => {
    const highest = (from: number, to: number) =>
      found(
        measured(from, { sweep_max_mm_s: 3 * from, sweep_max_rpm: 2300 }),
        measured(to, { sweep_max_mm_s: 3 * to, sweep_max_rpm: 2300 }),
      ).highest;
    // At operating speed the rise is not significant yet, there it is.
    expect(highest(3, 4.5)).toMatchObject({
      warning: true,
      advice: expect.stringMatching(/^That is a significant rise/),
    });
    // Once it is, that has been said.
    expect(highest(3, 7)).toMatchObject({ warning: true, advice: undefined });
  });

  it('names the line that has changed most, and what is behind it if it has grown', () => {
    const lines = (bowl: number, mains: number) => ({
      lines: [
        { id: 'mains@2', freq_hz: 100, amplitude: mains },
        { id: 'bowl@1+scroll@1', freq_hz: 53.3, amplitude: bowl },
      ],
    });
    const [low, high] = [measured(3, {}, lines(2, 2.2)), measured(8, {}, lines(7.6, 2.5))];
    expect(found(low, high).line).toEqual({
      warning: false,
      text: 'Bowl + Scroll 1× has changed most: 7.60 mm/s at 53.3 Hz, 2.00 mm/s before.',
      advice: expect.stringMatching(/unbalance/),
    });
    expect(found(high, low).line).toEqual({
      warning: false,
      text: 'Bowl + Scroll 1× has changed most: 2.00 mm/s at 53.3 Hz, 7.60 mm/s before.',
      advice: undefined,
    });
  });

  it('names no line where none has a good part of the change', () => {
    const lines = (each: number) => ({
      lines: [1, 2, 3, 4, 5].map((order) => ({
        id: `bowl@${order}`,
        freq_hz: 53.3 * order,
        amplitude: each,
      })),
    });
    expect(found(measured(4, {}, lines(1.8)), measured(8, {}, lines(3.6))).line).toBeUndefined();
  });

  it('counts lines given as peak values as half, like the overall velocity', () => {
    const peaks = { amplitude_scale: 'peak' as const };
    const lines = (amplitude: number) => ({
      lines: [{ id: 'bowl@1+scroll@1', freq_hz: 53.3, amplitude }],
    });
    // 8² − 4² = 48. The line has 0.5 · (4.5² − 1²) of it: a fifth; as
    // effective values it would be two.
    const [before, after] = [measured(4, peaks, lines(1)), measured(8, peaks, lines(4.5))];
    expect(found(before, after).line).toBeUndefined();
    expect(found(before, measured(8, peaks, lines(6))).line).toBeDefined();
  });

  it('names a new peak that no part explains, but nothing that was hidden before', () => {
    const lines = [{ id: 'bowl@1+scroll@1', freq_hz: 53.3, amplitude: 3 }];
    const without = measured(3, {}, { lines });
    const withPeak = measured(7, {}, { lines, unexplained: [{ freq_hz: 71.4, amplitude: 6.2 }] });
    expect(found(without, withPeak).line).toEqual({
      warning: false,
      text: 'A line that no part of this machine explains has changed most: 6.20 mm/s at 71.4 Hz, no peak before.',
      advice: undefined,
    });
    expect(found(withPeak, without).line!.text).toMatch(
      /no peak at 71\.4 Hz, 6\.20 mm\/s before\.$/,
    );
    const hidden = found(
      measured(3, {}, { lines: [{ ...lines[0]!, amplitude: null }] }),
      measured(7, {}, { lines: [{ ...lines[0]!, amplitude: 6.9 }] }),
    );
    expect(hidden.line).toBeUndefined();
  });

  it('says what makes the two hard to compare', () => {
    const alike = measured(5);
    expect(found(alike, measured(5, { operating_rpm: 3150, band_hi_hz: 390 }))).not.toHaveProperty(
      'speeds',
    );
    const other = found(alike, measured(5, { operating_rpm: 2800, band_hi_hz: 1000 }));
    expect(other.speeds!.text).toBe('The operating speeds differ: 2,800 rpm, 3,200 rpm before.');
    expect(other.bands!.text).toBe(
      'The spectra do not reach equally far: up to 1,000 Hz, up to 400 Hz before.',
    );
  });

  it('tells from the ratings alone what they can', () => {
    const list = ratingChanges(
      measured(3, { sweep_max_mm_s: 9 }).severity,
      measured(7, { sweep_max_mm_s: 21 }).severity,
      getI18n(),
    );
    expect(list.map((f) => f.id)).toEqual(['rated', 'highest']);
  });

  it('speaks German', () => {
    useSettingsStore.setState({ language: 'de' });
    expect(found(measured(2.5), measured(5.8)).rated!.text).toBe(
      'Bei Betriebsdrehzahl ist die Schwingung um 132 % gestiegen, von 2,50 mm/s auf 5,80 mm/s.',
    );
  });
});
