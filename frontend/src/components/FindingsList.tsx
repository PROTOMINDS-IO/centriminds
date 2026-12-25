import { useI18n } from '../i18n';
import type { Finding } from '../lib/findings';
import { WarningIcon } from './ui/icons';

/** What stands out in a measurement (lib/findings.ts), warnings first. */
export default function FindingsList({ findings }: { findings: Finding[] }) {
  const { t } = useI18n();
  return (
    <ul className="space-y-2.5 text-xs leading-relaxed">
      {findings.map((f) => (
        <li key={f.id} className="grid grid-cols-[14px_1fr] gap-x-2">
          {f.warning ? (
            <WarningIcon className="mt-[3px] text-zone-alarm-text" />
          ) : (
            <span aria-hidden className="mx-auto mt-[7px] h-1.5 w-1.5 rounded-full bg-ink-400" />
          )}
          <div>
            <p className="text-ink-100">
              {f.warning && <span className="sr-only">{t('findings.attention')} </span>}
              {f.text}
            </p>
            {f.advice && <p className="text-ink-300">{f.advice}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
