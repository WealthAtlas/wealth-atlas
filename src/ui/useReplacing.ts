import { AutoBackupService } from '@/platform/AutoBackupService';
import { useCallback, useState } from 'react';
import { useNotification } from './NotificationContext';

/** What is here could not be backed up: the user stops, or goes on without. */
export interface Unsaved {
  why: string;
  onAnyway: () => void;
}

/**
 * For what the cloud or a file puts in the place of everything: a copy goes to the Mac first. When that fails nothing is
 * replaced until the user says so: a conflict has no other exit, and a runner that is away must not keep it shut.
 */
export function useReplacing(failed: (error: Error) => string) {
  const { notify } = useNotification();
  const [busy, setBusy] = useState(false);
  const [unsaved, setUnsaved] = useState<Unsaved>();

  const replace = useCallback(
    async (work: () => Promise<void>): Promise<void> => {
      setBusy(true);
      setUnsaved(undefined);
      try {
        await work();
      } catch (error) {
        notify(failed(error as Error), 'error');
      } finally {
        setBusy(false);
      }
    },
    [failed, notify]
  );

  /** `replaces: false`: nothing here is lost, so there is nothing to save. */
  const run = useCallback(
    async (work: () => Promise<void>, { replaces = true } = {}): Promise<void> => {
      if (replaces) {
        setBusy(true);
        try {
          await AutoBackupService.saveBeforeReplacing();
        } catch (error) {
          setUnsaved({
            why: `What is here could not be backed up first: ${(error as Error).message}`,
            onAnyway: () => void replace(work),
          });
          setBusy(false);
          return;
        }
      }
      await replace(work);
    },
    [replace]
  );

  const forget = useCallback(() => setUnsaved(undefined), []);
  return { run, busy, unsaved, forget };
}
