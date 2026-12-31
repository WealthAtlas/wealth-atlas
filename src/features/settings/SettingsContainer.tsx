import { SettingsPage } from './SettingsPage';
import { useNotification } from '@/ui/NotificationContext';
import { sync } from '@/platform/sync/client';
import { useDatabaseReplaced } from '@/ui/useDatabaseReplaced';
import { BackupService } from '@/platform/BackupService';
import { Logger } from '@/shared/Logger';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { settingsSectionFor } from './settingsSections';
import { ClaudeSettingsContainer } from './ClaudeSettingsContainer';
import { RunnerSettingsContainer } from './RunnerSettingsContainer';
import { CurrencySettingsContainer } from './CurrencySettingsContainer';
import { TargetAllocationSettingsContainer } from './TargetAllocationSettingsContainer';
import { SecretSettingsContainer } from './SecretSettingsContainer';

export function SettingsContainer() {
  const navigate = useNavigate();
  const section = settingsSectionFor(useParams().section);
  const { notify } = useNotification();
  const [, setStatusVersion] = useState(0); // trigger re-render only
  const status = sync.status();

  // Read at render, so a background pull needs a nudge for "Last sync" to stop
  // showing the state from before it.
  useDatabaseReplaced(() => setStatusVersion(v => v + 1));

  // The card in this section is the only place a refused sync is shown, and the
  // push that raises one runs in the background with nobody watching. Without
  // this, a conflict raised while Settings is open stays invisible until the
  // user navigates away and back.
  useEffect(() => sync.onStatusChanged(() => setStatusVersion(v => v + 1)), []);

  const wrap = useCallback(
    (fn: () => Promise<unknown>) =>
      fn()
        .then(() => setStatusVersion(v => v + 1))
        .catch(err => notify(err.message || String(err), 'error')),
    [notify]
  );

  const onSetup = useCallback((pass: string) => wrap(() => sync.setup(pass)), [wrap]);
  const onLink = useCallback(
    (keyId: string, pass: string) => wrap(() => sync.link(keyId, pass)),
    [wrap]
  );
  const onUnlink = useCallback(() => wrap(() => sync.unlink()), [wrap]);

  const onResolveConflict = useCallback(
    (resolution: 'keep-local' | 'take-remote') => wrap(() => sync.resolve(resolution)),
    [wrap]
  );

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
        ) : section === 'secrets' ? (
          <SecretSettingsContainer />
        ) : section === 'claude' ? (
          <>
            <RunnerSettingsContainer />
            <ClaudeSettingsContainer />
          </>
        ) : undefined
      }
      keyId={status.keyId}
      lastSyncAt={status.lastSyncAt}
      conflict={status.conflict}
      tooLarge={status.tooLarge}
      needsRelink={status.needsRelink}
      onSetup={onSetup}
      onLink={onLink}
      onUnlink={onUnlink}
      onResolveConflict={onResolveConflict}
      onExportData={onExportData}
      onImportData={onImportData}
      section={section}
      onSectionChange={id => navigate(`/settings/${id}`)}
    />
  );
}
