import { useState } from 'react';

/**
 * Local, editable text for a value that also changes from outside (a saved
 * field, a store value). Typing edits the draft; when `value` changes, the
 * draft resets to it. Uses React's "adjust state while rendering" pattern
 * instead of an effect, so there is no extra render with stale text.
 */
export function useSyncedDraft<T>(value: T, toText: (v: T) => string = String) {
  const [draft, setDraft] = useState(() => toText(value));
  const [synced, setSynced] = useState(value);
  if (!Object.is(value, synced)) {
    setSynced(value);
    setDraft(toText(value));
  }
  return [draft, setDraft] as const;
}

/**
 * The same for the values of several fields that are saved as one: as last
 * edited here. Each edit builds on those before it rather than on what is
 * saved, so two of them made before the project refetches do not undo each
 * other. Different values from outside replace them.
 */
export function useSyncedValues<T extends object>(saved: T) {
  const key = JSON.stringify(saved);
  const [values, setValues] = useState(saved);
  const [synced, setSynced] = useState(key);
  if (key !== synced) {
    setSynced(key);
    setValues(saved);
  }
  return [values, setValues] as const;
}
