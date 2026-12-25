// What has changed between two measurements of one machine: every line at
// operating speed side by side, and the changes that matter as sentences. They
// compare what was measured at the same place and in the same direction; the
// rest is for the reader to judge.
import type { Condition, LineMember, ProjectSeverity } from '../api/types';
import type { I18n } from '../i18n';
import { type Finding, usualCause } from './findings';
import { zoneLabel } from './severity';
import { lineLabel, membersOf } from './sources';

/** A change counts as significant from this share of the alarm level.
 *  ISO 20816 takes a quarter of the boundary between its zones B and C, up to
 *  which a machine may run without a limit in time. */
const SIGNIFICANT = 0.25;
/** Less than this share of the earlier value is no change worth a word. */
const NOTABLE = 0.1;
/** The highest value over all speeds has grown more than the one at operating
 *  speed from this ratio of the two rises. */
const GROWN_MORE = 1.25;
/** A line is named from this share of the change (of the squared velocities,
 *  which add up to the overall one). */
const MAIN_PART = 0.25;
/** Two measurements were taken alike up to this difference in the operating
 *  speed, or in how far the spectra reach. */
const ALIKE = 0.05;
/** Unexplained peaks this close together (share of the frequency) are one. */
const SAME_FREQUENCY = 0.02;

export interface LineChange {
  /** The part orders on it; none for a peak that no part explains. */
  members: LineMember[];
  freq_hz: number;
  /** In mm/s; null where a stronger line hides it, or where there is no peak. */
  before: number | null;
  after: number | null;
}

/** The lines at operating speed in both measurements, the highest first. */
export function lineChanges(before: Condition, after: Condition): LineChange[] {
  // How many orders share a line depends on the resolution: the first counts.
  const first = (lineId: string) => lineId.split('+')[0];
  const earlier = new Map(before.operating.lines.map((l) => [first(l.id), l.amplitude]));
  const rows: LineChange[] = after.operating.lines.map((l) => ({
    members: membersOf(l.id),
    freq_hz: l.freq_hz,
    before: earlier.get(first(l.id)) ?? null,
    after: l.amplitude,
  }));

  let peaks = before.operating.unexplained;
  for (const { freq_hz, amplitude } of after.operating.unexplained) {
    const distance = (p: { freq_hz: number }) => Math.abs(p.freq_hz - freq_hz) / freq_hz;
    const [same] = peaks
      .filter((p) => distance(p) <= SAME_FREQUENCY)
      .sort((a, b) => distance(a) - distance(b));
    peaks = peaks.filter((p) => p !== same);
    rows.push({ members: [], freq_hz, before: same?.amplitude ?? null, after: amplitude });
  }
  for (const { freq_hz, amplitude } of peaks) {
    rows.push({ members: [], freq_hz, before: amplitude, after: null });
  }

  const height = (row: LineChange) => Math.max(row.before ?? 0, row.after ?? 0);
  return rows.sort((a, b) => height(b) - height(a));
}

const warningsFirst = (findings: (Finding | null)[]) =>
  findings.filter((f) => f !== null).sort((a, b) => Number(b.warning) - Number(a.warning));

/** What has changed, warnings first. */
export function changes(before: Condition, after: Condition, i18n: I18n): Finding[] {
  return warningsFirst([
    ratedChange(before.severity, after.severity, i18n),
    highestChange(before.severity, after.severity, i18n),
    mostChanged(before, after, i18n),
    ...notAlike(before.severity, after.severity, i18n),
  ]);
}

/** Of that, what the two ratings alone can tell. */
export function ratingChanges(
  before: ProjectSeverity,
  after: ProjectSeverity,
  i18n: I18n,
): Finding[] {
  return warningsFirst([ratedChange(before, after, i18n), highestChange(before, after, i18n)]);
}

/** How the vibration at operating speed has changed. */
function ratedChange(before: ProjectSeverity, after: ProjectSeverity, i18n: I18n): Finding {
  const { t, fmt } = i18n;
  const [from, to] = [before.velocity_mm_s, after.velocity_mm_s];
  const zone = (s: ProjectSeverity) =>
    before.zone === after.zone ? '' : ` (${zoneLabel(s.zone, t)})`;
  const values = {
    percent: fmt.percent(Math.abs(to / from - 1)),
    before: fmt.mmS(from) + zone(before),
    after: fmt.mmS(to) + zone(after),
  };
  if (Math.abs(to - from) < NOTABLE * from) {
    return { id: 'rated', warning: false, text: t('history.changes.steady', values) };
  }
  const limit = { limit: fmt.mmS(SIGNIFICANT * after.alarm_at) };
  const significant = isSignificant(from, to, after);
  const rise = to > from;
  return {
    id: 'rated',
    warning: rise && significant,
    text: t(rise ? 'history.changes.risen' : 'history.changes.fallen', values),
    advice: t(
      !significant
        ? 'history.changes.insignificant'
        : rise
          ? 'history.changes.significantRise'
          : 'history.changes.significantFall',
      limit,
    ),
  };
}

const isSignificant = (from: number, to: number, { alarm_at }: ProjectSeverity) =>
  Math.abs(to - from) >= SIGNIFICANT * alarm_at;

/** How the highest vibration over all speeds has changed, where that is not
 *  the one at operating speed. */
function highestChange(
  before: ProjectSeverity,
  after: ProjectSeverity,
  { t, fmt }: I18n,
): Finding | null {
  const [from, to] = [before.sweep_max_mm_s, after.sweep_max_mm_s];
  const elsewhere = [before, after].some((s) => s.sweep_max_mm_s > (1 + NOTABLE) * s.velocity_mm_s);
  if (!elsewhere || Math.abs(to - from) < NOTABLE * from) return null;
  const values = {
    percent: fmt.percent(Math.abs(to / from - 1)),
    before: fmt.mmS(from),
    after: fmt.mmS(to),
    rpm: fmt.rpm(after.sweep_max_rpm),
  };
  if (to < from) {
    return { id: 'highest', warning: false, text: t('history.changes.highestFallen', values) };
  }
  const significant = isSignificant(from, to, after);
  // What excites the machine shows at every speed. What grows at one of them
  // alone is how the machine answers there.
  const grownMore = to / from >= (GROWN_MORE * after.velocity_mm_s) / before.velocity_mm_s;
  let advice: string | undefined;
  if (significant && grownMore) {
    advice = t('history.changes.support');
  } else if (significant && !isSignificant(before.velocity_mm_s, after.velocity_mm_s, after)) {
    // Else the change at operating speed has said so.
    advice = t('history.changes.significantRise', { limit: fmt.mmS(SIGNIFICANT * after.alarm_at) });
  }
  return {
    id: 'highest',
    warning: significant,
    text: t('history.changes.highestRisen', values),
    advice,
  };
}

/** The line that has most of the change at operating speed. */
function mostChanged(before: Condition, after: Condition, i18n: I18n): Finding | null {
  const { t, fmt } = i18n;
  const [from, to] = [before.severity.velocity_mm_s, after.severity.velocity_mm_s];
  if (Math.abs(to - from) < NOTABLE * from) return null;
  const change = to ** 2 - from ** 2;
  // The export's lines can be peak values; the overall velocity never is.
  const scale = after.severity.amplitude_scale === 'peak' ? 0.5 : 1;
  const share = (row: LineChange) => {
    // Of a hidden line nobody knows; no peak is as good as nothing.
    if (row.members.length > 0 && (row.before === null || row.after === null)) return 0;
    return (scale * ((row.after ?? 0) ** 2 - (row.before ?? 0) ** 2)) / change;
  };
  const rows = lineChanges(before, after);
  if (rows.length === 0) return null;
  const main = rows.reduce((best, row) => (share(row) > share(best) ? row : best));
  if (share(main) < MAIN_PART) return null;
  const { members, freq_hz } = main;
  const height = (mmS: number | null) =>
    mmS === null ? t('history.changes.noPeak') : fmt.mmS(mmS);
  return {
    id: 'line',
    warning: false,
    text: t('history.changes.line', {
      line:
        members.length > 0
          ? lineLabel(main, after.components, i18n)
          : t('history.changes.unexplained'),
      frequency: fmt.hz(freq_hz),
      before: height(main.before),
      after: height(main.after),
    }),
    advice:
      to > from && members.length > 0
        ? usualCause(members[0], members, after.components, i18n)
        : undefined,
  };
}

/** What makes the two hard to compare. */
function notAlike(
  before: ProjectSeverity,
  after: ProjectSeverity,
  { t, fmt }: I18n,
): (Finding | null)[] {
  const alike = (a: number, b: number) => Math.abs(a - b) <= ALIKE * Math.max(a, b);
  return [
    alike(before.operating_rpm, after.operating_rpm)
      ? null
      : {
          id: 'speeds',
          warning: false,
          text: t('history.changes.speeds', {
            before: fmt.rpm(before.operating_rpm),
            after: fmt.rpm(after.operating_rpm),
          }),
          advice: t('history.changes.speedsAdvice'),
        },
    alike(before.band_hi_hz, after.band_hi_hz)
      ? null
      : {
          id: 'bands',
          warning: false,
          text: t('history.changes.bands', {
            before: fmt.hz(before.band_hi_hz, 0),
            after: fmt.hz(after.band_hi_hz, 0),
          }),
          advice: t('history.changes.bandsAdvice'),
        },
  ];
}
