import { SettingsPage } from './SettingsPage';
import { useNotification } from '@/ui/NotificationContext';
import { sync } from '@/platform/sync/client';
import { useDatabaseReplaced } from '@/ui/useDatabaseReplaced';
import { AutoBackupService } from '@/platform/AutoBackupService';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { settingsSectionFor } from './settingsSections';
import { BackupSettingsContainer } from './BackupSettingsContainer';
import { ClaudeSettingsContainer } from './ClaudeSettingsContainer';
import { RunnerSettingsContainer } from './RunnerSettingsContainer';
import { CurrencySettingsContainer } from './CurrencySettingsContainer';
import { TargetAllocationSettingsContainer } from './TargetAllocationSettingsContainer';
import { SecretSettingsContainer } from './SecretSettingsContainer';

/**
 * A copy on the Mac before the cloud replaces what is here. When that fails the user may still go on: a conflict has no
 * other exit, and a runner that is away must not keep it shut.
 */
async function savedOrAccepted(): Promise<boolean> {
  try {
    await AutoBackupService.saveBeforeReplacing();
    return true;
  } catch (error) {
    // eslint-disable-next-line no-alert -- it deletes what is only here
    return confirm(
      `This device could not be backed up first: ${error instanceof Error ? error.message : String(error)}\n\n` +
        'Replace everything on it with the cloud copy anyway?'
    );
  }
}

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
    (keyId: string, pass: string) =>
      wrap(async () => {
        if (await savedOrAccepted()) await sync.link(keyId, pass);
      }),
    [wrap]
  );
  const onUnlink = useCallback(() => wrap(() => sync.unlink()), [wrap]);

  const onResolveConflict = useCallback(
    (resolution: 'keep-local' | 'take-remote') =>
      wrap(async () => {
        if (resolution === 'keep-local' || (await savedOrAccepted()))
          await sync.resolve(resolution);
      }),
    [wrap]
  );

  return (
    <SettingsPage
      sectionContent={
        section === 'currency' ? (
          <CurrencySettingsContainer />
        ) : section === 'allocation' ? (
          <TargetAllocationSettingsContainer />
        ) : section === 'backup' ? (
          <BackupSettingsContainer />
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
      section={section}
      onSectionChange={id => navigate(`/settings/${id}`)}
    />
  );
}
