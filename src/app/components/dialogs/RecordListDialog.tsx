import { Add, Close } from '@mui/icons-material';
import {
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Typography,
} from '@mui/material';
import { ReactNode } from 'react';

export interface RecordListDialogProps {
  open: boolean;
  title: string;
  addLabel: string;
  isEmpty: boolean;
  emptyTitle: string;
  emptyText: string;
  emptyAddLabel: string;
  onAdd: () => void;
  onClose: () => void;
  children: ReactNode;
}

export function RecordListDialog({
  open,
  title,
  addLabel,
  isEmpty,
  emptyTitle,
  emptyText,
  emptyAddLabel,
  onAdd,
  onClose,
  children,
}: RecordListDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xl" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6" component="span">
            {title}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button variant="contained" startIcon={<Add />} onClick={onAdd} size="small">
              {addLabel}
            </Button>
            <IconButton onClick={onClose} size="small" aria-label="close">
              <Close />
            </IconButton>
          </Box>
        </Box>
      </DialogTitle>
      <DialogContent>
        {isEmpty ? (
          <Box sx={{ textAlign: 'center', py: 4 }}>
            <Typography variant="h6" gutterBottom>
              {emptyTitle}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {emptyText}
            </Typography>
            <Button variant="contained" startIcon={<Add />} onClick={onAdd}>
              {emptyAddLabel}
            </Button>
          </Box>
        ) : (
          children
        )}
      </DialogContent>
    </Dialog>
  );
}
