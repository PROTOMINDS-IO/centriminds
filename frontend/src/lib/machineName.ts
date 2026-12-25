import type { MachineProfileData, MachineProfileRead, Project } from '../api/types';
import type { I18n, MessageKey } from '../i18n';
import { names } from '../i18n/en/names';

// What a machine and its parts are called. The names are their owner's; the
// app names, in the user's language, what has no owner or a usual name: the
// generic built-in profile, the parts that the app's own templates name,
// sensor directions and rigid-body modes.

const USUAL = new Map(
  Object.entries(names).map(([key, name]) => [name, `names.${key}` as MessageKey]),
);

/** A name from the app's own profiles in the user's language; any other stays
 *  as its owner wrote it. */
export function usualName(name: string, { t }: Pick<I18n, 't'>): string {
  const key = USUAL.get(name);
  return key ? t(key) : name;
}

/** A profile with its usual names in the user's language. Its own name is only
 *  translated in a template, which nobody has named yet. */
export function withUsualNames(
  data: MachineProfileData,
  i18n: Pick<I18n, 't'>,
): MachineProfileData {
  const usual = (name: string) => usualName(name, i18n);
  return {
    ...data,
    machine_type: usual(data.machine_type),
    description: usual(data.description),
    parameters: data.parameters.map((p) => ({ ...p, label: usual(p.label), unit: usual(p.unit) })),
    components: data.components.map((c) => ({ ...c, label: usual(c.label) })),
  };
}

export function profileName(profile: MachineProfileRead, { t }: Pick<I18n, 't'>) {
  return profile.builtin ? t('common.genericMachine') : profile.name;
}

/** The machine a project is analysed as. */
export function projectMachine(project: Project, { t }: Pick<I18n, 't'>) {
  return project.machine_profile_id === null ? t('common.genericMachine') : project.machine_name;
}

/** Sensor directions the backend accepts (ALLOWED_DIRECTIONS in
 *  backend/app/models.py); names in i18n: workspace.machine.directions.*. */
export const SENSOR_DIRECTIONS = ['radial', 'axial', 'vertical', 'horizontal'] as const;
export type SensorDirection = (typeof SENSOR_DIRECTIONS)[number];

const isSensorDirection = (v: string): v is SensorDirection =>
  (SENSOR_DIRECTIONS as readonly string[]).includes(v);

/** A structural mode's name from the machine preset ("Rigid-body mode,
 *  vertical") in the user's language; names it does not know stay as sent. */
export function structuralModeName(name: string, { t, locale }: I18n): string {
  const m = /^rigid-body mode(?:,\s*(\w+))?$/i.exec(name.trim());
  if (!m) return name;
  const kind = t('workspace.modes.rigidBody');
  const direction = m[1]?.toLowerCase();
  if (!direction) return kind;
  if (!isSensorDirection(direction)) return `${kind}, ${m[1]}`;
  return `${kind}, ${t(`workspace.machine.directions.${direction}`).toLocaleLowerCase(locale)}`;
}
