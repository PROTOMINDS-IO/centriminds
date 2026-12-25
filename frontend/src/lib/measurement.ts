// The facts of a measurement: its file, when it was taken and where on the
// machine. Measurements of one machine compare by them.
import type { Project } from '../api/types';
import type { I18n } from '../i18n';
import { projectMachine, SENSOR_DIRECTIONS } from './machineName';

/** The file a measurement came in: the name at the end of the export's #Path
 *  header (a full path, split on / and \), else the one it was uploaded as. */
export function sourceFile(project: Project): string {
  const path = project.odx_header_path ?? project.odx_filename;
  return path.split(/[\\/]/).filter(Boolean).pop() ?? project.odx_filename;
}

/** When it was measured; without a date, when it was uploaded. */
export const measuredAt = (project: Project) => project.measured_at ?? project.created_at;

/** The day as a date field holds it ("2026-03-03"), in local time. */
export function dayOf(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Oldest first. */
export const byDate = (a: Project, b: Project) =>
  Date.parse(measuredAt(a)) - Date.parse(measuredAt(b)) || a.id - b.id;

/** The few words that tell two measurements apart: their dates, with the time
 *  if they are of one day, else their names. */
export function tellApart(a: Project, b: Project, { fmt }: I18n): [string, string] {
  for (const label of [fmt.date, fmt.dateTime]) {
    const [first, second] = [label(measuredAt(a)), label(measuredAt(b))];
    if (first !== second) return [first, second];
  }
  return [a.name, b.name];
}

/** Whether two were measured at the same place on the machine and in the same
 *  direction. Only such measurements compare. */
export function samePoint(a: Project, b: Project): boolean {
  const point = ({ measurement_metadata: m }: Project) =>
    `${m?.sensor_location?.trim().toLowerCase() ?? ''}|${m?.sensor_direction ?? ''}`;
  return point(a) === point(b);
}

/** One measurement for each place a machine was measured at: its latest. */
export const measuringPoints = (measurements: Project[]) =>
  [...measurements]
    .sort((a, b) => byDate(b, a))
    .filter((p, i, all) => all.findIndex((other) => samePoint(p, other)) === i);

/** "Main bearing, horizontal"; empty when nobody has said. */
export function pointName({ measurement_metadata: meta }: Project, { t, locale }: I18n): string {
  const direction = SENSOR_DIRECTIONS.find((d) => d === meta?.sensor_direction);
  const names = [
    meta?.sensor_location?.trim(),
    direction && t(`workspace.machine.directions.${direction}`),
  ].filter((name) => name);
  // The direction reads on in a sentence that the place has begun.
  if (names.length > 1) names[1] = names[1]!.toLocaleLowerCase(locale);
  return names.join(', ');
}

/** What a picture of a measurement is of, in one line: the machine, the place
 *  on it and the day. */
export const measurementLine = (project: Project, i18n: I18n): string =>
  [projectMachine(project, i18n), pointName(project, i18n), i18n.fmt.date(measuredAt(project))]
    .filter((part) => part)
    .join(' · ');

/** The last measurement of the same machine before this one, at the same
 *  point. None with the generic profile, which fits any machine. */
export function measurementBefore(project: Project, projects: Project[]): Project | undefined {
  if (project.machine_profile_id === null) return undefined;
  return projects
    .filter(
      (p) =>
        p.machine_profile_id === project.machine_profile_id &&
        samePoint(p, project) &&
        byDate(p, project) < 0,
    )
    .sort(byDate)
    .pop();
}
