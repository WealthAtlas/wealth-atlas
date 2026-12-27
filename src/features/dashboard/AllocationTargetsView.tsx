import { formatShare } from '@/shared/NumberFormat';
import { Text } from '@/ui/Text';
import { UIUtils } from '@/ui/UIUtils';
import { Box, Stack } from '@mui/material';
import { Dashboard } from './DashboardService';

/** Each asset class's share as a bar, with a mark where its target is: the gap is the point. */
export function AllocationTargetsView({ drift }: { drift: NonNullable<Dashboard['drift']> }) {
  const rows = [
    ...drift.rows,
    ...drift.untargeted.map(row => ({ ...row, targetPercent: undefined, action: 'hold' as const })),
  ];

  return (
    <Stack spacing={2}>
      {rows.map(row => (
        <Box key={row.category}>
          <Stack direction="row" justifyContent="space-between" spacing={2} sx={{ mb: 0.5 }}>
            <Text fontWeight={600}>{row.category}</Text>
            <Text
              color={row.action === 'hold' ? 'text.secondary' : 'warning.main'}
              sx={{ textAlign: 'right' }}
            >
              {row.targetPercent === undefined
                ? `${formatShare(row.actualPercent)}, no target`
                : `${formatShare(row.actualPercent)} of ${formatShare(row.targetPercent)} target`}
              {'adjustmentAmount' in row &&
                row.action !== 'hold' &&
                `, ${UIUtils.formatValue(Math.abs(row.adjustmentAmount), drift.currency)} ${
                  row.action === 'buy' ? 'under' : 'over'
                }`}
            </Text>
          </Stack>
          <Box
            aria-hidden
            sx={{ position: 'relative', height: 8, borderRadius: 1, bgcolor: 'action.hover' }}
          >
            <Box
              sx={{
                width: `${row.actualPercent}%`,
                height: '100%',
                borderRadius: 1,
                bgcolor: row.action === 'hold' ? 'primary.main' : 'warning.main',
              }}
            />
            {row.targetPercent !== undefined && (
              <Box
                sx={{
                  position: 'absolute',
                  left: `${row.targetPercent}%`,
                  top: -4,
                  width: 2,
                  height: 16,
                  ml: '-1px',
                  bgcolor: 'text.primary',
                }}
              />
            )}
          </Box>
        </Box>
      ))}
    </Stack>
  );
}
