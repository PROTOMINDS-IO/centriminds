// Numbers as the 3D scene writes them, in the locale's notation.
import type { I18n } from '../../i18n';

const NBSP = '\u00a0';

/** Up to three significant digits in the locale's notation (axis ticks, levels). */
export function tickText(v: number, fmt: I18n['fmt']): string {
  const r = Number(v.toPrecision(3));
  // fmt.number stops at two decimals, which would turn 0.004 into 0.
  return r !== 0 && Math.abs(r) < 0.01 ? fmt.number(r, 3) : fmt.number(r);
}

/** A frequency with the decimals it has (up to two): "50 Hz", "9.19 Hz". */
export function hzText(v: number, fmt: I18n['fmt']): string {
  return `${fmt.number(v)}${NBSP}Hz`;
}
