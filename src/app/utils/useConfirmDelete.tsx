import { ConfirmDeleteDialog } from '@/app/components/dialogs/ConfirmDeleteDialog';
import { ReactNode, useCallback, useState } from 'react';

interface PendingDelete {
  title: string;
  message: ReactNode;
  run: () => void;
}

/**
 * Puts a confirmation in front of a delete. For containers: the callback they
 * hand a view becomes `id => confirmDelete(title, message, () => remove(id))`,
 * and they render the returned dialog. No delete in the app happens on one click.
 */
export function useConfirmDelete() {
  const [open, setOpen] = useState(false);
  // Kept after closing so the text does not blank out during the exit fade.
  const [pending, setPending] = useState<PendingDelete>();

  const confirmDelete = useCallback((title: string, message: ReactNode, run: () => void) => {
    setPending({ title, message, run });
    setOpen(true);
  }, []);

  const dialog = (
    <ConfirmDeleteDialog
      open={open}
      title={pending?.title ?? ''}
      onCancel={() => setOpen(false)}
      onConfirm={() => {
        setOpen(false);
        pending?.run();
      }}
    >
      {pending?.message}
    </ConfirmDeleteDialog>
  );

  return [confirmDelete, dialog] as const;
}
