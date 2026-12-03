import { useEffect, useRef, useState } from 'react';

/**
 * A form's editable copy of `initial` (memoize it). Reset each time the dialog
 * opens; while it stays open a new `initial` (the record reloaded, say after a
 * sync pull) is adopted only if nothing has been edited.
 */
export function useDraft<T>(open: boolean, initial: T) {
  const [draft, setDraft] = useState(initial);
  const adopted = useRef(initial);
  const wasOpen = useRef(false);

  useEffect(() => {
    const opening = !wasOpen.current;
    wasOpen.current = open;
    if (!open) return;
    const previous = adopted.current;
    adopted.current = initial;
    setDraft(current => (opening || current === previous ? initial : current));
  }, [open, initial]);

  return [draft, setDraft] as const;
}
