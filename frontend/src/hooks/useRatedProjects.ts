import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import type { Project } from '../api/types';
import { useCondition, useProjects } from './queries';

const everyOne = (projects: Project[]) => projects;

/** A project with what its analysis depends on. */
const inputs = (p: Project) => `${p.id}:${p.analysis_inputs_hash}`;

/**
 * The projects, with the ratings of those that `pick` picks brought up to
 * date. A change to a machine profile, or a new version of the analysis, leaves
 * ratings behind: while a page that shows them is open, they are worked out
 * again, one after the other so that the server has room for other things.
 */
export function useRatedProjects(pick: (projects: Project[]) => Project[] = everyOne) {
  const qc = useQueryClient();
  const projects = useProjects();
  /** What cannot be rated as it is now, not to ask for it over and over. */
  const [failed, setFailed] = useState<string[]>([]);
  const isPending = (p: Project) => !p.severity_current && !failed.includes(inputs(p));

  const next = pick(projects.data ?? []).find(isPending);
  const { data: condition, isError } = useCondition(next);
  if (next && isError) setFailed([...failed, inputs(next)]);
  useEffect(() => {
    if (!next || !condition) return;
    const { trend_rpm: _rpm, trend_mm_s: _mmS, ...severity } = condition.severity;
    qc.setQueryData<Project[]>(['projects'], (list) =>
      list?.map((p) => (p.id === next.id ? { ...p, severity, severity_current: true } : p)),
    );
  }, [qc, next, condition]);

  const data = useMemo(
    () =>
      projects.data?.map((p) =>
        !p.severity_current && failed.includes(inputs(p)) ? { ...p, severity: null } : p,
      ),
    [projects.data, failed],
  );
  return {
    ...projects,
    /** Without a rating: what has none yet, and what cannot be rated. */
    data,
    /** Whether a project's rating is still to come, or to be renewed. */
    isPending,
  };
}
