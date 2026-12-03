import { useCallback, useRef, useState } from 'react';
import { useNotification } from '@/app/components/providers/NotificationContext';
import { Logger } from '@/domain/utils/Logger';

/**
 * Runs a form's write. `onSaved` fires only on success, so a failed save leaves
 * the dialog open with what was typed, and says so.
 */
export function useSave(onSaved: () => void, subject: string) {
  const { notify } = useNotification();
  const [isSubmitting, setIsSubmitting] = useState(false);
  // State lags a double click; the ref does not.
  const inFlight = useRef(false);

  const save = useCallback(
    async (write: () => Promise<unknown>) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setIsSubmitting(true);
      try {
        await write();
        onSaved();
      } catch (error) {
        Logger.error(`Failed to save ${subject}:`, error);
        notify(
          `Could not save the ${subject}. Your entries are still here, so try again.`,
          'error'
        );
      } finally {
        inFlight.current = false;
        setIsSubmitting(false);
      }
    },
    [notify, onSaved, subject]
  );

  return { isSubmitting, save };
}
