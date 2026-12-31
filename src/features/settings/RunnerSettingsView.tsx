import { SelectField } from '@/ui/SelectField';
import { Text } from '@/ui/Text';
import { TextInput } from '@/ui/TextInput';
import { Button, Card, Chip, Stack } from '@mui/material';

export interface RunnerDraft {
  url: string;
  key: string;
  command: string;
  model: string;
  effort: string;
}

export interface RunnerSettingsViewProps {
  draft: RunnerDraft;
  /** `waiting`: ready for a key, with no value script in the page. */
  mode: 'off' | 'waiting' | 'on';
  models: string[];
  efforts: string[];
  busy: 'saving' | 'testing' | undefined;
  onChange: (change: Partial<RunnerDraft>) => void;
  onSave: () => void;
  onPrepare: () => void;
  onRemoveKey: () => void;
  onTest: () => void;
}

const options = (values: string[]) => values.map(value => ({ value, label: value }));

export function RunnerSettingsView(props: RunnerSettingsViewProps) {
  const { draft, mode, busy, onChange } = props;
  const hasKey = mode === 'on';
  return (
    <Card sx={{ p: { xs: 2, sm: 3 }, mb: 2 }}>
      <Stack spacing={2}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Text kind="title">Ask Claude in the app</Text>
          <Chip
            size="small"
            label={{ off: 'Off', waiting: 'Waiting for the key', on: 'Access key saved' }[mode]}
            color={hasKey ? 'success' : 'default'}
          />
        </Stack>
        <Text kind="muted">
          Asks Claude Code on this Mac through the wealth-runner and shows the answer beside the
          asset. Claude gets the name, ISIN and class of a holding, never amounts. These settings
          stay in this browser.
        </Text>
        {mode === 'off' ? (
          <>
            <Text kind="hint">
              It needs the access key of the runner, and whoever has that can run anything on this
              Mac. So value scripts then run outside this page. Setting up loads the app again in
              every tab, so that no script is left in it.
            </Text>
            <Button variant="contained" onClick={props.onPrepare} sx={{ alignSelf: 'flex-start' }}>
              Set up
            </Button>
          </>
        ) : (
          <>
            <TextInput
              label="Runner address"
              value={draft.url}
              onChange={event => onChange({ url: event.target.value })}
              fullWidth
            />
            <TextInput
              type="password"
              label="Access key"
              value={draft.key}
              onChange={event => onChange({ key: event.target.value })}
              placeholder={hasKey ? 'Saved. Paste another to replace it' : undefined}
              helperText="In a terminal: pbcopy < ~/Library/Application\ Support/wealth-runner/code."
              autoComplete="off"
              fullWidth
            />
            <TextInput
              label="Claude command"
              value={draft.command}
              onChange={event => onChange({ command: event.target.value })}
              helperText="Such as claude-personal --provider anthropic, or claude-sahaj"
              fullWidth
            />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <SelectField
                label="Model"
                value={draft.model}
                options={options(props.models)}
                onValueChange={model => onChange({ model })}
                fullWidth
              />
              <SelectField
                label="Effort"
                value={draft.effort}
                options={options(props.efforts)}
                onValueChange={effort => onChange({ effort })}
                fullWidth
              />
            </Stack>
            <Stack direction="row" spacing={1}>
              <Button
                variant="contained"
                onClick={props.onSave}
                loading={busy === 'saving'}
                disabled={busy !== undefined}
              >
                Save
              </Button>
              <Button
                onClick={props.onTest}
                loading={busy === 'testing'}
                disabled={!hasKey || busy !== undefined}
              >
                Test
              </Button>
              <Button color="error" onClick={props.onRemoveKey} disabled={busy !== undefined}>
                {hasKey ? 'Remove key' : 'Cancel'}
              </Button>
            </Stack>
          </>
        )}
      </Stack>
    </Card>
  );
}
