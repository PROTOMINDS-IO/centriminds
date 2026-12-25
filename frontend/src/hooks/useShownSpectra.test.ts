import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AnnotationRead, SpectrogramRead } from '../api/types';
import { coastDown } from '../components/waterfall/testData';
import { useUIStore } from '../store/uiStore';
import { useSpectrogramPreview } from './queries';
import { useShownSpectra } from './useShownSpectra';

vi.mock('./queries', () => ({ useSpectrogramPreview: vi.fn() }));

/** Up to 1000 Hz and 3000 rpm, with nothing to see above 10 Hz. */
const overview: SpectrogramRead = {
  ...coastDown(3, 101),
  freq_axis: Array.from({ length: 101 }, (_, i) => 10 * i),
  source_bin_count: 8001,
};
overview.z_matrix = overview.z_matrix.map((row) => row.map((_, bin) => (bin === 1 ? 5 : 0.01)));
const finer: SpectrogramRead = { ...overview, freq_axis: [0, 25, 50], bin_count: 3 };

function shown({
  annotations = [],
  wanted = 'auto',
  spec = overview,
  loaded = true,
}: {
  annotations?: Partial<AnnotationRead>[];
  wanted?: ReturnType<typeof useUIStore.getState>['freqRange'];
  spec?: SpectrogramRead;
  /** Whether the finer lines are there. */
  loaded?: boolean;
} = {}) {
  useUIStore.setState({ freqRange: wanted });
  const answer = (_id: number, options?: { enabled?: boolean }) => ({
    data: options === undefined ? spec : options.enabled && loaded ? finer : undefined,
    isLoading: false,
    error: null,
  });
  vi.mocked(useSpectrogramPreview).mockImplementation(answer as never);
  return renderHook(() => useShownSpectra(1, annotations as AnnotationRead[])).result.current;
}
const asked = () => vi.mocked(useSpectrogramPreview).mock.lastCall![1]!;

describe('useShownSpectra', () => {
  beforeEach(() => vi.mocked(useSpectrogramPreview).mockReset());

  it('opens with the frequencies where there is something to see, in finer lines', () => {
    const { range, worthShowingUpTo, spectrogram } = shown();
    // Four times the frequency the rotor turns at when it is fastest.
    expect(range).toEqual({ min: 0, max: 200 });
    expect(worthShowingUpTo).toBe(200);
    expect(asked()).toEqual({ range: { min: 0, max: 200 }, enabled: true });
    expect(spectrogram).toBe(finer);
    // Until they are there, those of the whole range.
    expect(shown({ loaded: false }).spectrogram).toBe(overview);
  });

  it('includes what the user has marked', () => {
    const at = (freq_hz: number, over: Partial<AnnotationRead> = {}) =>
      shown({ annotations: [{ author: 'user', freq_hz, ...over }] }).worthShowingUpTo;
    expect(at(380)).toBe(400);
    expect(at(380, { freq_hz_end: 490 })).toBe(500);
    expect(at(380, { author: 'auto_physics' })).toBe(200);
    // Close to the end of the measurement there is no point in cutting it.
    expect(at(900)).toBeNull();
  });

  it('shows all of it, or a range of the user’s, when they say so', () => {
    expect(shown({ wanted: 'all' })).toMatchObject({
      range: null,
      worthShowingUpTo: 200,
      spectrogram: overview,
    });
    expect(asked().enabled).toBe(false);
    const wanted = { min: 100, max: 300 };
    expect(shown({ wanted })).toMatchObject({ range: wanted, spectrogram: finer });
  });

  it('does not ask for finer lines when there are none', () => {
    const spec = { ...overview, source_bin_count: overview.bin_count };
    expect(shown({ spec }).spectrogram).toBe(spec);
    expect(asked().enabled).toBe(false);
  });
});
