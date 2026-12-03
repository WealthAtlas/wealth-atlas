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
      <Table size="small">
        <TableHead>
          <TableRow sx={{ backgroundColor: 'grey.50' }}>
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
