import { Add } from '@mui/icons-material';
import { Box, Button, Typography } from '@mui/material';
import { ReactNode } from 'react';

export interface EmptyStateProps {
  title: string;
  children: ReactNode;
  /** The action that fills the space, named for what it does ("Add asset"). */
  actionLabel?: string;
  onAction?: () => void;
  /** Fixed height, for a chart's empty frame so the layout does not jump. */
  height?: number;
}

/** An empty list or chart: what is missing and the one action that fixes it. */
export function EmptyState({ title, children, actionLabel, onAction, height }: EmptyStateProps) {
  return (
    <Box
      sx={{
        textAlign: 'center',
        py: height ? 0 : 6,
        px: 2,
        height,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        border: 1,
        borderColor: 'divider',
        borderStyle: 'dashed',
        borderRadius: 3,
      }}
    >
      <Typography variant="h6" component="p" gutterBottom>
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 420 }}>
        {children}
      </Typography>
      {actionLabel && onAction && (
        <Button variant="contained" startIcon={<Add />} onClick={onAction} sx={{ mt: 2 }}>
          {actionLabel}
        </Button>
      )}
    </Box>
  );
}
