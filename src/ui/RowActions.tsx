import { Delete, Edit } from '@mui/icons-material';
import { IconButton, Tooltip } from '@mui/material';

/** A record's edit and delete buttons. `subject` names it for screen readers ("Edit payment"). */
export function RowActions({
  subject,
  onEdit,
  onDelete,
}: {
  subject: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <>
      <Tooltip title="Edit">
        <IconButton size="small" onClick={onEdit} aria-label={`Edit ${subject}`}>
          <Edit fontSize="small" />
        </IconButton>
      </Tooltip>
      <Tooltip title="Delete">
        <IconButton size="small" onClick={onDelete} aria-label={`Delete ${subject}`}>
          <Delete fontSize="small" />
        </IconButton>
      </Tooltip>
    </>
  );
}
