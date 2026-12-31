import { Text } from '@/ui/Text';
import { BridgeStatus } from '@/features/bridge';
import { Chip, FormControlLabel, Card, Stack, Switch } from '@mui/material';
import { TextInput } from '@/ui/TextInput';

export interface ClaudeSettingsViewProps {
  enabled: boolean;
  token: string;
  allowScripts: boolean;
  status: BridgeStatus;
  onAllowScriptsChange: (allowScripts: boolean) => void;
  onEnabledChange: (enabled: boolean) => void;
  onTokenChange: (token: string) => void;
}

const STATUS: Record<BridgeStatus, { label: string; color: 'default' | 'success' | 'error' }> = {
  off: { label: 'Off', color: 'default' },
  connecting: { label: 'Waiting for Claude Code', color: 'default' },
  connected: { label: 'Connected', color: 'success' },
  refused: { label: 'Pairing code refused', color: 'error' },
  replaced: { label: 'Another tab took over', color: 'default' },
};

export function ClaudeSettingsView(props: ClaudeSettingsViewProps) {
  return (
    <Card sx={{ p: { xs: 2, sm: 3 }, mb: 2 }}>
      <Stack spacing={2}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Text kind="title">Claude Code</Text>
          <Chip size="small" {...STATUS[props.status]} />
        </Stack>
        <Text kind="muted">
          Lets a Claude Code session on this computer read and change your data while this tab is
          open. Anything Claude reads from your data is sent to Anthropic.
        </Text>
        <TextInput
          type="password"
          label="Pairing code"
          value={props.token}
          onChange={event => props.onTokenChange(event.target.value)}
          helperText="From the file mcp/.token in the Wealth Atlas folder."
          autoComplete="off"
          fullWidth
        />
        <FormControlLabel
          control={
            <Switch
              checked={props.enabled}
              disabled={!props.token.trim()}
              onChange={event => props.onEnabledChange(event.target.checked)}
            />
          }
          label="Allow Claude to connect"
        />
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
          A script Claude writes runs straight away and can send your secrets anywhere; with no
          access key saved above, it runs in this page and can read all your data too. Text in a
          file you import could steer Claude into writing a harmful one. Turn this on only while you
          need it.
        </Text>
      </Stack>
    </Card>
  );
}
