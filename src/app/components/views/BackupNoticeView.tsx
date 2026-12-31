import { UIUtils } from '@/ui/UIUtils';
import { Alert, Box, Button } from '@mui/material';

interface BackupNoticeViewProps {
  /** Of the copy that an empty browser can take. */
  copyAt: string | undefined;
  error: string | undefined;
  restoring: boolean;
  onRestore: (at: string) => void;
}

export function BackupNoticeView({ copyAt, error, restoring, onRestore }: BackupNoticeViewProps) {
  if (!copyAt && !error) return null;
  return (
    <Box sx={{ maxWidth: 1360, mx: 'auto', px: { xs: 2, sm: 3, lg: 6 }, pt: 2 }}>
      {copyAt ? (
        <Alert
          severity="info"
          action={
            <Button color="inherit" loading={restoring} onClick={() => onRestore(copyAt)}>
              Restore
            </Button>
          }
        >
          There are no records in this browser, but there is a copy on this Mac of{' '}
          {UIUtils.formatTimestamp(new Date(copyAt))}.
        </Alert>
      ) : (
        <Alert severity="warning">Your last changes are not backed up to this Mac: {error}</Alert>
      )}
    </Box>
  );
}
