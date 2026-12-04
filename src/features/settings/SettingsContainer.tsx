import { SettingsPage } from './SettingsPage';
import { useNotification } from '@/ui/NotificationContext';
import { onSyncConflictChanged } from '@/platform/sync/conflict';
import { SyncService } from '@/platform/sync/Syncer';
import { useDatabaseReplaced } from '@/ui/useDatabaseReplaced';
import { BackupService } from '@/platform/BackupService';
import { Logger } from '@/shared/Logger';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { settingsSectionFor } from './settingsSections';
import { ClaudeSettingsContainer } from './ClaudeSettingsContainer';
import { CurrencySettingsContainer } from './CurrencySettingsContainer';
import { TargetAllocationSettingsContainer } from './TargetAllocationSettingsContainer';

export function SettingsContainer() {
  const navigate = useNavigate();
  const section = settingsSectionFor(useParams().section);
  const { notify } = useNotification();
  const [, setStatusVersion] = useState(0); // trigger re-render only
  const status = SyncService.getStatus();

  // Read at render, so a background pull needs a nudge for "Last sync" to stop
  // showing the state from before it.
  useDatabaseReplaced(() => setStatusVersion(v => v + 1));

  // The card in this section is the only place a refused sync is shown, and the
  // push that raises one runs in the background with nobody watching. Without
  // this, a conflict raised while Settings is open stays invisible until the
  // user navigates away and back.
  useEffect(() => onSyncConflictChanged(() => setStatusVersion(v => v + 1)), []);

  const wrap = useCallback(
    (fn: () => Promise<unknown>) =>
      fn()
        .then(() => setStatusVersion(v => v + 1))
        .catch(err => notify(err.message || String(err), 'error')),
    [notify]
  );

  const onSetup = useCallback(
    (pass: string) => wrap(() => SyncService.setupSync(pass, true)), // Auto-sync is always enabled
    [wrap]
  );
  const onLink = useCallback(
    (keyId: string, pass: string) => wrap(() => SyncService.linkSync(keyId, pass, true)), // Auto-sync is always enabled
    [wrap]
  );
  const onUnlink = useCallback(() => wrap(() => SyncService.unlink()), [wrap]);

  const onDismissOverwrite = useCallback(() => {
    SyncService.dismissOverwrite();
    setStatusVersion(v => v + 1);
  }, []);

  const onResolveConflict = useCallback(
    (resolution: 'keep-local' | 'take-remote') =>
      wrap(() => SyncService.resolveConflict(resolution)),
    [wrap]
  );

  const onToggleAutoSync = useCallback((enabled: boolean) => {
    SyncService.setAutoSyncEnabled(enabled);
    setStatusVersion(v => v + 1);
  }, []);

  const onExportData = useCallback(async () => {
    try {
      await BackupService.downloadBackup();
      Logger.info('Data exported successfully');
      notify('Backup downloaded', 'success');
    } catch (error) {
      Logger.error('Export failed:', error);
      notify(`Export failed: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }, [notify]);

  const onImportData = useCallback(
    async (file: File) => {
      try {
        // Restoring a backup wipes the database, so this one keeps a blocking
        // confirm rather than a toast.
        // eslint-disable-next-line no-alert -- see above
        const confirmed = confirm(
          'This will replace all your existing data with the data from the backup file. ' +
            'Are you sure you want to continue? This action cannot be undone.'
        );

        if (!confirmed) {
          return;
        }

        await BackupService.uploadAndImport(file);
        Logger.info('Data imported successfully');
        notify('Data restored. Reloading…', 'success');

        // Refresh the page to reload all data
        window.location.reload();
      } catch (error) {
        Logger.error('Import failed:', error);
        notify(`Import failed: ${error instanceof Error ? error.message : String(error)}`, 'error');
      }
    },
    [notify]
  );

  return (
    <SettingsPage
      sectionContent={
        section === 'currency' ? (
          <CurrencySettingsContainer />
        ) : section === 'allocation' ? (
          <TargetAllocationSettingsContainer />
        ) : section === 'claude' ? (
          <ClaudeSettingsContainer />
        ) : undefined
      }
      keyId={status.keyId}
      lastSyncAt={status.lastSyncAt}
      autoSyncEnabled={status.autoSyncEnabled}
      conflict={status.conflict}
      overwrite={status.overwrite}
      tooLarge={status.tooLarge}
      onSetup={onSetup}
      onLink={onLink}
      onUnlink={onUnlink}
      onToggleAutoSync={onToggleAutoSync}
      onResolveConflict={onResolveConflict}
      onDismissOverwrite={onDismissOverwrite}
      onExportData={onExportData}
      onImportData={onImportData}
      section={section}
      onSectionChange={id => navigate(`/settings/${id}`)}
    />
  );
}
