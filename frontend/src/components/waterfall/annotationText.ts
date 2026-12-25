import type { AnnotationRead, UserAnnotationType } from '../../api/types';
import type { I18n } from '../../i18n';
import { sourceLabel, type Components } from '../../lib/sources';
import { hzText } from './labels';

/** What a user's annotation is called: its label, else its type. */
export function annotationName(a: AnnotationRead, { t }: I18n): string {
  return a.label || t(`workspace.annotations.types.${a.annotation_type as UserAnnotationType}`);
}

/** Where it is: a frequency, a speed, both, or an order. */
export function annotationPlace(a: AnnotationRead, components: Components, i18n: I18n): string {
  const { t, fmt } = i18n;
  switch (a.annotation_type) {
    case 'frequency_line':
      return a.freq_hz != null ? hzText(a.freq_hz, fmt) : '';
    case 'speed_line':
      return a.rpm != null ? fmt.rpm(a.rpm) : '';
    case 'band':
      return a.freq_hz != null && a.freq_hz_end != null
        ? `${fmt.number(a.freq_hz, 1)}–${fmt.number(a.freq_hz_end, 1)}\u00a0Hz`
        : '';
    case 'note':
      return a.freq_hz != null && a.rpm != null
        ? `${hzText(a.freq_hz, fmt)} · ${fmt.rpm(a.rpm)}`
        : '';
    case 'order_line': {
      const order = t('workspace.sources.harmonic', {
        order: fmt.number(Number(a.payload.order)),
      });
      return a.payload.component
        ? `${sourceLabel(a.payload.component, components, i18n)} ${order}`
        : t('workspace.annotations.ofSpeed', { order });
    }
    default:
      return '';
  }
}
