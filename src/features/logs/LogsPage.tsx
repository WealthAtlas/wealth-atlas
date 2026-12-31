import type { LogLevel, LogRow } from '@/shared/Logger';
import { PageShell } from '@/ui/PageShell';
import { Text } from '@/ui/Text';
import { TextInput } from '@/ui/TextInput';
import { UIUtils } from '@/ui/UIUtils';
import { Box, Button, ButtonBase, Card, FormControlLabel, Stack, Switch } from '@mui/material';

export interface LogsPageProps {
  /** Newest first. */
  rows: LogRow[];
  query: string;
  problemsOnly: boolean;
  openId: number | undefined;
  onQueryChange: (query: string) => void;
  onProblemsOnlyChange: (problemsOnly: boolean) => void;
  onToggle: (id: number) => void;
  onClear: () => void;
}

const COLOR: Record<LogLevel, string | undefined> = {
  info: undefined,
  warning: 'warning.main',
  error: 'error.main',
};

export function LogsPage(props: LogsPageProps) {
  return (
    <PageShell
      title="Logs"
      subtitle="What the app did in this tab, newest first. Nothing is saved: a reload starts again."
      actions={<Button onClick={props.onClear}>Clear</Button>}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        alignItems={{ sm: 'center' }}
        sx={{ mb: 2 }}
      >
        <TextInput
          type="search"
          size="small"
          label="Search"
          value={props.query}
          onChange={event => props.onQueryChange(event.target.value)}
          sx={{ maxWidth: { sm: 360 } }}
        />
        <FormControlLabel
          control={
            <Switch
              checked={props.problemsOnly}
              onChange={event => props.onProblemsOnlyChange(event.target.checked)}
            />
          }
          label="Problems only"
        />
      </Stack>
      <Card>
        {props.rows.length === 0 && (
          <Text kind="muted" sx={{ p: 2 }}>
            Nothing logged that fits.
          </Text>
        )}
        {props.rows.map(row => (
          <Row
            key={row.id}
            row={row}
            isOpen={row.id === props.openId}
            onToggle={() => props.onToggle(row.id)}
          />
        ))}
      </Card>
    </PageShell>
  );
}

function Row({ row, isOpen, onToggle }: { row: LogRow; isOpen: boolean; onToggle: () => void }) {
  const text = (
    <Text sx={{ color: COLOR[row.level], overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
      {row.detail && (isOpen ? '▾ ' : '▸ ')}
      {row.text}
    </Text>
  );
  return (
    <Box
      sx={{
        display: 'flex',
        gap: 2,
        px: 2,
        py: 1,
        borderBottom: 1,
        borderColor: 'divider',
        '&:last-of-type': { borderBottom: 0 },
      }}
    >
      <Text kind="muted" sx={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
        {UIUtils.formatTime(row.at)}
      </Text>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        {row.detail ? (
          <ButtonBase
            aria-expanded={isOpen}
            onClick={onToggle}
            sx={{ display: 'block', width: '100%', textAlign: 'left' }}
          >
            {text}
          </ButtonBase>
        ) : (
          text
        )}
        {isOpen && row.detail && (
          <Text
            kind="hint"
            component="pre"
            tabIndex={0}
            sx={{
              m: 0,
              mt: 1,
              maxHeight: 360,
              overflow: 'auto',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
              fontFamily: 'monospace',
            }}
          >
            {row.detail}
          </Text>
        )}
      </Box>
    </Box>
  );
}
