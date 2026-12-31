import { BackupNoticeView } from '@/app/components/views/BackupNoticeView';
import { AutoBackupService, type AutoBackupState } from '@/platform/AutoBackupService';
import { Logger } from '@/shared/Logger';
import { useNotification } from '@/ui/NotificationContext';
import { useEffect, useState } from 'react';

/** On every page: a backup that fails, and an empty browser on a Mac that has a copy. */
export function BackupNoticeContainer() {
  const { notify } = useNotification();
  const [state, setState] = useState<AutoBackupState>();
  const [copyAt, setCopyAt] = useState<string>();
  const [restoring, setRestoring] = useState(false);
  const offers = Boolean(state?.on && state.empty);

  useEffect(
    () =>
      AutoBackupService.onLooked(() => {
        AutoBackupService.state()
          .then(setState)
          .catch(error => Logger.warn('Could not read the state of the backup:', error));
      }),
    []
  );

  useEffect(() => {
    if (!offers) return;
    AutoBackupService.lastAt()
      .then(setCopyAt)
      .catch(error => Logger.warn('Could not look for a copy on this Mac:', error));
  }, [offers]);

  const onRestore = async (at: string) => {
    setRestoring(true);
    try {
      await AutoBackupService.restore(at);
      window.location.reload();
    } catch (error) {
      notify(`Restore failed: ${error instanceof Error ? error.message : String(error)}`, 'error');
      setRestoring(false);
    }
  };

  if (!state?.on) return null;
  return (
    <BackupNoticeView
      copyAt={offers ? copyAt : undefined}
      error={offers ? undefined : state.error}
      restoring={restoring}
      onRestore={at => void onRestore(at)}
    />
  );
}
