import type { AutoBackupState } from '@/platform/AutoBackupService';
import { Text } from '@/ui/Text';
import { UIUtils } from '@/ui/UIUtils';
import { Download, Upload } from '@mui/icons-material';
import { Alert, Button, Card, Chip, Stack } from '@mui/material';

export interface BackupSettingsViewProps {
  /** Undefined until the app has started. */
  state: AutoBackupState | undefined;
  busy: 'saving' | 'restoring' | undefined;
  onSave: () => void;
  onRestore: () => void;
  onExport: () => void;
  onImport: (file: File) => void;
}

function statusOf(state: AutoBackupState): {
  label: string;
  color: 'default' | 'success' | 'error';
} {
  if (!state.on) return { label: 'Off', color: 'default' };
  return state.error ? { label: 'Failed', color: 'error' } : { label: 'On', color: 'success' };
}

export function BackupSettingsView(props: BackupSettingsViewProps) {
  const { state, busy } = props;
  return (
    <>
      <Card sx={{ p: { xs: 2, sm: 3 }, mb: 2 }}>
        <Stack spacing={2}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Text kind="title">Automatic backup</Text>
            {state && <Chip size="small" {...statusOf(state)} />}
          </Stack>
          <Text kind="muted">
            While the app is open, a copy is written to this Mac within a minute of each change, and
            once a day. The last 10 are kept, and the last of each of 30 days. Saved secrets are
            left out, but not a key typed into a script.
          </Text>
          {state && !state.on && (
            <Text kind="hint">
              It needs the access key of the wealth-runner: set it up in the Claude section, on the
              Mac.
            </Text>
          )}
          {state?.on && (
            <>
              {state.error && <Alert severity="error">The last try failed: {state.error}</Alert>}
              <Text>
                Last copy:{' '}
                {state.savedAt ? UIUtils.formatTimestamp(new Date(state.savedAt)) : 'none'}
              </Text>
              <Stack direction="row" spacing={1}>
                <Button
                  variant="contained"
                  onClick={props.onSave}
                  loading={busy === 'saving'}
                  disabled={state.empty || busy !== undefined}
                >
                  Back up now
                </Button>
                <Button
                  onClick={props.onRestore}
                  loading={busy === 'restoring'}
                  disabled={busy !== undefined}
                >
                  Restore the last one
                </Button>
              </Stack>
              <Text kind="hint">
                For an older one, import its file below, from ~/Library/Application
                Support/wealth-runner/backups/wealth-atlas (⌘⇧G in the file dialog). What a restore
                or the cloud replaced is in its folder “replaced”.
              </Text>
            </>
          )}
        </Stack>
      </Card>
      <Card sx={{ p: { xs: 2, sm: 3 }, mb: 2 }}>
        <Stack spacing={2}>
          <Text kind="title">Backup file</Text>
          <Text kind="muted">
            Export your data as a JSON file, secrets included, or import it from one.
          </Text>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <Button
              variant="outlined"
              startIcon={<Download />}
              onClick={props.onExport}
              disabled={busy !== undefined}
            >
              Export Data
            </Button>
            <Button
              variant="outlined"
              color="warning"
              component="label"
              startIcon={<Upload />}
              disabled={busy !== undefined}
            >
              Import Data
              <input
                type="file"
                accept=".json"
                hidden
                onChange={event => {
                  const file = event.target.files?.[0];
                  if (file) props.onImport(file);
                  event.target.value = ''; // so the same file can be chosen again
                }}
              />
            </Button>
          </Stack>
          <Alert severity="warning">
            Importing replaces all your data. Export what is here first if you may want it back.
          </Alert>
        </Stack>
      </Card>
    </>
  );
}
