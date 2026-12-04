import { useCallback, useEffect, useState } from 'react';
import { useNotification } from '@/app/components/providers/NotificationContext';
import { useDatabaseReplaced } from '@/app/utils/useDatabaseReplaced';
import { Logger } from '@/domain/utils/Logger';

/**
 * Loads on mount, whenever `load` changes (so wrap it in useCallback) and after a
 * database replacement. For read-only values only: a reload overwrites them.
 *
 * `loading` is true until the first load settles, success or failure, and never
 * again: a page shows a skeleton instead of its empty state while it is true,
 * and a background reload keeps the old value on screen rather than flickering.
 */
export function useLoaded<T>(load: () => Promise<T>, initial: T, subject: string) {
  const { notify } = useNotification();
  const [value, setValue] = useState<T>(initial);
  const [loading, setLoading] = useState(true);

  // Resolves to what was loaded, or undefined if the load failed.
  const run = useCallback(
    async (announce: boolean): Promise<{ value: T } | undefined> => {
      try {
        const value = await load();
        setValue(value);
        return { value };
      } catch (error) {
        Logger.error(`Failed to load ${subject}:`, error);
        if (announce) notify(`Could not load the ${subject}`, 'error');
        return undefined;
      } finally {
        setLoading(false);
      }
    },
    [load, subject, notify]
  );

  const reload = useCallback(() => run(true), [run]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Silent: a pull may have deleted this very row, just before the parent unmounts us.
  useDatabaseReplaced(() => void run(false));

  return [value, reload, loading] as const;
}
