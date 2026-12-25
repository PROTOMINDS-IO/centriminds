import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, ApiError } from '../api/client';
import type { Condition, Project } from '../api/types';
import * as f from '../components/workspace/fixtures';
import { useRatedProjects } from './useRatedProjects';

const project = (id: number, over: Partial<Project> = {}): Project => ({
  ...f.project,
  id,
  ...over,
});
const outdated = { severity: { ...f.rating, velocity_mm_s: 1 }, severity_current: false };

/** The server's answers to come, by project. */
let answers: Record<number, { resolve: (c: Condition) => void; reject: (e: Error) => void }>;
const condition = (velocity_mm_s: number) => ({
  ...f.condition,
  severity: { ...f.severity, velocity_mm_s },
});

function renderRated(pick?: (projects: Project[]) => Project[]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useRatedProjects(pick), { wrapper });
  return () =>
    result.current.data?.map((p) => [
      p.id,
      p.severity?.velocity_mm_s ?? null,
      result.current.isPending(p) ? 'pending' : '',
    ]);
}

describe('useRatedProjects', () => {
  beforeEach(() => {
    answers = {};
    vi.spyOn(api, 'getCondition').mockImplementation(
      (id) => new Promise((resolve, reject) => (answers[id] = { resolve, reject })),
    );
  });
  afterEach(() => vi.restoreAllMocks());

  it('renews ratings one after the other, and shows the old ones until then', async () => {
    vi.spyOn(api, 'listProjects').mockResolvedValue([
      project(1),
      project(2, outdated),
      project(3, { severity: null, severity_current: false }),
    ]);
    const rated = renderRated();
    await waitFor(() =>
      expect(rated()).toEqual([
        [1, 11.5, ''],
        [2, 1, 'pending'],
        [3, null, 'pending'],
      ]),
    );
    expect(Object.keys(answers)).toEqual(['2']);

    await act(async () => answers[2]!.resolve(condition(2)));
    await waitFor(() => expect(Object.keys(answers)).toEqual(['2', '3']));
    expect(rated()![1]).toEqual([2, 2, '']);

    await act(async () => answers[3]!.resolve(condition(3)));
    await waitFor(() => expect(rated()![2]).toEqual([3, 3, '']));
    expect(api.getCondition).toHaveBeenCalledTimes(2);
  });

  it('drops the old rating of what cannot be rated any more, and goes on', async () => {
    vi.spyOn(api, 'listProjects').mockResolvedValue([project(1, outdated), project(2, outdated)]);
    const rated = renderRated();
    await waitFor(() => expect(answers[1]).toBeDefined());
    await act(async () => answers[1]!.reject(new ApiError(422, 'spectra end below the band')));
    await waitFor(() => expect(answers[2]).toBeDefined());
    expect(rated()).toEqual([
      [1, null, ''],
      [2, 1, 'pending'],
    ]);
    await act(async () => answers[2]!.resolve(condition(2)));
    await waitFor(() => expect(rated()![1]).toEqual([2, 2, '']));
    // Not asked for again and again.
    expect(api.getCondition).toHaveBeenCalledTimes(2);
  });

  it('leaves alone what the page does not show', async () => {
    vi.spyOn(api, 'listProjects').mockResolvedValue([project(1, outdated), project(2, outdated)]);
    renderRated((all) => all.filter((p) => p.id === 2));
    await waitFor(() => expect(answers[2]).toBeDefined());
    await act(async () => answers[2]!.resolve(condition(2)));
    expect(api.getCondition).toHaveBeenCalledExactlyOnceWith(2);
  });
});
