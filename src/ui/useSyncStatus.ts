import { sync } from '@/platform/sync/client';
import { useCallback, useEffect, useState } from 'react';

type SyncStatus = ReturnType<typeof sync.status>;

/** Most of it (a push that was sent, an answer given in another tab) announces nothing. */
const LOOK_MS = 5000;

/** How sync is doing, kept current: a push that is refused runs in the background with nobody watching. */
export function useSyncStatus(): [SyncStatus, () => void] {
  const [status, setStatus] = useState(() => sync.status());
  const look = useCallback(
    () =>
      setStatus(current => {
        const next = sync.status();
        return JSON.stringify(next) === JSON.stringify(current) ? current : next;
      }),
    []
  );
  useEffect(() => {
    const timer = setInterval(look, LOOK_MS);
    const stop = sync.onStatusChanged(look);
    return () => {
      clearInterval(timer);
      stop();
    };
  }, [look]);
  return [status, look];
}
