import type { DecanterSeverity } from '../api/types';
import { useI18n } from '../i18n';
import { LEVELS } from '../lib/severity';
import { RichText } from './ui/RichText';
import ZoneBadge from './ZoneBadge';

/** The rated vibration velocity with its zone, the limits it is held against,
 *  and whose limits they are. */
export default function Rating({
  severity: s,
  onEnterLimits,
}: {
  severity: DecanterSeverity;
  /** Offered while the general limits count: where to enter the machine's. */
  onEnterLimits?: () => void;
}) {
  const { t, fmt } = useI18n();
  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="text-3xl font-semibold text-ink-50">
            {fmt.number(s.velocity_mm_s, 1)}
            <span className="ml-1 text-sm font-normal text-ink-300">
              {t('workspace.condition.unit')}
            </span>
          </span>
          <ZoneBadge zone={s.zone} />
        </div>
        <p className="mt-1 text-xs text-ink-300">
          <RichText
            text={t('workspace.condition.atOperatingSpeed')}
            parts={{ rpm: <span className="tabular-nums">{fmt.rpm(s.operating_rpm)}</span> }}
          />
        </p>
      </div>

      <dl className="grid grid-cols-3 divide-x divide-edge/10 rounded-lg bg-edge/[0.04] py-2 text-center">
        {LEVELS.map(({ key, name }) => (
          <div key={key}>
            <dt className="text-[10px] tracking-wider text-ink-300 uppercase">{t(name)}</dt>
            <dd className="font-mono text-sm text-ink-100 tabular-nums">{fmt.number(s[key])}</dd>
          </div>
        ))}
      </dl>

      {s.limits_from && (
        <p className="text-[11px] text-ink-300">
          {t(`workspace.condition.limitsFrom.${s.limits_from}`)}
          {s.limits_from === 'general' && onEnterLimits && (
            <>
              {' '}
              <button type="button" onClick={onEnterLimits} className="link">
                {t('workspace.condition.enterLimits')}
              </button>
            </>
          )}
        </p>
      )}
    </div>
  );
}
