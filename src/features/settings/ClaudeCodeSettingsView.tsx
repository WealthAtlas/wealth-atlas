import { BridgeStatus } from '@/features/bridge';
import { Text } from '@/ui/Text';
import { Alert, Button, FormControlLabel, Switch } from '@mui/material';
import { PastedSecret } from './PastedSecret';
import { SettingsCard } from './SettingsCard';

export interface ClaudeCodeSettingsViewProps {
  allowScripts: boolean;
  status: BridgeStatus;
  onAllowScriptsChange: (allowScripts: boolean) => void;
  onTurnOn: (token: string) => void;
  onTurnOff: () => void;
}

const NOW: Record<BridgeStatus, string> = {
  off: '',
  refused: '',
  connecting: 'No session is connected now.',
  connected: 'A session is connected.',
  replaced: 'Another tab has the connection. Load this one again to take it back.',
};

export function ClaudeCodeSettingsView(props: ClaudeCodeSettingsViewProps) {
  const { status } = props;
  const isRefused = status === 'refused';
  const isOn = status !== 'off' && !isRefused;
  return (
    <SettingsCard
      title="Claude Code"
      status={
        isRefused
          ? { is: 'stopped', label: 'Refused' }
          : { is: isOn ? 'on' : 'off', label: isOn ? 'On' : 'Off' }
      }
      about="Lets a Claude Code session in the wealth-atlas folder, also the one that “Review with Claude” opens, read and change your data while this page is open. What it reads is sent to Anthropic."
    >
      {isRefused && <Alert severity="error">The pairing code is not the right one.</Alert>}
      {isOn ? (
        <>
          <Text>{NOW[status]}</Text>
          <FormControlLabel
            control={
              <Switch
                checked={props.allowScripts}
                onChange={event => props.onAllowScriptsChange(event.target.checked)}
              />
            }
            label="Let Claude change value scripts"
          />
          <Text kind="hint">
            A script Claude writes runs straight away and can send your secrets anywhere; without
            the runner it runs in this page and can read all your data too. Text in a file you
            import could steer Claude into writing a harmful one. Turn this on only while you need
            it.
          </Text>
          <Button onClick={props.onTurnOff} sx={{ alignSelf: 'flex-start' }}>
            Turn off
          </Button>
        </>
      ) : (
        <PastedSecret label="Pairing code" file="wealth-atlas/mcp/.token" onSave={props.onTurnOn} />
      )}
    </SettingsCard>
  );
}
