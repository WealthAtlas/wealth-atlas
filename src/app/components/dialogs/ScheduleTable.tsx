import { Box, Typography } from '@mui/material';
import { ReactNode } from 'react';
import { RecordTable } from './RecordTable';

export interface ScheduleTableProps {
  noun: 'SIP' | 'EMI';
  count: number;
  children: ReactNode;
}

export function ScheduleTable({ noun, count, children }: ScheduleTableProps) {
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="h6" gutterBottom>
        Active {noun} Schedules ({count})
      </Typography>
      <RecordTable
        columns={[
          { label: `${noun} Details` },
          { label: 'Schedule' },
          { label: 'Amount', align: 'right' },
          { label: 'Status' },
          { label: 'Actions', align: 'center' },
        ]}
      >
        {children}
      </RecordTable>
    </Box>
  );
}
