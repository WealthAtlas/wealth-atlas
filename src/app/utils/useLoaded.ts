import { useCallback, useEffect, useState } from 'react';
import { Logger } from '@/domain/utils/Logger';

/** Loads on mount and whenever `load` changes, so wrap `load` in useCallback. */
export function useLoaded<T>(load: () => Promise<T>, initial: T, failureMessage: string) {
  const [value, setValue] = useState<T>(initial);

  const reload = useCallback(async () => {
    try {
      setValue(await load());
    } catch (error) {
      Logger.error(failureMessage, error);
    }
  }, [load, failureMessage]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return [value, reload] as const;
}
