import { CalendarToday, Delete, Edit, EventRepeat } from '@mui/icons-material';
import {
  Box,
  Chip,
  ChipProps,
  IconButton,
  Stack,
  TableCell,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import { ReactNode } from 'react';
import { EMI } from '@/domain/entities/loans/EMI';
import { SIP } from '@/domain/entities/assets/SIP';
import { Currency } from '@/domain/entities/shared/Currency';
import { formatFrequency, Frequency } from '@/domain/entities/shared/Frequency';
import { UIUtils } from '../../utils/UIUtils';

const FREQUENCY_COLORS: Record<Frequency, ChipProps['color']> = {
  [Frequency.DAILY]: 'default',
  [Frequency.WEEKLY]: 'warning',
  [Frequency.BIWEEKLY]: 'warning',
  [Frequency.MONTHLY]: 'primary',
  [Frequency.QUARTERLY]: 'info',
  [Frequency.SEMI_ANNUALLY]: 'default',
  [Frequency.ANNUALLY]: 'success',
};

export interface ScheduleRowViewProps {
  noun: 'SIP' | 'EMI';
  icon: ReactNode;
  title: string;
  schedule: SIP | EMI;
  amount: number;
  currency: Currency;
  onEdit: () => void;
  onDelete: () => void;
}

export function ScheduleRowView({
  noun,
  icon,
  title,
  schedule,
  amount,
  currency,
  onEdit,
  onDelete,
}: ScheduleRowViewProps) {
  const now = new Date();
  const isActive = schedule.startDate <= now && (!schedule.endDate || now <= schedule.endDate);

  return (
    <TableRow sx={{ '&:hover': { backgroundColor: 'grey.50' } }}>
      {/* Name & Status */}
      <TableCell>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {icon}
            <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
              {title}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Chip
              size="small"
              label={isActive ? 'Active' : 'Inactive'}
              color={isActive ? 'success' : 'default'}
              variant="outlined"
            />
            <Chip
              size="small"
              label={formatFrequency(schedule.frequency)}
              color={FREQUENCY_COLORS[schedule.frequency]}
              variant="outlined"
              icon={<EventRepeat fontSize="small" />}
            />
          </Box>
        </Box>
      </TableCell>

      {/* Schedule Dates */}
      <TableCell>
        <Stack spacing={0.5}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <CalendarToday fontSize="small" sx={{ color: 'text.secondary' }} />
            <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
              {UIUtils.formatDateShort(schedule.startDate)}
            </Typography>
          </Box>
          {schedule.endDate && (
            <Typography variant="caption" color="text.secondary">
              Until {UIUtils.formatDateShort(schedule.endDate)}
            </Typography>
          )}
          {isActive && (
            <Typography variant="caption" color="primary" sx={{ fontWeight: 'medium' }}>
              Next: {UIUtils.formatDateShort(schedule.getNextOccurrenceDate())}
            </Typography>
          )}
        </Stack>
      </TableCell>

      {/* Amount */}
      <TableCell align="right">
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
          <Typography variant="body1" sx={{ fontWeight: 'bold', fontSize: '1.1rem' }}>
            {UIUtils.formatCurrency(amount, currency)}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            per {formatFrequency(schedule.frequency).toLowerCase()}
          </Typography>
        </Box>
      </TableCell>

      {/* Last Generated Info */}
      <TableCell>
        <Box sx={{ display: 'flex', flexDirection: 'column' }}>
          {schedule.lastGeneratedDate ? (
            <>
              <Typography variant="body2" color="text.secondary">
                Last generated:
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
                {UIUtils.formatDateShort(schedule.lastGeneratedDate)}
              </Typography>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
              Not generated yet
            </Typography>
          )}
        </Box>
      </TableCell>

      {/* Actions */}
      <TableCell align="center">
        <Box sx={{ display: 'flex', justifyContent: 'center', gap: 0.5 }}>
          <Tooltip title={`Edit ${noun} Schedule`}>
            <IconButton
              size="small"
              onClick={onEdit}
              aria-label={`edit ${noun.toLowerCase()} schedule`}
              color="primary"
            >
              <Edit fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title={`Delete ${noun} Schedule`}>
            <IconButton
              size="small"
              onClick={onDelete}
              aria-label={`delete ${noun.toLowerCase()} schedule`}
              color="error"
            >
              <Delete fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      </TableCell>
    </TableRow>
  );
}
