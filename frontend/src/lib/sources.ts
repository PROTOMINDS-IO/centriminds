// The components of a machine profile, as the analysis reports them
// (PhysicsResults.machine.components): their names come from the profile
// (lib/machineName.ts) and their colours from their place in it —
// the validated categorical slots of the reference palette, stepped per
// theme, fixed per position (never by rank). Electrical lines (the mains)
// are neutral, and drawn dashed. Markers always carry a text label as well.
import type {
  AnalysedMachine,
  AttributedPeak,
  LineMember,
  OrderLine,
  PhysicsResults,
  ResonanceZone,
} from '../api/types';
import { getI18n, type I18n } from '../i18n';
import { usualName } from './machineName';
import type { ResolvedTheme } from './theme';

type Pair = Record<ResolvedTheme, string>;
export type Components = AnalysedMachine['components'];

const SLOTS: Pair[] = [
  { dark: '#3987e5', light: '#2a78d6' },
  { dark: '#d55181', light: '#e87ba4' },
  { dark: '#d95926', light: '#eb6834' },
  { dark: '#9085e9', light: '#4a3aa7' },
  { dark: '#008300', light: '#008300' },
  { dark: '#199e70', light: '#1baf7a' },
  { dark: '#c98500', light: '#eda100' },
];

const NEUTRAL: Pair = { dark: '#94a3b8', light: '#64748b' };

/** The theme applied to the page right now (for callers without the hook). */
function appliedTheme(): ResolvedTheme {
  return typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-theme') === 'light'
    ? 'light'
    : 'dark';
}

/** Display name of a component (pass useI18n() in components). */
export function sourceLabel(
  id: string | null | undefined,
  components: Components = [],
  i18n: I18n = getI18n(),
): string {
  if (!id) return i18n.t('sources.unattributed');
  const known = components.find((c) => c.key === id);
  if (known) return usualName(known.label, i18n);
  const tidy = id.replace(/_/g, ' ');
  return tidy.charAt(0).toUpperCase() + tidy.slice(1);
}

/** Colour of a component for the given theme (pass useResolvedTheme() in components). */
export function sourceColour(
  id: string | null | undefined,
  components: Components = [],
  theme: ResolvedTheme = appliedTheme(),
): string {
  const index = components.findIndex((c) => c.key === id);
  if (index < 0 || components[index].kind === 'electrical') return NEUTRAL[theme];
  // Position among the mechanical components, so the mains takes no slot.
  const slot = components.slice(0, index).filter((c) => c.kind !== 'electrical').length;
  return SLOTS[slot % SLOTS.length][theme];
}

/** "Bowl + Scroll 1×" when the merged orders share one; "Belt 2× + Belt
 *  flex 1×" when not; at most `max` names, then "+2". */
export function lineLabel(
  line: Pick<OrderLine, 'members'>,
  components: Components = [],
  i18n: I18n = getI18n(),
  max = 3,
): string {
  const order = (m: LineMember) => i18n.t('workspace.sources.harmonic', { order: m.order });
  const shown = line.members.slice(0, max);
  const rest = line.members.length - shown.length;
  const same = line.members.every((m) => m.order === line.members[0].order);
  const names = same
    ? `${shown.map((m) => sourceLabel(m.component, components, i18n)).join(' + ')} ${order(shown[0])}`
    : shown.map((m) => `${sourceLabel(m.component, components, i18n)} ${order(m)}`).join(' + ');
  return rest > 0 ? `${names} +${rest}` : names;
}

/** The component orders of a line from its id ("bowl@1+scroll@1"), as the
 *  analysis names lines (backend analysis/orders.py). */
export function membersOf(lineId: string): LineMember[] {
  return lineId.split('+').map((part) => {
    const at = part.lastIndexOf('@');
    return { component: part.slice(0, at), order: Number(part.slice(at + 1)) };
  });
}

/** Below this match confidence a peak's source is a guess. */
export const WEAK_MATCH = 0.5;

export const isWeakMatch = (peak: AttributedPeak) =>
  !peak.source_id || peak.confidence < WEAK_MATCH;

type NamedLine = Pick<OrderLine, 'id' | 'members'>;

/** The order line a peak lies on: its own component's order, together with
 *  the orders the measurement cannot tell from it. null when it has none. */
export function lineOf(peak: AttributedPeak, lines: OrderLine[] = []): NamedLine | null {
  const { source_id: component, harmonic: order } = peak;
  if (!component) return null;
  return (
    lines.find((l) => l.members.some((m) => m.component === component && m.order === order)) ?? {
      id: `${component}@${order}`,
      members: [{ component, order }],
    }
  );
}

/** Peaks no component explains count as one line up to this distance. */
const SAME_FREQUENCY = 0.05;

/** The highest peak of each line, highest first, with the line it lies on:
 *  one line peaks in every spectrum, which would fill any list of peaks. */
export function strongestLines({
  peaks,
  order_lines: lines,
}: Pick<PhysicsResults, 'peaks' | 'order_lines'>) {
  const out: { peak: AttributedPeak; line: NamedLine | null }[] = [];
  const near = (a: number, b: number) => Math.abs(a - b) <= SAME_FREQUENCY * a;
  for (const peak of [...peaks].sort((a, b) => b.amplitude - a.amplitude)) {
    const line = lineOf(peak, lines);
    const listed = out.some((o) =>
      line ? o.line?.id === line.id : !o.line && near(o.peak.freq_hz, peak.freq_hz),
    );
    if (!listed && peak.amplitude > 0) out.push({ peak, line });
  }
  return out;
}

/** Whether a suggested zone is likely a resonance (≥ 0.6) and matters: its
 *  highest reading has at least 10 % of the strongest line's amplitude. */
export const isLikelyZone = (zone: ResonanceZone) =>
  zone.confidence >= 0.6 && zone.relative_amplitude >= 0.1;
