// The zones of the rating, and the limits between them. One place for the
// colours so the badge, the trend chart, the 3D view and the project list
// always agree; the labels live in the dictionaries (i18n: zones.*). Colours
// are the fixed status palette (good / warning / serious / critical), the
// same in both themes, and always ship next to a text label.
import type { SeverityZone, VibrationLimits } from '../api/types';
import type { I18n } from '../i18n';

export interface ZoneStyle {
  /** Status colour for dots, bars and planes. */
  hex: string;
  /** Tailwind classes for a tinted pill; the text tone follows the theme. */
  pill: string;
}

export const ZONES: Record<SeverityZone, ZoneStyle> = {
  good: {
    hex: '#0ca30c',
    pill: 'bg-zone-good/15 text-zone-good-text ring-1 ring-zone-good/40',
  },
  usable: {
    hex: '#fab219',
    pill: 'bg-zone-usable/15 text-zone-usable-text ring-1 ring-zone-usable/40',
  },
  alarm: {
    hex: '#ec835a',
    pill: 'bg-zone-alarm/15 text-zone-alarm-text ring-1 ring-zone-alarm/40',
  },
  shutdown: {
    hex: '#d03b3b',
    pill: 'bg-zone-shutdown/20 text-zone-shutdown-text ring-1 ring-zone-shutdown/50',
  },
};

/** Best to worst; the index is the zone's rank. */
export const ZONE_ORDER: SeverityZone[] = ['good', 'usable', 'alarm', 'shutdown'];

export const zoneLabel = (zone: SeverityZone, t: I18n['t']) => t(`zones.${zone}`);

/** What a machine is rated against until its own limits are entered. The
 *  backend's (analysis/decanter_severity.py), where their source is named. */
export const GENERAL_LIMITS: VibrationLimits = {
  good_below: 4.5,
  alarm_at: 9.3,
  shutdown_at: 14.7,
};

/** The levels of a set of limits, lowest first, and what they are called. */
export const LEVELS = [
  { key: 'good_below', name: 'workspace.condition.goodBelow' },
  { key: 'alarm_at', name: 'zones.alarm' },
  { key: 'shutdown_at', name: 'zones.shutdown' },
] as const;

/** Where "good" ends: where it says, or else at half the alarm level. */
export const goodLimit = (limits: VibrationLimits) => limits.good_below ?? limits.alarm_at / 2;
