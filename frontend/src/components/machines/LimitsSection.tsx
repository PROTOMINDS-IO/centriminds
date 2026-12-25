// The vibration limits of the machine, against which all of its measurements
// are rated that have none of their own.
import type { MachineProfileData, VibrationLimits } from '../../api/types';
import { useI18n } from '../../i18n';
import { GENERAL_LIMITS, LEVELS } from '../../lib/severity';
import type { Edit } from './draft';
import { NumberCell } from './fields';
import { Labelled, Section } from './parts';

export default function LimitsSection({ draft, edit }: { draft: MachineProfileData; edit: Edit }) {
  const { t, fmt } = useI18n();
  const limits = draft.vibration_limits;

  function set(level: keyof VibrationLimits, value: number | null) {
    const next = { good_below: null, alarm_at: null, shutdown_at: null, ...limits, [level]: value };
    const none = LEVELS.every(({ key }) => next[key] === null);
    // With only some levels there the check says which one is missing.
    edit({ vibration_limits: none ? null : (next as VibrationLimits) });
  }

  return (
    <Section title={t('app.profile.limits')} hint={t('app.profile.limitsHint')}>
      <div className="grid grid-cols-3 gap-3 sm:max-w-md">
        {LEVELS.map(({ key, name }) => (
          <Labelled key={key} label={t(name)}>
            <NumberCell
              optional
              value={limits?.[key]}
              onChange={(value) => set(key, value)}
              placeholder={limits ? undefined : fmt.number(GENERAL_LIMITS[key]!)}
            />
          </Labelled>
        ))}
      </div>
    </Section>
  );
}
