import { useEffect, useRef } from 'react';

import { ApiError } from '../api/client';
import { useAnalyzeProject, useLatestPhysics, useProject } from './queries';

/**
 * A project and its latest analysis, kept up to date. The analysis is
 * deterministic and quick, so it runs by itself whenever the latest run is not
 * of the project's current inputs: a run from an older version, or a change to
 * the machine profile, its parameters or the vibration limits. Once per set of
 * inputs, so a failing analysis is not retried in a loop: `reanalyse` does.
 */
export function useAnalysedProject(projectId: number) {
  const projectQ = useProject(projectId);
  const physicsQ = useLatestPhysics(projectId);
  const analyzeM = useAnalyzeProject(projectId);

  const run = physicsQ.data;
  const inputs = projectQ.data?.analysis_inputs_hash;
  const current = inputs !== undefined && run?.params?.inputs_hash === inputs;
  const autoRan = useRef<string | null>(null);
  useEffect(() => {
    if (!physicsQ.isSuccess || !inputs || current || analyzeM.isPending) return;
    const key = `${projectId}:${inputs}`;
    if (autoRan.current === key) return;
    autoRan.current = key;
    analyzeM.mutate({});
  }, [physicsQ.isSuccess, inputs, current, analyzeM, projectId]);

  return {
    project: projectQ.data,
    /** No such project, or another account's. */
    notFound:
      Number.isNaN(projectId) ||
      (projectQ.error instanceof ApiError && projectQ.error.status === 404),
    /** The latest results, also while they are out of date. */
    physics: run?.results,
    /** Whether they are of the project as it is now. */
    current,
    isAnalyzing: analyzeM.isPending || physicsQ.isLoading,
    analyzeError: analyzeM.error,
    reanalyse: () => analyzeM.mutate({}),
  };
}
