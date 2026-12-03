import { useCallback, useEffect, useState } from 'react';
import { useNotification } from '@/app/components/providers/NotificationContext';
import { useDatabaseReplaced } from '@/app/utils/useDatabaseReplaced';
import { Logger } from '@/domain/utils/Logger';

/**
 * Loads on mount, whenever `load` changes (so wrap it in useCallback) and after a
 * database replacement. For read-only values only: a reload overwrites them.
 */
export function useLoaded<T>(load: () => Promise<T>, initial: T, subject: string) {
  const { notify } = useNotification();
  const [value, setValue] = useState<T>(initial);

  const run = useCallback(
    async (announce: boolean) => {
      try {
        setValue(await load());
      } catch (error) {
        Logger.error(`Failed to load ${subject}:`, error);
        if (announce) notify(`Could not load the ${subject}`, 'error');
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

  return [value, reload] as const;
}
