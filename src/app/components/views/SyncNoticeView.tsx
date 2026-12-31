import { Text } from '@/ui/Text';
import { UIUtils } from '@/ui/UIUtils';
import { UnsavedAlert } from '@/ui/UnsavedAlert';
import type { Unsaved } from '@/ui/useReplacing';
import { Alert, AlertTitle, Box, Button, Link, Stack } from '@mui/material';
import { ReactNode } from 'react';
import type { SyncConflict } from 'wealth-sync';

interface SyncNoticeViewProps {
  conflict: SyncConflict | undefined;
  /** Why pushes are refused for size. */
  tooLarge: string | undefined;
  /** Linked with no stored passphrase, so nothing syncs until it is linked again. */
  needsRelink: boolean;
  /** This browser can write a copy to the Mac before the cloud's is taken. */
  savesFirst: boolean;
  busy: boolean;
  unsaved: Unsaved | undefined;
  onKeep: (keep: 'keep-local' | 'take-remote') => void;
  onOpen: (path: string) => void;
}

const Frame = ({ children }: { children: ReactNode }) => (
  <Box sx={{ maxWidth: 1360, mx: 'auto', px: { xs: 2, sm: 3, lg: 6 }, pt: 2 }}>{children}</Box>
);

const moment = (iso: string) => UIUtils.formatTimestamp(new Date(iso));

export function SyncNoticeView(props: SyncNoticeViewProps) {
  const { conflict, tooLarge, needsRelink, busy, onKeep, onOpen } = props;
  // A conflict comes first: its answers are the only exit, also when the data is too large.
  if (tooLarge && !conflict)
    return (
      <Frame>
        <Alert severity="error">
          <AlertTitle>Sync has stopped saving</AlertTitle>
          {tooLarge}
        </Alert>
      </Frame>
    );
  if (needsRelink)
    return (
      <Frame>
        <Alert severity="error">
          <AlertTitle>This device has stopped syncing</AlertTitle>
          Its passphrase is missing. If it has changes that the others lack, export a{' '}
          <Link component="button" onClick={() => onOpen('/settings/backup')}>
            backup file
          </Link>{' '}
          first. Then disconnect and connect again in{' '}
          <Link component="button" onClick={() => onOpen('/settings/sync')}>
            Sync
          </Link>
          .
        </Alert>
      </Frame>
    );
  if (!conflict) return null;
  return (
    <Frame>
      <Alert severity="warning">
        <AlertTitle>This device and the cloud have both changed</AlertTitle>
        <Text>
          Nothing is synced until you keep one of them. The changes of the other are lost.
          {conflict.pendingSince &&
            ` This device has changes since ${moment(conflict.pendingSince)}.`}
          {conflict.remoteUpdatedAt &&
            ` The cloud was last saved ${moment(conflict.remoteUpdatedAt)}.`}
          {props.savesFirst &&
            ' Taking the cloud’s writes a backup of this device to the Mac first.'}
        </Text>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 2 }}>
          <Button variant="outlined" loading={busy} onClick={() => onKeep('keep-local')}>
            Keep this device’s
          </Button>
          <Button variant="outlined" loading={busy} onClick={() => onKeep('take-remote')}>
            Take the cloud’s
          </Button>
        </Stack>
        {tooLarge && <Text sx={{ mt: 1 }}>{tooLarge}</Text>}
        <UnsavedAlert unsaved={props.unsaved} busy={busy} />
      </Alert>
    </Frame>
  );
}
