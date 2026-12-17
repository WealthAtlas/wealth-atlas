import { Text } from '@/ui/Text';
import { UIUtils } from '@/ui/UIUtils';
import { formatShare } from '@/shared/NumberFormat';
import { DriftRow } from '@/features/wealth';
import { Delete, PieChart } from '@mui/icons-material';
import {
  Alert,
  Button,
  Chip,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import { NumberField } from '@/ui/NumberField';
import { TextInput } from '@/ui/TextInput';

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
  newClass: string;
  canAdd: boolean;
  onNewClassChange: (name: string) => void;
  onAdd: () => void;
  onRemove: (category: string) => void;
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
  newClass,
  canAdd,
  onNewClassChange,
  onAdd,
  onRemove,
  onSave,
  onRevert,
}: TargetAllocationSettingsViewProps) {
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
      <Stack spacing={2}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <PieChart />
          <Text kind="title">Target Allocation</Text>
          <Chip
            size="small"
            label={`${formatShare(totalPercent)} allocated`}
            color={totalPercent > 100 ? 'error' : totalPercent === 100 ? 'success' : 'default'}
          />
        </Stack>

        <Text kind="muted">
          Your asset classes, and the share of your portfolio you intend to hold in each. Leave a
          target blank to keep a class out of the policy; enter 0 to say you deliberately want none
          of it. A class can be removed once no asset uses it. The band is how far a class may drift
          before it is worth acting on. Holdings marked &ldquo;leave out of target allocation&rdquo;
          (inherited land, jewellery) are not counted.
        </Text>

        {!hasSavedPolicy && (
          <Alert severity="info">
            No target is set yet, so nothing can be called over- or under-weight.
          </Alert>
        )}

        <TableContainer>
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
                  {/* Remove sits by the name: on a phone the right-hand columns are scrolled out of view. */}
                  <TableCell sx={{ pl: 0 }}>
                    <Stack direction="row" alignItems="center" spacing={0.5}>
                      <IconButton
                        size="small"
                        aria-label={`Remove ${row.category}`}
                        onClick={() => onRemove(row.category)}
                      >
                        <Delete fontSize="small" />
                      </IconButton>
                      <span>{row.category}</span>
                    </Stack>
                  </TableCell>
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
                      sx={{ width: 110, '& input': { textAlign: 'right' } }}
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
                      sx={{ width: 110, '& input': { textAlign: 'right' } }}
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
        </TableContainer>

        <Stack
          component="form"
          direction="row"
          spacing={1}
          alignItems="center"
          onSubmit={event => {
            event.preventDefault();
            if (canAdd) onAdd();
          }}
        >
          <TextInput
            size="small"
            label="New asset class"
            value={newClass}
            onChange={event => onNewClassChange(event.target.value)}
            sx={{ maxWidth: 280 }}
          />
          <Button type="submit" disabled={!canAdd}>
            Add
          </Button>
        </Stack>

        {issues.length > 0 && (
          <Alert severity="warning">
            <Stack>
              {issues.map(issue => (
                <Text key={issue}>{issue}</Text>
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
            Save
          </Button>
          <Button variant="outlined" onClick={onRevert} disabled={!isDirty || isSaving}>
            Revert
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
}
