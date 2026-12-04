import { PageShell } from '@/app/components/common/PageShell';
import { UIUtils } from '@/app/utils/UIUtils';
import { DecisionAction, DecisionStatus } from '@/domain/entities/journal/DecisionEntry';
import { Currency } from '@/domain/entities/shared/Currency';
import { DecisionEntry } from '@/domain/entities/journal/DecisionEntry';
import { Delete } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  IconButton,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';

export interface DecisionDraft {
  category: string;
  action: string;
  status: string;
  amount: string;
  rationale: string;
}

export interface DecisionJournalPageProps {
  entries: DecisionEntry[];
  categories: string[];
  draft: DecisionDraft;
  draftIssues: string[];
  isSaving: boolean;
  isLoading: boolean;
  currency: Currency;
  /** Evidence that will be frozen into the entry, described for the user. */
  evidencePreview: string[];
  onDraftChange: (field: keyof DecisionDraft, value: string) => void;
  onRecord: () => void;
  onDelete: (id: number) => void;
}

const ACTION_LABELS: Record<DecisionAction, string> = { buy: 'Buy', sell: 'Sell', hold: 'Hold' };

const STATUS_LABELS: Record<DecisionStatus, string> = {
  acted: 'Acted on it',
  proposed: 'Considering',
  declined: 'Decided against',
};

export function DecisionJournalPage({
  entries,
  categories,
  draft,
  draftIssues,
  isSaving,
  isLoading,
  currency,
  evidencePreview,
  onDraftChange,
  onRecord,
  onDelete,
}: DecisionJournalPageProps) {
  return (
    <PageShell
      title="Decision journal"
      subtitle="Record what you decided and why, with the figures you were looking at. So you can look back at the reasoning later."
    >
      <Paper variant="outlined" sx={{ p: 3, mb: 4 }}>
        <Stack spacing={2}>
          <Typography variant="h6" component="h2">
            Record a decision
          </Typography>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <TextField
              select
              fullWidth
              label="Category"
              value={draft.category}
              onChange={event => onDraftChange('category', event.target.value)}
            >
              {categories.map(category => (
                <MenuItem key={category} value={category}>
                  {category}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              fullWidth
              label="Decision"
              value={draft.action}
              onChange={event => onDraftChange('action', event.target.value)}
            >
              <MenuItem value="buy">Buy</MenuItem>
              <MenuItem value="sell">Sell</MenuItem>
              <MenuItem value="hold">Hold</MenuItem>
            </TextField>
            <TextField
              select
              fullWidth
              label="Outcome"
              value={draft.status}
              onChange={event => onDraftChange('status', event.target.value)}
            >
              <MenuItem value="acted">Acted on it</MenuItem>
              <MenuItem value="proposed">Considering</MenuItem>
              <MenuItem value="declined">Decided against</MenuItem>
            </TextField>
            <TextField
              fullWidth
              label={`Amount (${currency})`}
              value={draft.amount}
              onChange={event => onDraftChange('amount', event.target.value)}
              inputProps={{ inputMode: 'decimal' }}
              disabled={draft.action === 'hold'}
            />
          </Stack>

          <TextField
            fullWidth
            multiline
            minRows={2}
            label="Why?"
            placeholder="What made this the right call, in your own words."
            value={draft.rationale}
            onChange={event => onDraftChange('rationale', event.target.value)}
            helperText="Required — an entry with no reasoning cannot be reviewed later."
          />

          {evidencePreview.length > 0 && (
            <Alert severity="info">
              <Typography variant="body2" gutterBottom>
                These figures will be frozen into the entry:
              </Typography>
              {evidencePreview.map(line => (
                <Typography key={line} variant="body2">
                  • {line}
                </Typography>
              ))}
            </Alert>
          )}

          {draftIssues.length > 0 && (
            <Alert severity="warning">
              <Stack>
                {draftIssues.map(issue => (
                  <Typography key={issue} variant="body2">
                    {issue}
                  </Typography>
                ))}
              </Stack>
            </Alert>
          )}

          <Button
            variant="contained"
            onClick={onRecord}
            disabled={isSaving || draft.rationale.trim() === ''}
            sx={{ alignSelf: 'flex-start' }}
          >
            Record decision
          </Button>
        </Stack>
      </Paper>

      <Typography variant="h6" component="h2" sx={{ mb: 2 }}>
        Past decisions
      </Typography>

      {isLoading && <Skeleton variant="rounded" height={140} sx={{ borderRadius: 3 }} />}
      {!isLoading && entries.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          Nothing recorded yet.
        </Typography>
      )}

      <Stack spacing={2}>
        {entries.map(entry => (
          <Card key={entry.id} variant="outlined">
            <CardContent>
              <Stack spacing={1}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Chip
                    size="small"
                    color={
                      entry.action === 'buy'
                        ? 'primary'
                        : entry.action === 'sell'
                          ? 'warning'
                          : 'default'
                    }
                    label={ACTION_LABELS[entry.action]}
                  />
                  <Typography variant="subtitle1" fontWeight={600}>
                    {entry.category}
                  </Typography>
                  {entry.amount !== undefined && (
                    <Typography variant="subtitle1">
                      {UIUtils.formatCurrency(entry.amount, entry.currency)}
                    </Typography>
                  )}
                  <Box sx={{ flexGrow: 1 }} />
                  <Tooltip title="Delete">
                    <IconButton
                      size="small"
                      aria-label="Delete decision"
                      onClick={() => entry.id !== undefined && onDelete(entry.id)}
                    >
                      <Delete fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Stack>

                <Typography variant="body2" color="text.secondary">
                  {/* createdAt is an instant, not a calendar day: show the user's own date. */}
                  {entry.createdAt.toLocaleDateString(undefined, { dateStyle: 'medium' })},{' '}
                  {STATUS_LABELS[entry.status].toLowerCase()}
                </Typography>

                <Typography variant="body2">{entry.rationale}</Typography>

                {entry.evidence.driftPercent !== undefined && (
                  <Typography variant="caption" color="text.secondary">
                    It was {entry.evidence.driftPercent > 0 ? '+' : ''}
                    {entry.evidence.driftPercent} points off target.
                  </Typography>
                )}

                {entry.reviewNote && (
                  <Typography variant="body2" color="text.secondary">
                    Note: {entry.reviewNote}
                  </Typography>
                )}
              </Stack>
            </CardContent>
          </Card>
        ))}
      </Stack>
    </PageShell>
  );
}
