import { TextInput } from '@/ui/TextInput';
import { Button, Stack } from '@mui/material';
import { ReactNode, useState } from 'react';

/** The field for a key or code that is copied once from a file on this Mac. */
export function PastedSecret({
  label,
  file,
  busy,
  onSave,
  children,
}: {
  label: string;
  /** Where it is, as a terminal takes it. */
  file: string;
  busy?: boolean;
  onSave: (value: string) => void;
  /** Beside the button. */
  children?: ReactNode;
}) {
  const [value, setValue] = useState('');
  return (
    <>
      <TextInput
        type="password"
        label={label}
        value={value}
        onChange={event => setValue(event.target.value)}
        helperText={
          <>
            Copy it in a terminal: <code>pbcopy &lt; {file}</code>
          </>
        }
        autoComplete="off"
      />
      <Stack direction="row" spacing={1}>
        <Button
          variant="contained"
          onClick={() => onSave(value)}
          loading={busy ?? false}
          disabled={!value.trim()}
        >
          Turn on
        </Button>
        {children}
      </Stack>
    </>
  );
}
