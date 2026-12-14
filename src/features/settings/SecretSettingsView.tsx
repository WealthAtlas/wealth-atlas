import { Delete } from '@mui/icons-material';
import { Button, IconButton, List, ListItem, ListItemText, Paper, Stack } from '@mui/material';
import { Text } from '@/ui/Text';
import { TextInput } from '@/ui/TextInput';

export interface SecretSettingsViewProps {
  names: string[];
  name: string;
  value: string;
  nameError: string | undefined;
  /** The typed name is already saved, so saving overwrites its value. */
  replaces: boolean;
  isSaving: boolean;
  onNameChange: (name: string) => void;
  onValueChange: (value: string) => void;
  onSave: () => void;
  onDelete: (name: string) => void;
}

export function SecretSettingsView(props: SecretSettingsViewProps) {
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
      <Stack spacing={2}>
        <Text kind="title">Secrets</Text>
        <Text kind="muted">
          API keys your value scripts read as secrets.NAME. A saved value is never shown again.
          Claude can read your asset scripts, so a key still typed into one is visible to it until
          you save it here. Secrets sync between your devices and are included in exported backups.
        </Text>
        {props.names.length > 0 && (
          <List dense disablePadding>
            {props.names.map(name => (
              <ListItem
                key={name}
                disableGutters
                secondaryAction={
                  <IconButton
                    edge="end"
                    size="small"
                    aria-label={`Delete ${name}`}
                    onClick={() => props.onDelete(name)}
                  >
                    <Delete fontSize="small" />
                  </IconButton>
                }
              >
                <ListItemText primary={name} />
              </ListItem>
            ))}
          </List>
        )}
        <TextInput
          label="Name"
          placeholder="ALPHA_VANTAGE_KEY"
          value={props.name}
          onChange={event => props.onNameChange(event.target.value.trim())}
          errorText={props.nameError}
          autoComplete="off"
          fullWidth
        />
        <TextInput
          label="Value"
          type="password"
          value={props.value}
          onChange={event => props.onValueChange(event.target.value)}
          autoComplete="off"
          fullWidth
        />
        <Button
          variant="contained"
          onClick={props.onSave}
          disabled={
            props.isSaving || !props.name || !props.value.trim() || Boolean(props.nameError)
          }
          sx={{ alignSelf: 'flex-start' }}
        >
          {props.replaces ? 'Replace' : 'Save'}
        </Button>
      </Stack>
    </Paper>
  );
}
