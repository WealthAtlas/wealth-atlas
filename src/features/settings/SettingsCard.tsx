import { Text } from '@/ui/Text';
import { Card, Chip, Stack } from '@mui/material';
import { ReactNode } from 'react';

/** Whether something works. `stopped`: it needs the user. Never green: that is a gain. */
export interface SettingsStatus {
  is: 'on' | 'off' | 'stopped';
  label: string;
}

const COLOR = { on: 'primary', off: 'default', stopped: 'warning' } as const;

/** One subject of a settings section: its title, whether it is on, what it does and its controls. */
export function SettingsCard({
  title,
  status,
  about,
  children,
}: {
  title: string;
  status?: SettingsStatus | undefined;
  about: string;
  children: ReactNode;
}) {
  return (
    <Card sx={{ p: { xs: 2, sm: 3 }, mb: 2 }}>
      <Stack spacing={2}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Text kind="title" component="h2">
            {title}
          </Text>
          {status && <Chip size="small" label={status.label} color={COLOR[status.is]} />}
        </Stack>
        <Text kind="muted">{about}</Text>
        {children}
      </Stack>
    </Card>
  );
}
