import { afterEach, describe, expect, it } from 'vitest';

import type {
  AttributedPeak,
  DecanterSeverity,
  OrderLine,
  PhysicsResults,
  ResonanceZone,
  StationaryLine,
} from '../api/types';
import { physics as base, severity as rated } from '../components/workspace/fixtures';
import { getI18n } from '../i18n';
import { useSettingsStore } from '../store/settingsStore';
import { findings } from './findings';
import { membersOf } from './sources';

const NBSP = '\u00a0';

// A run-up to 3200 rpm, rated good, whose strongest line is the bowl's 1×.
const severity: DecanterSeverity = {
  ...rated,
  zone: 'good',
  velocity_mm_s: 5,
  operating_rpm: 3200,
  sweep_max_mm_s: 5,
  sweep_max_rpm: 3200,
  sweep_max_zone: 'good',
};

const peak = (over: Partial<AttributedPeak>): AttributedPeak => ({
  block_idx: 0,
  rpm: 3200,
  freq_hz: 53.3,
  amplitude: 4,
  source_id: 'bowl',
  harmonic: 1,
  expected_freq_hz: 53.3,
  delta_hz: 0,
  confidence: 0.9,
  ...over,
});

/** An order's line up to 3200 rpm. */
function orderLine(id: string, order: number): OrderLine {
  const rpm = [100, 1600, 3200];
  return {
    id,
    members: membersOf(id),
    kind: 'mechanical',
    rpm,
    freq_hz: rpm.map((r) => (order * r) / 60),
    peak_amp: 4,
    peak_rpm: 3200,
    peak_freq_hz: (order * 3200) / 60,
  };
}

/** A likely resonance at lo…hi Hz that the bowl's 1× passes. */
function zone(lo: number, hi: number, modes: string[] = []): ResonanceZone {
  const mid = (lo + hi) / 2;
  const evidence = (line_id: string, order: number, amplitude: number) => ({
    line_id,
    freq_hz: mid,
    rpm: (60 * mid) / order,
    amplitude,
    prominence_db: 12,
  });
  return {
    lo_hz: lo,
    hi_hz: hi,
    center_hz: mid,
    confidence: 0.9,
    peak_amplitude: 10,
    relative_amplitude: 1,
    evidence: [evidence('bowl@2', 2, 2), evidence('bowl@1+scroll@1', 1, 10)],
    modes,
  };
}

function find(over: Partial<PhysicsResults> = {}, freqStepHz = 0.125) {
  const physics: PhysicsResults = {
    machine: base.machine,
    is_sweep: true,
    peaks: [peak({}), peak({ amplitude: 1, freq_hz: 106.6, harmonic: 2 })],
    order_lines: [orderLine('bowl@1+scroll@1', 1), orderLine('bowl@2', 2)],
    severity,
    ...over,
  };
  return findings(physics, freqStepHz, getI18n());
}

const texts = (found: ReturnType<typeof find>) => found.map((f) => `${f.text} ${f.advice ?? ''}`);

describe('findings', () => {
  afterEach(() => useSettingsStore.setState({ language: 'auto' }));

  it('of a quiet machine: its strongest line, and what is usually behind it', () => {
    expect(find()).toEqual([
      {
        id: 'strongest',
        warning: false,
        text: `The strongest line at operating speed is Bowl + Scroll 1×: 4.00${NBSP}mm/s at 53.3${NBSP}Hz.`,
        advice: expect.stringMatching(/^Usually unbalance: deposits, wear or damage\./),
      },
    ]);
    expect(find({ severity: undefined })).toEqual([]);
  });

  it('puts a rating past a limit first', () => {
    const past = (over: Partial<DecanterSeverity>) =>
      find({ severity: { ...severity, ...over } })[0];
    expect(past({ zone: 'alarm' })).toMatchObject({
      warning: true,
      text: `At operating speed the vibration has reached the alarm level, 12.0${NBSP}mm/s.`,
      advice: expect.stringMatching(/for a limited time only/),
    });
    expect(past({ zone: 'shutdown' })).toMatchObject({
      warning: true,
      text: `At operating speed the vibration has reached the shutdown level, 20.0${NBSP}mm/s.`,
      advice: expect.stringMatching(/^This can damage the machine/),
    });
  });

  it('names the speeds not to stay at, for a resonance below operating speed', () => {
    const found = find({
      severity: {
        ...severity,
        sweep_max_mm_s: 16.4,
        sweep_max_rpm: 2306,
        sweep_max_zone: 'alarm',
      },
      peaks: [peak({}), peak({ rpm: 2306, freq_hz: 38.4, amplitude: 10 })],
      resonance_zones: [zone(36.7, 40.7, ['Rigid-body mode, vertical'])],
    });
    expect(found.map((f) => [f.id, f.warning])).toEqual([
      ['below', true],
      ['resonance-38.7', false],
      ['strongest', false],
    ]);
    expect(texts(found).slice(0, 2)).toEqual([
      `Below operating speed the vibration reaches 16.4${NBSP}mm/s at 2,306${NBSP}rpm (Alarm). `,
      `Do not stay at 2,200–2,450${NBSP}rpm: Bowl + Scroll 1× passes a likely resonance there ` +
        `(36.7–40.7${NBSP}Hz, Rigid-body mode, vertical). The operating speed is 31% above it.`,
    ]);
  });

  it('warns of an operating speed in or close to a resonance', () => {
    const at = (lo: number, hi: number) => find({ resonance_zones: [zone(lo, hi)] })[0];
    expect(at(51, 55)).toMatchObject({
      warning: true,
      text:
        'The operating speed lies in a likely resonance, which Bowl + Scroll 1× passes there ' +
        `(51.0–55.0${NBSP}Hz).`,
    });
    expect(at(47, 50)).toMatchObject({
      warning: true,
      text:
        `The operating speed is only 7% away from a likely resonance (47.0–50.0${NBSP}Hz), ` +
        `which Bowl + Scroll 1× passes at 2,820–3,000${NBSP}rpm.`,
      advice: 'A distance of at least 10% is usual.',
    });
  });

  it('leaves out zones that are unlikely or small, and names two at most', () => {
    const ids = (resonance_zones: ResonanceZone[]) =>
      find({ resonance_zones })
        .map((f) => f.id)
        .filter((id) => id.startsWith('resonance'));
    expect(ids([{ ...zone(20, 22), confidence: 0.4 }])).toEqual([]);
    expect(ids([{ ...zone(20, 22), relative_amplitude: 0.05 }])).toEqual([]);
    const low = { ...zone(10, 11), peak_amplitude: 2 };
    expect(ids([low, zone(20, 22), zone(30, 33)])).toEqual(['resonance-21', 'resonance-31.5']);
  });

  it('explains the maximum by a structural mode where no resonance zone does', () => {
    const [below] = find({
      severity: { ...severity, sweep_max_mm_s: 11, sweep_max_rpm: 2306, sweep_max_zone: 'usable' },
      peaks: [peak({}), peak({ rpm: 2306, freq_hz: 38.4, amplitude: 7 })],
      structural_modes: [{ ...base.structural_modes![0], name: 'Frame mode', freq_hz: 38.5 }],
    });
    expect(below).toMatchObject({
      warning: false,
      text:
        `Below operating speed the vibration reaches 11.0${NBSP}mm/s at 2,306${NBSP}rpm (Usable): ` +
        `there Bowl + Scroll 1× meets the structural mode at 38.5${NBSP}Hz (Frame mode).`,
    });
  });

  it('tells what is usually behind the strongest line from the part and the order', () => {
    const cause = (over: Partial<AttributedPeak>) => find({ peaks: [peak(over)] })[0].advice;
    expect(cause({ source_id: 'scroll', harmonic: 2 })).toMatch(/misalignment/);
    expect(cause({ harmonic: 4 })).toMatch(/something loose/);
    expect(cause({ source_id: 'mains', freq_hz: 50 })).toMatch(/electrical supply/);
  });

  it('says when nothing known explains the strongest line', () => {
    const unknown = { peaks: [peak({ source_id: null, harmonic: 0, confidence: 0 })] };
    expect(find(unknown)[0]).toMatchObject({
      text: `The strongest line at operating speed, 4.00${NBSP}mm/s at 53.3${NBSP}Hz, matches no part of this machine.`,
      advice: expect.stringContaining('differential speed'),
    });
    const [bowl, , mains] = base.machine!.components;
    const generic = { ...base.machine!, components: [bowl, mains] };
    expect(find({ ...unknown, machine: generic })[0].advice).toMatch(/generic profile/);
    // A weak match is a guess, and no better than none.
    expect(find({ peaks: [peak({ confidence: 0.3 })] })[0].text).toMatch(/matches no part/);
  });

  it('names the lines that do not follow the speed once they are worth it', () => {
    const line = (kind: StationaryLine['kind'], freq_hz: number, median_amp: number) =>
      ({ ...base.stationary_lines![0], kind, freq_hz, median_amp }) as StationaryLine;
    const found = find({
      stationary_lines: [
        line('electrical', 50, 0.8),
        line('electrical', 100.02, 0.6),
        line('electrical', 150, 0.1),
        line('unexplained', 24.7, 1),
        line('structural', 9.2, 2),
      ],
    });
    expect(texts(found).slice(1)).toEqual([
      `The mains show at 50 and 100${NBSP}Hz, whatever the speed. ` +
        'That comes from the electrical supply, not from the rotation.',
      `A line at 24.7${NBSP}Hz stays whatever the speed, and no part of this machine explains it. ` +
        'Measure once with the machine stopped: what remains comes from outside.',
    ]);
  });

  it('says what a measurement cannot show', () => {
    // At one speed the highest reading is not "below operating speed".
    const atOneSpeed = { is_sweep: false, severity: { ...severity, sweep_max_mm_s: 8 } };
    expect(find(atOneSpeed).map((f) => f.id)).toEqual(['strongest', 'one-speed']);
    expect(find({}, 1.25).at(-1)).toMatchObject({
      id: 'coarse',
      text: expect.stringContaining(`With a value every 1.25${NBSP}Hz`),
      advice: `Measure with a value every 0.5${NBSP}Hz or finer.`,
    });
    expect(find({}, 0.5).map((f) => f.id)).toEqual(['strongest']);
  });

  it('speaks German', () => {
    useSettingsStore.setState({ language: 'de' });
    expect(texts(find({ resonance_zones: [zone(36.7, 40.7)] }))).toEqual([
      `Nicht bei 2.200–2.450${NBSP}U/min verweilen: Dort durchläuft Trommel + Schnecke 1× eine ` +
        `wahrscheinliche Resonanz (36,7–40,7${NBSP}Hz). Die Betriebsdrehzahl liegt 31${NBSP}% darüber.`,
      `Die stärkste Linie bei Betriebsdrehzahl ist Trommel + Schnecke 1×: 4,00${NBSP}mm/s bei 53,3${NBSP}Hz. ` +
        'Meist Unwucht: Ablagerungen, Verschleiß oder ein Schaden. Spülen Sie die Maschine und ' +
        'messen Sie erneut; was bleibt, ist keine Ablagerung.',
    ]);
  });
});
