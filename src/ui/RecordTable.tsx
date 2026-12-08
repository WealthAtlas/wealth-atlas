import {
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import { ReactNode } from 'react';

export interface RecordColumn {
  label: string;
  align?: 'right' | 'center';
}

export function RecordTable({
  columns,
  children,
}: {
  columns: RecordColumn[];
  children: ReactNode;
}) {
  return (
    <TableContainer component={Paper} variant="outlined">
      <Table
        size="small"
        sx={{
          // On a phone the table scrolls sideways rather than wrapping a date over three lines,
          // and the last column (the row's actions) stays pinned in view.
          '& th, & td': { whiteSpace: 'nowrap' },
          '& th:last-of-type, & td:last-of-type': {
            position: 'sticky',
            right: 0,
            bgcolor: 'background.paper',
          },
        }}
      >
        <TableHead>
          <TableRow sx={{ bgcolor: 'action.hover' }}>
            {columns.map(({ label, align }) => (
              <TableCell key={label} align={align ?? 'left'} sx={{ fontWeight: 'bold' }}>
                {label}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>{children}</TableBody>
      </Table>
    </TableContainer>
  );
}
