import type { ClaudeSettings } from '@/platform/Claude';
import { SelectField } from '@/ui/SelectField';
import { Text } from '@/ui/Text';
import { TextInput } from '@/ui/TextInput';
import { Button, Link, Stack } from '@mui/material';
import { SettingsCard } from './SettingsCard';

export interface AskClaudeSettingsViewProps {
  draft: ClaudeSettings;
  models: string[];
  efforts: string[];
  /** The runner is on, so Claude can be asked. */
  isReady: boolean;
  isTesting: boolean;
  onChange: (change: Partial<ClaudeSettings>) => void;
  onSave: () => void;
  onTest: () => void;
  onSetUpRunner: () => void;
}

const options = (values: string[]) => values.map(value => ({ value, label: value }));

export function AskClaudeSettingsView(props: AskClaudeSettingsViewProps) {
  const { draft, onChange, isTesting } = props;
  return (
    <SettingsCard
      title="Ask Claude in the app"
      about="Checks a holding, goal or loan on the web and reviews your investments, through Claude Code on this Mac. Claude gets what the items are and the “Review rules” of your plan, never amounts. “Claude in terminal” opens the same command. These settings stay in this browser."
    >
      {!props.isReady && (
        <Text>
          It needs the wealth-runner:{' '}
          <Link component="button" onClick={props.onSetUpRunner}>
            set it up
          </Link>{' '}
          first.
        </Text>
      )}
      <TextInput
        label="Command"
        value={draft.command}
        onChange={event => onChange({ command: event.target.value })}
        helperText="Such as claude-sahaj, or claude-personal --provider anthropic. A program, not an alias"
      />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <SelectField
          label="Model"
          value={draft.model}
          options={options(props.models)}
          onValueChange={model => onChange({ model })}
        />
        <SelectField
          label="Effort"
          value={draft.effort}
          options={options(props.efforts)}
          onValueChange={effort => onChange({ effort })}
          helperText="More takes longer and uses more of your limit"
        />
      </Stack>
      <Stack direction="row" spacing={1}>
        <Button variant="contained" onClick={props.onSave} disabled={isTesting}>
          Save
        </Button>
        <Button onClick={props.onTest} loading={isTesting} disabled={!props.isReady}>
          Save and test
        </Button>
      </Stack>
    </SettingsCard>
  );
}
