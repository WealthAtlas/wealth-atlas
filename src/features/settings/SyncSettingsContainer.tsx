import { sync } from '@/platform/sync/client';
import { Logger } from '@/shared/Logger';
import { useNotification } from '@/ui/NotificationContext';
import { useReplacing } from '@/ui/useReplacing';
import { useSyncStatus } from '@/ui/useSyncStatus';
import { SyncApiError } from 'wealth-sync';
import { SyncSettingsView } from './SyncSettingsView';

function failed(error: Error): string {
  if (error.name === 'OperationError') return 'Not connected: the passphrase is not the right one';
  if (error instanceof SyncApiError && error.status === 404)
    return 'Not connected: there is no such key';
  return `Not done: ${error.message}`;
}

export function SyncSettingsContainer() {
  const { notify } = useNotification();
  const [status, look] = useSyncStatus();
  const { run, busy, unsaved, forget } = useReplacing(failed);

  const change = (work: () => Promise<unknown>, replaces: boolean) =>
    void run(
      async () => {
        await work();
        look();
      },
      { replaces }
    );

  const onCopyKeyId = async (keyId: string) => {
    try {
      await navigator.clipboard.writeText(keyId);
      notify('Key ID copied', 'success');
    } catch (error) {
      Logger.warn('Could not copy the key ID:', error);
      notify('Not copied: select it instead', 'error');
    }
  };

  return (
    <SyncSettingsView
      status={status}
      busy={busy}
      unsaved={unsaved}
      onSetup={passphrase => change(() => sync.setup(passphrase), false)}
      onLink={(keyId, passphrase) => change(() => sync.link(keyId, passphrase), true)}
      onUnlink={() => change(() => sync.unlink(), false)}
      onDraftChange={forget}
      onCopyKeyId={keyId => void onCopyKeyId(keyId)}
    />
  );
}
