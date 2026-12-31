import type { sync } from '@/platform/sync/client';
import { Text } from '@/ui/Text';
import { TextInput } from '@/ui/TextInput';
import { UIUtils } from '@/ui/UIUtils';
import { UnsavedAlert } from '@/ui/UnsavedAlert';
import type { Unsaved } from '@/ui/useReplacing';
import { ContentCopy } from '@mui/icons-material';
import { Alert, Button, IconButton, Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useState } from 'react';
import { SettingsCard, SettingsStatus } from './SettingsCard';

export interface SyncSettingsViewProps {
  status: ReturnType<typeof sync.status>;
  busy: boolean;
  unsaved: Unsaved | undefined;
  onSetup: (passphrase: string) => void;
  onLink: (keyId: string, passphrase: string) => void;
  onUnlink: () => void;
  /** What was typed is no longer what "anyway" would send. */
  onDraftChange: () => void;
  onCopyKeyId: (keyId: string) => void;
}

function statusOf(status: SyncSettingsViewProps['status']): SettingsStatus {
  if (!status.keyId) return { is: 'off', label: 'Off' };
  return status.conflict || status.tooLarge || status.needsRelink
    ? { is: 'stopped', label: 'Stopped' }
    : { is: 'on', label: 'On' };
}

export function SyncSettingsView(props: SyncSettingsViewProps) {
  const { status, busy } = props;
  const { keyId, lastSyncAt, pendingChangeSince } = status;
  return (
    <SettingsCard
      title="Sync"
      status={statusOf(status)}
      about="The same data on all your devices, encrypted before it leaves the device. Asking Claude and automatic backups need a device with a runner."
    >
      {keyId ? (
        <>
          <Stack direction="row" spacing={1} alignItems="center">
            <Text sx={{ overflowWrap: 'anywhere' }}>
              Key ID: <code>{keyId}</code>
            </Text>
            <IconButton
              size="small"
              aria-label="Copy the key ID"
              onClick={() => props.onCopyKeyId(keyId)}
            >
              <ContentCopy fontSize="small" />
            </IconButton>
          </Stack>
          <Text>
            Last sync: {lastSyncAt ? UIUtils.formatTimestamp(new Date(lastSyncAt)) : 'none'}.
            {pendingChangeSince && ' There are changes that are not sent yet.'}
          </Text>
          <Button loading={busy} onClick={props.onUnlink} sx={{ alignSelf: 'flex-start' }}>
            Disconnect
          </Button>
        </>
      ) : (
        <Connect {...props} />
      )}
    </SettingsCard>
  );
}

function Connect({ busy, unsaved, onSetup, onLink, onDraftChange }: SyncSettingsViewProps) {
  const [mode, setMode] = useState<'setup' | 'link'>('setup');
  const [keyId, setKeyId] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const isLinking = mode === 'link';
  return (
    <>
      <ToggleButtonGroup
        size="small"
        exclusive
        disabled={busy}
        value={mode}
        onChange={(_, chosen: typeof mode | null) => {
          if (!chosen) return;
          onDraftChange();
          setMode(chosen);
        }}
        aria-label="How to start"
      >
        <ToggleButton value="setup">First device</ToggleButton>
        <ToggleButton value="link">Another device</ToggleButton>
      </ToggleButtonGroup>
      <Text>
        {isLinking
          ? 'Give the key ID that Settings → Sync shows on the first device, and the same passphrase.'
          : 'On the device that has your data, choose a passphrase. It then shows a key ID for the others.'}
      </Text>
      {isLinking && (
        <TextInput
          label="Key ID"
          disabled={busy}
          value={keyId}
          onChange={event => {
            onDraftChange();
            setKeyId(event.target.value);
          }}
          helperText="It is not the one of Stock Baskets"
        />
      )}
      <TextInput
        label="Passphrase"
        disabled={busy}
        type="password"
        value={passphrase}
        onChange={event => {
          onDraftChange();
          setPassphrase(event.target.value);
        }}
        helperText="Encrypts your data. It can’t be recovered"
      />
      {isLinking && (
        <Alert severity="warning">
          What the cloud has takes the place of everything on this device.
        </Alert>
      )}
      <UnsavedAlert unsaved={unsaved} busy={busy} />
      <Button
        variant="contained"
        loading={busy}
        disabled={!passphrase.trim() || (isLinking && !keyId.trim())}
        onClick={() => (isLinking ? onLink(keyId.trim(), passphrase) : onSetup(passphrase))}
        sx={{ alignSelf: 'flex-start' }}
      >
        {isLinking ? 'Connect and replace' : 'Turn on'}
      </Button>
    </>
  );
}
