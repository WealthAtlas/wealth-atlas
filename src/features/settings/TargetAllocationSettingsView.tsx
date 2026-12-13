import { UIUtils } from '@/ui/UIUtils';
import { formatShare } from '@/shared/NumberFormat';
import { DriftRow } from '@/features/wealth';
import { PieChart } from '@mui/icons-material';
import {
  Alert,
  Button,
  Chip,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { NumberField } from '@/ui/NumberField';

export interface TargetAllocationRow {
  category: string;
  /** As typed. Empty means this class is not part of the policy. */
  targetPercent: string;
  bandPercent: string;
  /** Share of the portfolio actually held, when anything is held. */
  actualPercent?: number;
  /** Present only for categories the saved policy covers. */
  drift?: DriftRow;
}

export interface TargetAllocationSettingsViewProps {
  rows: TargetAllocationRow[];
  /** Sum of the targets as typed, so an over-100 total is visible immediately. */
  totalPercent: number;
  issues: string[];
  isDirty: boolean;
  isSaving: boolean;
  hasSavedPolicy: boolean;
  currency: string;
  onChange: (category: string, field: 'targetPercent' | 'bandPercent', value: string) => void;
  onSave: () => void;
  onRevert: () => void;
}

export function TargetAllocationSettingsView({
  rows,
  totalPercent,
  issues,
  isDirty,
  isSaving,
  hasSavedPolicy,
  currency,
  onChange,
  onSave,
  onRevert,
}: TargetAllocationSettingsViewProps) {
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
      <Stack spacing={2}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <PieChart />
          <Typography variant="h6">Target Allocation</Typography>
          <Chip
            size="small"
            label={`${formatShare(totalPercent)} allocated`}
            color={totalPercent > 100 ? 'error' : totalPercent === 100 ? 'success' : 'default'}
          />
        </Stack>

        <Typography variant="body2" color="text.secondary">
          The share of your portfolio you intend to hold in each asset class. Leave a class blank to
          keep it out of the policy; enter 0 to say you deliberately want none of it. The band is
          how far a class may drift before it is worth acting on. Holdings marked &ldquo;leave out
          of target allocation&rdquo; (inherited land, jewellery) are not counted.
        </Typography>

        {!hasSavedPolicy && (
          <Alert severity="info">
            No target is set yet, so nothing can be called over- or under-weight.
          </Alert>
        )}

        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Asset class</TableCell>
              <TableCell align="right">Target %</TableCell>
              <TableCell align="right">Band %</TableCell>
              <TableCell align="right">Held %</TableCell>
              <TableCell align="right">To reach target</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map(row => (
              <TableRow key={row.category}>
                <TableCell>{row.category}</TableCell>
                <TableCell align="right">
                  <NumberField
                    decimals={2}
                    suffix="%"
                    value={row.targetPercent === '' ? undefined : Number(row.targetPercent)}
                    onValueChange={value =>
                      onChange(
                        row.category,
                        'targetPercent',
                        value === undefined ? '' : String(value)
                      )
                    }
                    sx={{ width: 90 }}
                  />
                </TableCell>
                <TableCell align="right">
                  <NumberField
                    decimals={2}
                    suffix="%"
                    value={row.bandPercent === '' ? undefined : Number(row.bandPercent)}
                    onValueChange={value =>
                      onChange(
                        row.category,
                        'bandPercent',
                        value === undefined ? '' : String(value)
                      )
                    }
                    sx={{ width: 90 }}
                    disabled={row.targetPercent.trim() === ''}
                  />
                </TableCell>
                <TableCell align="right">{formatShare(row.actualPercent)}</TableCell>
                <TableCell align="right">
                  {row.drift === undefined || row.drift.action === 'hold' ? (
                    row.drift === undefined ? (
                      '—'
                    ) : (
                      <Chip size="small" label="On target" color="success" variant="outlined" />
                    )
                  ) : (
                    <Chip
                      size="small"
                      color={row.drift.action === 'buy' ? 'primary' : 'warning'}
                      label={`${row.drift.action === 'buy' ? 'Buy' : 'Sell'} ${UIUtils.formatValue(
                        Math.abs(row.drift.adjustmentAmount),
                        currency
                      )}`}
                    />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {issues.length > 0 && (
          <Alert severity="warning">
            <Stack>
              {issues.map(issue => (
                <Typography key={issue} variant="body2">
                  {issue}
                </Typography>
              ))}
            </Stack>
          </Alert>
        )}

        <Stack direction="row" spacing={1}>
          <Button
            variant="contained"
            onClick={onSave}
            disabled={!isDirty || isSaving || issues.length > 0}
          >
            Save Allocation
          </Button>
          <Button variant="outlined" onClick={onRevert} disabled={!isDirty || isSaving}>
            Revert
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
}
