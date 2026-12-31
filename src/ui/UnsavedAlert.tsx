import { Alert, Box, Button } from '@mui/material';
import type { Unsaved } from './useReplacing';

/** The one way past a backup that failed before everything is replaced. */
export function UnsavedAlert({ unsaved, busy }: { unsaved: Unsaved | undefined; busy: boolean }) {
  if (!unsaved) return null;
  return (
    <Alert severity="error" sx={{ mt: 1 }}>
      {unsaved.why}
      <Box sx={{ mt: 1 }}>
        <Button variant="outlined" loading={busy} onClick={unsaved.onAnyway}>
          Replace it anyway
        </Button>
      </Box>
    </Alert>
  );
}
