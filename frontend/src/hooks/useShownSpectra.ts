// The spectra the workspace draws. It opens with the frequencies where there
// is something to see (lib/shownRange.ts) and can show all of them, or a range
// the user sets. The server's overview of the whole range is there first; for
// a part of it the same number of lines is asked for again, which are finer
// then, and until they arrive the overview's lines stand in.
import { useMemo } from 'react';

import type { AnnotationRead, FrequencyRange, SpectrogramRead } from '../api/types';
import { shownUpTo } from '../lib/shownRange';
import { useUIStore } from '../store/uiStore';
import { useSpectrogramPreview } from './queries';

export interface ShownSpectra {
  spectrogram: SpectrogramRead | undefined;
  /** The frequencies to draw; null for all of them. */
  range: FrequencyRange | null;
  /** Where the range ends that the workspace opens with; null when it leaves
   *  nothing out. */
  worthShowingUpTo: number | null;
  isLoading: boolean;
  error: unknown;
}

export function useShownSpectra(
  projectId: number,
  annotations: AnnotationRead[] | undefined,
): ShownSpectra {
  const overview = useSpectrogramPreview(projectId);
  const wanted = useUIStore((s) => s.freqRange);

  const worthShowingUpTo = useMemo(
    () => (overview.data ? opensUpTo(overview.data, annotations ?? []) : null),
    [overview.data, annotations],
  );
  const range = useMemo(() => {
    if (wanted === 'all') return null;
    if (wanted === 'auto') {
      return worthShowingUpTo === null ? null : { min: 0, max: worthShowingUpTo };
    }
    return wanted;
  }, [wanted, worthShowingUpTo]);

  const { data } = overview;
  const finer = useSpectrogramPreview(projectId, {
    range,
    enabled: range !== null && data !== undefined && data.bin_count < data.source_bin_count,
  });

  return {
    spectrogram: finer.data ?? data,
    range,
    worthShowingUpTo,
    isLoading: overview.isLoading,
    error: overview.error,
  };
}

/** The end of the range to open with: whatever is worth showing at any speed,
 *  and what the user has marked. */
function opensUpTo(spec: SpectrogramRead, annotations: AnnotationRead[]): number | null {
  const marked = annotations
    .filter((a) => a.author === 'user')
    .map((a) => a.freq_hz_end ?? a.freq_hz ?? 0);
  const top = shownUpTo(spec, Math.max(0, ...spec.ref_speeds), Math.max(0, ...marked));
  return top < (spec.freq_axis.at(-1) ?? 0) ? top : null;
}
