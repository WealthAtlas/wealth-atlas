import { AutoBackupService, type AutoBackupState } from '@/platform/AutoBackupService';
import { BackupService } from '@/platform/BackupService';
import { isKeyRefused } from '@/platform/Runner';
import { Logger } from '@/shared/Logger';
import { useNotification } from '@/ui/NotificationContext';
import { useReplacing } from '@/ui/useReplacing';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { BackupSettingsView } from './BackupSettingsView';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const notImported = (error: Error) => `Not imported: ${error.message}`;

export function BackupSettingsContainer() {
  const { notify } = useNotification();
  const navigate = useNavigate();
  const [state, setState] = useState<AutoBackupState>();
  const [busy, setBusy] = useState<'saving' | 'restoring'>();
  /** Of the copy that the user is asked about. */
  const [restoreAt, setRestoreAt] = useState<string>();
  const [file, setFile] = useState<File>();
  const importing = useReplacing(notImported);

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
    run('saving', 'Not backed up', async () => {
      await AutoBackupService.save();
      notify('Backed up to this Mac', 'success');
    });

  const onAskRestore = () =>
    run('restoring', 'Not restored', async () => {
      const at = await AutoBackupService.lastAt();
      if (!at) notify('There is no copy on this Mac yet', 'info');
      setRestoreAt(at);
    });

  const onRestore = (at: string) =>
    run('restoring', 'Not restored', async () => {
      setRestoreAt(undefined); // when it failed, there may be a newer one to ask about
      await AutoBackupService.restore(at);
      window.location.reload();
    });

  const onExport = () =>
    run('saving', 'Not exported', async () => {
      await BackupService.downloadBackup();
      notify('Backup downloaded', 'success');
    });

  const onImport = (chosen: File) =>
    importing.run(async () => {
      await BackupService.uploadAndImport(chosen);
      window.location.reload();
    });

  const onChoose = (chosen: File | undefined) => {
    importing.forget();
    setFile(chosen);
  };

  return (
    <BackupSettingsView
      state={state}
      isKeyRefused={isKeyRefused()}
      busy={importing.busy ? 'importing' : busy}
      restoreAt={restoreAt}
      fileName={file?.name}
      unsaved={importing.unsaved}
      onSave={() => void onSave()}
      onAskRestore={() => void onAskRestore()}
      onRestore={at => void onRestore(at)}
      onCancelRestore={() => setRestoreAt(undefined)}
      onExport={() => void onExport()}
      onChoose={onChoose}
      onImport={() => file && void onImport(file)}
      onSetUpRunner={() => navigate('/settings/runner')}
    />
  );
}
