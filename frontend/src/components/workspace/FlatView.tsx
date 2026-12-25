// What the workspace shows where the browser cannot draw in 3D (lib/webgl.ts):
// the report's map of the same spectra, seen from above, and why.
import type { ReactNode } from 'react';

import type { PhysicsResults, SpectrogramRead } from '../../api/types';
import { useI18n } from '../../i18n';
import { useUIStore } from '../../store/uiStore';
import SpectrumMap from '../report/SpectrumMap';
import type { Insets } from '../waterfall/framing';

export default function FlatView({
  spectrogram,
  physics,
  freqMax,
  insets,
  children,
}: {
  spectrogram: SpectrogramRead;
  physics: PhysicsResults | undefined;
  /** Top of the frequency axis. */
  freqMax: number;
  insets: Insets;
  /** Said under the map. */
  children: ReactNode;
}) {
  const { t } = useI18n();
  const slice = useUIStore((s) => s.showSlice);
  const toggleSlice = useUIStore((s) => s.toggleSlice);
  return (
    <div
      className="h-full overflow-y-auto transition-[padding] duration-250 ease-smooth"
      style={{
        paddingLeft: insets.left,
        paddingRight: insets.right,
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
      }}
    >
      <div className="mx-auto max-w-3xl space-y-3 p-4 text-xs text-ink-300">
        <p>{t('workspace.flat.why')}</p>
        <div
          data-theme="light"
          className="overflow-x-auto rounded-xl bg-ink-800 p-5 text-ink-100 shadow-card"
        >
          <div className="min-w-[36rem]">
            <SpectrumMap spectrogram={spectrogram} physics={physics} freqMax={freqMax} />
          </div>
        </div>
        {children}
        {!slice && (
          <button type="button" onClick={toggleSlice} className="link">
            {t('workspace.view.slice')}
          </button>
        )}
      </div>
    </div>
  );
}
