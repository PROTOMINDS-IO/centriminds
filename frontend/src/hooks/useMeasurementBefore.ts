import type { Project } from '../api/types';
import { measurementBefore } from '../lib/measurement';
import { useRatedProjects } from './useRatedProjects';

/** The measurement of the same machine and point that this one follows, with
 *  its rating up to date. `isPending` until it is, or there is none. */
export function useMeasurementBefore(project: Project | undefined) {
  const pick = (all: Project[]) => {
    const before = project && measurementBefore(project, all);
    return before ? [before] : [];
  };
  const projects = useRatedProjects(pick);
  const [before] = pick(projects.data ?? []);
  return {
    before,
    isPending: projects.isLoading || (before !== undefined && projects.isPending(before)),
  };
}
