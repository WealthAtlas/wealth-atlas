import { AutoBackupService, type AutoBackupState } from '@/platform/AutoBackupService';
import { BackupService } from '@/platform/BackupService';
import { Logger } from '@/shared/Logger';
import { UIUtils } from '@/ui/UIUtils';
import { useNotification } from '@/ui/NotificationContext';
import { useCallback, useEffect, useState } from 'react';
import { BackupSettingsView } from './BackupSettingsView';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function BackupSettingsContainer() {
  const { notify } = useNotification();
  const [state, setState] = useState<AutoBackupState>();
  const [busy, setBusy] = useState<'saving' | 'restoring'>();

  useEffect(() => {
    const read = () =>
      void AutoBackupService.state()
        .then(setState)
        .catch(error => Logger.warn('Could not read the state of the backup:', error));
    read();
    return AutoBackupService.onLooked(read);
  }, []);

  const run = useCallback(
    async (what: 'saving' | 'restoring', failed: string, fn: () => Promise<void>) => {
      setBusy(what);
      try {
        await fn();
      } catch (error) {
        Logger.error(`${failed}:`, error);
        notify(`${failed}: ${messageOf(error)}`, 'error');
      } finally {
        setBusy(undefined);
      }
    },
    [notify]
  );

  const onSave = () =>
    run('saving', 'Backup failed', async () => {
      await AutoBackupService.save();
      notify('Backed up to this Mac', 'success');
    });

  const onRestore = () =>
    run('restoring', 'Restore failed', async () => {
      const at = await AutoBackupService.lastAt();
      if (!at) {
        notify('There is no copy on this Mac yet', 'info');
        return;
      }
      // eslint-disable-next-line no-alert -- replaces the whole database
      const confirmed = confirm(
        `Replace everything in this browser with the copy of ${UIUtils.formatTimestamp(new Date(at))}? ` +
          'What is here now is backed up first.'
      );
      if (!confirmed) return;
      await AutoBackupService.restore(at);
      window.location.reload();
    });

  const onExport = () =>
    run('saving', 'Export failed', async () => {
      await BackupService.downloadBackup();
      notify('Backup downloaded', 'success');
    });

  const onImport = (file: File) =>
    run('restoring', 'Import failed', async () => {
      // Restoring a backup wipes the database, so this one keeps a blocking
      // confirm rather than a toast.
      // eslint-disable-next-line no-alert -- see above
      const confirmed = confirm(
        'This will replace all your existing data with the data from the backup file. ' +
          'Are you sure you want to continue? This action cannot be undone.'
      );
      if (!confirmed) return;
      await BackupService.uploadAndImport(file);
      notify('Data restored. Reloading…', 'success');
      window.location.reload();
    });

  return (
    <BackupSettingsView
      state={state}
      busy={busy}
      onSave={() => void onSave()}
      onRestore={() => void onRestore()}
      onExport={() => void onExport()}
      onImport={file => void onImport(file)}
    />
  );
}
