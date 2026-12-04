import {
  Button,
  ButtonProps,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import { ReactNode } from 'react';

export interface FormDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  /** Names the record the form belongs to. */
  tag?: string;
  maxWidth?: 'sm' | 'md';
  isSubmitting: boolean;
  canSubmit: boolean;
  submitLabel: string;
  submittingLabel?: string;
  submitIcon?: ReactNode;
  submitColor?: ButtonProps['color'];
  /** Rules off the buttons, for a form long enough to scroll under them. */
  actionsDivider?: boolean;
  onClose: () => void;
  onSubmit: () => void;
  children: ReactNode;
}

export function FormDialog({
  open,
  title,
  subtitle,
  icon,
  tag,
  maxWidth = 'md',
  isSubmitting,
  canSubmit,
  submitLabel,
  submittingLabel = 'Saving...',
  submitIcon,
  submitColor = 'primary',
  actionsDivider = false,
  onClose,
  onSubmit,
  children,
}: FormDialogProps) {
  return (
    <Dialog
      open={open}
      // Closing mid-save would hide whether it worked.
      onClose={() => !isSubmitting && onClose()}
      fullWidth
      maxWidth={maxWidth}
      PaperProps={{ sx: { borderRadius: 2 } }}
    >
      <DialogTitle sx={{ pb: 1 }}>
        <Stack direction="row" alignItems="center" spacing={1}>
          {icon}
          <Typography variant="h6" component="span">
            {title}
          </Typography>
          {tag && <Chip label={tag} color="primary" variant="outlined" size="small" />}
        </Stack>
        {subtitle && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {subtitle}
          </Typography>
        )}
      </DialogTitle>

      <DialogContent>{children}</DialogContent>

      <DialogActions
        sx={{
          p: 2.5,
          pt: actionsDivider ? 2.5 : 1.5,
          borderTop: actionsDivider ? 1 : 0,
          borderColor: 'divider',
        }}
      >
        <Button onClick={onClose} disabled={isSubmitting} color="inherit" size="large">
          Cancel
        </Button>
        <Button
          onClick={onSubmit}
          disabled={isSubmitting || !canSubmit}
          variant="contained"
          color={submitColor}
          startIcon={submitIcon}
          size="large"
          sx={{ minWidth: 140 }}
        >
          {isSubmitting ? submittingLabel : submitLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
