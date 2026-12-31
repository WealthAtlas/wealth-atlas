import { SyncNoticeView } from '@/app/components/views/SyncNoticeView';
import { sync } from '@/platform/sync/client';
import { hasRunnerKey } from '@/platform/Runner';
import { useReplacing } from '@/ui/useReplacing';
import { useSyncStatus } from '@/ui/useSyncStatus';
import { useNavigate } from 'react-router';

const failed = (error: Error) => `Not done: ${error.message}`;

/** On every page: what stops the sync until the user does something. The only exit from a conflict. */
export function SyncNoticeContainer() {
  const navigate = useNavigate();
  const [status, look] = useSyncStatus();
  const { run, busy, unsaved } = useReplacing(failed);

  const onKeep = (keep: 'keep-local' | 'take-remote') =>
    void run(
      async () => {
        try {
          await sync.resolve(keep);
        } finally {
          look();
        }
      },
      { replaces: keep === 'take-remote' }
    );

  return (
    <SyncNoticeView
      conflict={status.conflict}
      tooLarge={status.tooLarge}
      needsRelink={status.needsRelink}
      savesFirst={hasRunnerKey()}
      busy={busy}
      unsaved={unsaved}
      onKeep={onKeep}
      onOpen={path => navigate(path)}
    />
  );
}
