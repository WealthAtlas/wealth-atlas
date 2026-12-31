import { Text } from '@/ui/Text';
import { Alert, Button } from '@mui/material';
import { PastedSecret } from './PastedSecret';
import { SettingsCard, SettingsStatus } from './SettingsCard';

export interface RunnerSettingsViewProps {
  /** `waiting`: ready for a key, with no value script in the page. */
  mode: 'off' | 'waiting' | 'on';
  /** The key that is here is not the right one. */
  refused: boolean;
  busy: boolean;
  onPrepare: () => void;
  onSave: (key: string) => void;
  onRemove: () => void;
}

const STATUS: Record<RunnerSettingsViewProps['mode'], SettingsStatus> = {
  off: { is: 'off', label: 'Off' },
  waiting: { is: 'off', label: 'Waiting for the key' },
  on: { is: 'on', label: 'On' },
};

export function RunnerSettingsView(props: RunnerSettingsViewProps) {
  const { mode, refused, busy } = props;
  const works = mode === 'on' && !refused;
  return (
    <SettingsCard
      title="Wealth runner"
      status={refused ? { is: 'stopped', label: 'Refused' } : STATUS[mode]}
      about="The wealth-runner on this Mac runs Claude and the value scripts, and writes the backups for this page. Whoever has its access key can run anything on this Mac, so the key stays in this browser."
    >
      {refused && <Alert severity="error">The access key is not the right one.</Alert>}
      {mode === 'off' && (
        <>
          <Text>
            With a key, value scripts run outside this page, where they can’t read it. Setting up
            loads the app again in every tab, so that no script is left in it.
          </Text>
          <Button variant="contained" onClick={props.onPrepare} sx={{ alignSelf: 'flex-start' }}>
            Set up
          </Button>
        </>
      )}
      {mode !== 'off' && !works && (
        <PastedSecret
          label="Access key"
          file="~/Library/Application\ Support/wealth-runner/code"
          busy={busy}
          onSave={props.onSave}
        >
          <Button onClick={props.onRemove} disabled={busy}>
            {refused ? 'Turn off' : 'Cancel'}
          </Button>
        </PastedSecret>
      )}
      {works && (
        <Button onClick={props.onRemove} loading={busy} sx={{ alignSelf: 'flex-start' }}>
          Turn off
        </Button>
      )}
    </SettingsCard>
  );
}
