import { useCallback, useEffect, useRef, useState } from 'react';
import { useLoaded } from './useLoaded';

/**
 * A settings form: the saved value (loaded like `useLoaded`, so it reloads after
 * a sync pull or restore) and an editable draft of it.
 *
 * A reload moves the baseline, and moves the draft only while it holds no
 * unsaved edits — a pull can land while the user is halfway through typing, and
 * replacing the field under the cursor is worse than showing it stale. `isDirty`
 * compares against the new baseline, so it keeps telling the truth about what
 * Save would write. `same` decides equality; pass a module-level function.
 */
export function useSavedDraft<T>(
  load: () => Promise<T>,
  initial: T,
  subject: string,
  same: (a: T, b: T) => boolean = Object.is
) {
  const [saved, reload, loading] = useLoaded(load, initial, subject);
  const [draft, setDraft] = useState(initial);
  const previous = useRef(initial);

  useEffect(() => {
    const before = previous.current;
    previous.current = saved;
    setDraft(current => (same(current, before) ? saved : current));
  }, [saved, same]);

  /** After a save: reload, and show what was stored rather than what was typed. */
  const reloadAndReset = useCallback(async () => {
    const loaded = await reload();
    if (loaded) setDraft(loaded.value);
  }, [reload]);

  return {
    saved,
    draft,
    setDraft,
    isDirty: !same(draft, saved),
    loading,
    reloadAndReset,
    revert: () => setDraft(saved),
  };
}
