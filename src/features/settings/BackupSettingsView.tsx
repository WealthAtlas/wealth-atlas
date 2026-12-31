import type { AutoBackupState } from '@/platform/AutoBackupService';
import { Text } from '@/ui/Text';
import { UIUtils } from '@/ui/UIUtils';
import { UnsavedAlert } from '@/ui/UnsavedAlert';
import type { Unsaved } from '@/ui/useReplacing';
import { Download, Upload } from '@mui/icons-material';
import { Alert, Button, Link, Stack } from '@mui/material';
import { SettingsCard, SettingsStatus } from './SettingsCard';

export interface BackupSettingsViewProps {
  /** Undefined until the app has started. */
  state: AutoBackupState | undefined;
  isKeyRefused: boolean;
  busy: 'saving' | 'restoring' | 'importing' | undefined;
  /** Of the copy that waits for "are you sure". */
  restoreAt: string | undefined;
  /** Of the file that waits for "are you sure". */
  fileName: string | undefined;
  unsaved: Unsaved | undefined;
  onSave: () => void;
  onAskRestore: () => void;
  onRestore: (at: string) => void;
  onCancelRestore: () => void;
  onExport: () => void;
  onChoose: (file: File | undefined) => void;
  onImport: () => void;
  onSetUpRunner: () => void;
}

const moment = (iso: string) => UIUtils.formatTimestamp(new Date(iso));

export function BackupSettingsView(props: BackupSettingsViewProps) {
  return (
    <>
      <Automatic {...props} />
      <BackupFile {...props} />
    </>
  );
}

function Automatic(props: BackupSettingsViewProps) {
  const { state, busy, restoreAt } = props;
  const isOn = Boolean(state?.on) && !props.isKeyRefused;
  const status: SettingsStatus = !isOn
    ? { is: 'off', label: 'Off' }
    : state?.error
      ? { is: 'stopped', label: 'Failed' }
      : { is: 'on', label: 'On' };
  return (
    <SettingsCard
      title="Automatic backup"
      status={state && status}
      about="While the app is open, a copy is written to this Mac within a minute of each change, and once a day. The last 10 are kept, and the last of each of 30 days. Saved secrets are left out, but not a key typed into a script."
    >
      {state && !isOn && (
        <Text>
          It needs the wealth-runner:{' '}
          <Link component="button" onClick={props.onSetUpRunner}>
            set it up
          </Link>{' '}
          first.
        </Text>
      )}
      {state && isOn && (
        <>
          {state.error && <Alert severity="error">The last try failed: {state.error}</Alert>}
          <Text>Last copy: {state.savedAt ? moment(state.savedAt) : 'none'}</Text>
          <Stack direction="row" spacing={1}>
            <Button
              variant="contained"
              onClick={props.onSave}
              loading={busy === 'saving'}
              disabled={state.empty || busy !== undefined}
            >
              Back up now
            </Button>
            {!restoreAt && (
              <Button
                onClick={props.onAskRestore}
                loading={busy === 'restoring'}
                disabled={busy !== undefined}
              >
                Restore the last one
              </Button>
            )}
          </Stack>
          {restoreAt && (
            <Alert severity="warning">
              It takes the place of everything in this browser. What is here now is backed up first.
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <Button
                  variant="outlined"
                  loading={busy === 'restoring'}
                  onClick={() => props.onRestore(restoreAt)}
                >
                  Restore the one of {moment(restoreAt)}
                </Button>
                <Button disabled={busy !== undefined} onClick={props.onCancelRestore}>
                  Cancel
                </Button>
              </Stack>
            </Alert>
          )}
          <Text kind="hint">
            For an older one, import its file below, from ~/Library/Application
            Support/wealth-runner/backups/wealth-atlas (⌘⇧G in the file dialog). What a restore, a
            file or the cloud replaced is in its folder “replaced”.
          </Text>
        </>
      )}
    </SettingsCard>
  );
}

function BackupFile(props: BackupSettingsViewProps) {
  const { state, busy, fileName } = props;
  return (
    <SettingsCard
      title="Backup file"
      about="Export your data as a JSON file, secrets included, or import it from one."
    >
      <Stack direction="row" spacing={1}>
        <Button
          variant="outlined"
          startIcon={<Download />}
          onClick={props.onExport}
          disabled={busy !== undefined}
        >
          Export
        </Button>
        <Button
          variant="outlined"
          component="label"
          startIcon={<Upload />}
          disabled={busy !== undefined}
        >
          Import
          <input
            type="file"
            accept=".json"
            hidden
            onChange={event => {
              props.onChoose(event.target.files?.[0]);
              event.target.value = ''; // so the same file can be chosen again
            }}
          />
        </Button>
      </Stack>
      {fileName && (
        <Alert severity="warning">
          “{fileName}” takes the place of everything in this browser.{' '}
          {state?.on
            ? 'What is here now is backed up first.'
            : 'Export what is here first if you may want it back.'}
          <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
            <Button variant="outlined" loading={busy === 'importing'} onClick={props.onImport}>
              Import and replace
            </Button>
            <Button disabled={busy !== undefined} onClick={() => props.onChoose(undefined)}>
              Cancel
            </Button>
          </Stack>
        </Alert>
      )}
      {fileName && <UnsavedAlert unsaved={props.unsaved} busy={busy === 'importing'} />}
    </SettingsCard>
  );
}
