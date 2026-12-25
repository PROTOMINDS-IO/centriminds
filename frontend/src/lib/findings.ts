// What stands out in an analysed measurement, as sentences: a rating past a
// limit, how high the vibration gets below operating speed, the speeds not to
// stay at, the strongest line at operating speed with what is usually behind
// it, and the lines that do not follow the speed. These are rules of thumb
// over the analysis's results: they say where to look first, and leave the
// judgement to the reader.
import type {
  AttributedPeak,
  DecanterSeverity,
  LineMember,
  OrderLine,
  PhysicsResults,
  ResonanceZone,
} from '../api/types';
import type { I18n } from '../i18n';
import { structuralModeName } from './machineName';
import { zoneLabel } from './severity';
import { type Components, isLikelyZone, isWeakMatch, lineLabel, lineOf } from './sources';

export interface Finding {
  id: string;
  /** Something is not as it should be. These come first. */
  warning: boolean;
  text: string;
  /** What is usually behind it, or what to do. */
  advice?: string;
}

/** The sweep's maximum counts from this many times the rated value. */
const HIGHER = 1.2;
/** The most resonances named, the highest first. */
const MAX_RESONANCES = 2;
/** The usual least distance of an operating speed from a resonance. */
const MIN_DISTANCE = 0.1;
/** A peak this close to a structural mode (share of its frequency) is at it. */
const AT_MODE = 0.05;
/** Speed-independent lines count from this share of the rated value. */
const NOTABLE = 0.1;
/** With more than this between the spectrum lines (Hz), neighbouring orders
 *  blur and the search for resonances misses some. */
const FINE_STEP_HZ = 0.5;

const NBSP = '\u00a0';

interface Measurement {
  physics: PhysicsResults;
  severity: DecanterSeverity;
  components: Components;
  i18n: I18n;
}

export function findings(physics: PhysicsResults, freqStepHz: number, i18n: I18n): Finding[] {
  const { severity, machine } = physics;
  if (!severity) return [];
  const m: Measurement = { physics, severity, components: machine?.components ?? [], i18n };
  const zones = (physics.resonance_zones ?? [])
    .filter(isLikelyZone)
    .sort((a, b) => b.peak_amplitude - a.peak_amplitude)
    .slice(0, MAX_RESONANCES);
  const isSweep = physics.is_sweep !== false;
  return [
    pastLimit(m),
    isSweep ? belowOperatingSpeed(m, zones) : null,
    ...zones.map((zone) => resonance(m, zone)),
    strongestLine(m),
    speedIndependent(m, 'electrical', 'mains'),
    speedIndependent(m, 'unexplained', 'unexplained'),
    isSweep ? null : oneSpeed(m),
    freqStepHz > 1.01 * FINE_STEP_HZ ? coarseSpectra(m, freqStepHz) : null,
  ]
    .filter((f) => f !== null)
    .sort((a, b) => Number(b.warning) - Number(a.warning));
}

function pastLimit({ severity: s, i18n: { t, fmt } }: Measurement): Finding | null {
  if (s.zone !== 'alarm' && s.zone !== 'shutdown') return null;
  const limit = fmt.mmS(s.zone === 'alarm' ? s.alarm_at : s.shutdown_at);
  return {
    id: 'rating',
    warning: true,
    text: t(`findings.${s.zone}`, { limit }),
    advice: t(`findings.${s.zone}Advice`),
  };
}

function belowOperatingSpeed(m: Measurement, zones: ResonanceZone[]): Finding | null {
  const { physics, severity: s, components, i18n } = m;
  const { t, fmt } = i18n;
  if (s.sweep_max_mm_s < HIGHER * s.velocity_mm_s) return null;
  const warning = s.sweep_max_zone === 'alarm' || s.sweep_max_zone === 'shutdown';
  const reading = {
    value: fmt.mmS(s.sweep_max_mm_s),
    rpm: fmt.rpm(s.sweep_max_rpm),
    zone: zoneLabel(s.sweep_max_zone, t),
  };
  const peak = strongestAt(m, s.sweep_max_rpm);
  if (peak && zones.some((z) => peak.freq_hz >= z.lo_hz && peak.freq_hz <= z.hi_hz)) {
    // The resonance has a finding of its own, which says what to do.
    return { id: 'below', warning, text: t('findings.below', reading) };
  }
  const line = peak && !isWeakMatch(peak) ? lineOf(peak, physics.order_lines) : null;
  const mode = physics.structural_modes?.find(
    ({ freq_hz: hz }) => peak && Math.abs(peak.freq_hz - hz) <= AT_MODE * hz,
  );
  return {
    id: 'below',
    warning,
    text:
      line && mode
        ? t('findings.belowAtMode', {
            ...reading,
            line: lineLabel(line, components, i18n),
            frequency: fmt.hz(mode.freq_hz),
            mode: structuralModeName(mode.name, i18n),
          })
        : t('findings.below', reading),
    advice: warning ? t('findings.belowAdvice') : undefined,
  };
}

/** A likely resonance: the speeds at which the line that swells most passes
 *  it, and how far the operating speed is from them. */
function resonance(m: Measurement, zone: ResonanceZone): Finding | null {
  const { physics, severity, components, i18n } = m;
  const { t, fmt } = i18n;
  const swell = zone.evidence.reduce((a, b) => (b.amplitude > a.amplitude ? b : a));
  const line = physics.order_lines?.find((l) => l.id === swell.line_id);
  const speeds = line && speedsWithin(line, zone, swell.rpm);
  if (!speeds) return null;

  const { from, to } = speeds;
  const id = `resonance-${zone.center_hz}`;
  const about = {
    line: lineLabel(line, components, i18n),
    speeds: fmt.rpmRange(Math.floor(from / 10) * 10, Math.ceil(to / 10) * 10),
    range: [
      `${fmt.number(zone.lo_hz, 1)}–${fmt.number(zone.hi_hz, 1)}${NBSP}Hz`,
      ...zone.modes.map((name) => structuralModeName(name, i18n)),
    ].join(', '),
  };
  const rpm = severity.operating_rpm;
  if (rpm >= from && rpm <= to) {
    return {
      id,
      warning: true,
      text: t('findings.atResonance', about),
      advice: t('findings.atResonanceAdvice'),
    };
  }
  const distance = rpm > to ? (rpm - to) / to : (from - rpm) / from;
  const percent = fmt.percent(Math.max(0.01, distance));
  if (distance < MIN_DISTANCE) {
    return {
      id,
      warning: true,
      text: t('findings.nearResonance', { ...about, percent }),
      advice: t('findings.nearResonanceAdvice', { percent: fmt.percent(MIN_DISTANCE) }),
    };
  }
  // Rated at the top of the sweep, the operating speed can only lie above.
  return {
    id,
    warning: false,
    text: t('findings.resonance', about),
    advice: t('findings.resonanceAdvice', { percent }),
  };
}

function strongestLine(m: Measurement): Finding | null {
  const { physics, severity, components, i18n } = m;
  const { t, fmt } = i18n;
  const peak = strongestAt(m, severity.operating_rpm);
  if (!peak) return null;
  const reading = { value: fmt.mmS(peak.amplitude), frequency: fmt.hz(peak.freq_hz) };
  const line = isWeakMatch(peak) ? null : lineOf(peak, physics.order_lines);
  if (!peak.source_id || !line) {
    const rotating = components.filter((c) => c.kind !== 'electrical');
    return {
      id: 'strongest',
      warning: false,
      text: t('findings.unknown', reading),
      advice: t(rotating.length > 1 ? 'findings.unknownAdvice' : 'findings.unknownGeneric'),
    };
  }
  const matched = { component: peak.source_id, order: peak.harmonic };
  return {
    id: 'strongest',
    warning: false,
    text: t('findings.strongest', { ...reading, line: lineLabel(line, components, i18n) }),
    advice: usualCause(matched, line.members, components, i18n),
  };
}

/** What is usually behind a strong line, by the kind of part and the order
 *  that vibrates: one of the line's `members`. */
export function usualCause(
  { component, order }: LineMember,
  members: LineMember[],
  components: Components,
  { t }: I18n,
): string | undefined {
  switch (components.find((c) => c.key === component)?.kind) {
    case 'belt':
      return t('findings.causes.belt');
    case 'gear_mesh':
      return t('findings.causes.gearMesh');
    case 'electrical':
      return t('findings.causes.electrical');
    case 'shaft': {
      if (order > 2) return t('findings.causes.higher');
      if (order === 2) return t('findings.causes.second');
      // The profile's first rotating part is the bowl.
      const rotor = components.find((c) => c.kind !== 'electrical')?.key;
      return members.some((m) => m.component === rotor)
        ? t('findings.causes.rotor')
        : t('findings.causes.shaft');
    }
    default:
      return undefined;
  }
}

function speedIndependent(
  { physics, severity, i18n: { t, fmt } }: Measurement,
  kind: 'electrical' | 'unexplained',
  id: 'mains' | 'unexplained',
): Finding | null {
  const lines = (physics.stationary_lines ?? []).filter(
    (s) => s.kind === kind && s.median_amp >= NOTABLE * severity.velocity_mm_s,
  );
  if (lines.length === 0) return null;
  const frequencies = lines.map((s) => fmt.number(Number(s.freq_hz.toFixed(1))));
  return {
    id,
    warning: false,
    text: t(`findings.${id}`, {
      count: lines.length,
      frequencies: `${fmt.list(frequencies)}${NBSP}Hz`,
    }),
    advice: t(`findings.${id}Advice`),
  };
}

function oneSpeed({ i18n: { t } }: Measurement): Finding {
  return {
    id: 'one-speed',
    warning: false,
    text: t('findings.oneSpeed'),
    advice: t('findings.oneSpeedAdvice'),
  };
}

function coarseSpectra({ i18n: { t, fmt } }: Measurement, stepHz: number): Finding {
  const step = (hz: number) => ({ step: `${fmt.number(hz)}${NBSP}Hz` });
  return {
    id: 'coarse',
    warning: false,
    text: t('findings.coarse', step(stepHz)),
    advice: t('findings.coarseAdvice', step(FINE_STEP_HZ)),
  };
}

/** The strongest peak at a speed. */
function strongestAt({ physics }: Measurement, rpm: number): AttributedPeak | null {
  let best: AttributedPeak | null = null;
  for (const p of physics.peaks) {
    if (Math.abs(p.rpm - rpm) < 0.5 && p.amplitude > (best?.amplitude ?? 0)) best = p;
  }
  return best;
}

/** The speeds around `rpm` at which a line lies in a zone; null for a line
 *  that never leaves it. */
function speedsWithin(line: OrderLine, zone: ResonanceZone, rpm: number) {
  const { rpm: speeds, freq_hz: freq } = line;
  const start = speeds[0];
  const end = speeds[speeds.length - 1];
  let from = start;
  let to = end;
  for (const edge of [zone.lo_hz, zone.hi_hz]) {
    for (let i = 1; i < speeds.length; i++) {
      const a = freq[i - 1] - edge;
      const b = freq[i] - edge;
      if (a === b || a * b > 0) continue;
      const crossing = speeds[i - 1] + ((speeds[i] - speeds[i - 1]) * a) / (a - b);
      if (crossing <= rpm) from = Math.max(from, crossing);
      else to = Math.min(to, crossing);
    }
  }
  return from === start && to === end ? null : { from, to };
}
