// Saving a machine profile as a file, and naming copies.
import type { MachineProfileData } from '../../api/types';
import { download } from '../../lib/download';

/** Downloads the profile as `<name>.json`: the document the import reads. */
export function downloadProfile(data: MachineProfileData) {
  const text = `${JSON.stringify(data, null, 2)}\n`;
  download(new Blob([text], { type: 'application/json' }), data.name, 'json');
}

/** A copy of a profile under a new name (match patterns left out, so the
 *  copy does not compete with the original for uploads). */
export function copyOf(data: MachineProfileData, name: string): MachineProfileData {
  return { ...structuredClone(data), name: name.slice(0, 80), match_patterns: [] };
}
