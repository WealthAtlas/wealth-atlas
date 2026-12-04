import { PageShell } from '@/app/components/common/PageShell';
import { StatRow } from '@/app/components/common/StatRow';
import { UIUtils } from '@/app/utils/UIUtils';
import { DecisionAction, DecisionStatus } from '@/domain/entities/journal/DecisionEntry';
import { Currency } from '@/domain/entities/shared/Currency';
import { DecisionEntry } from '@/domain/entities/journal/DecisionEntry';
import { DecisionReview, JournalSummary } from '@/domain/journal/DecisionReview';
import { Delete } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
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
  entries: { entry: DecisionEntry; review: DecisionReview }[];
  summary: JournalSummary;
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

const VERDICT_LABELS: Record<string, { label: string; colour: 'success' | 'error' | 'default' }> = {
  'direction-right': { label: 'Reasoning held up', colour: 'success' },
  'direction-wrong': { label: 'Reasoning did not hold', colour: 'error' },
  'too-soon': { label: 'Too soon to judge', colour: 'default' },
  'not-directional': { label: 'No directional claim', colour: 'default' },
  inconclusive: { label: 'Benchmark barely moved', colour: 'default' },
  'no-evidence': { label: 'No benchmark recorded', colour: 'default' },
};

const ACTION_LABELS: Record<DecisionAction, string> = { buy: 'Buy', sell: 'Sell', hold: 'Hold' };

const STATUS_LABELS: Record<DecisionStatus, string> = {
  acted: 'Acted on it',
  proposed: 'Considering',
  declined: 'Decided against',
};

export function DecisionJournalPage({
  entries,
  summary,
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
      subtitle="Record what you decided and why, with the figures you were looking at. Months later this shows whether the reasoning held up — the only way to tell useful advice from confident-sounding noise."
    >
      {summary.scoredCount > 0 && (
        <StatRow
          stats={[
            { label: 'Reasoning held up', value: `${summary.hitRatePercent}%` },
            { label: 'Right', value: summary.rightCount, color: 'success.main' },
            { label: 'Wrong', value: summary.wrongCount, color: 'error.main' },
            { label: 'Recorded', value: summary.entryCount },
          ]}
        />
      )}
      {summary.scoredCount === 0 && summary.entryCount > 0 && (
        <Alert severity="info" sx={{ mb: 3 }}>
          {summary.entryCount} recorded, none old enough to judge yet. A decision is scored once it
          is at least 90 days old and made a directional call.
        </Alert>
      )}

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

      <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
        Past decisions
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        A verdict compares the category benchmark then with the benchmark now, so it scores the
        reasoning rather than what you earned — that depends on what you bought and when.
      </Typography>

      {isLoading && <Skeleton variant="rounded" height={140} sx={{ borderRadius: 3 }} />}
      {!isLoading && entries.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          Nothing recorded yet.
        </Typography>
      )}

      <Stack spacing={2}>
        {entries.map(({ entry, review }) => {
          const verdict = VERDICT_LABELS[review.verdict] ?? {
            label: review.verdict,
            colour: 'default' as const,
          };
          return (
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
                    <Chip size="small" color={verdict.colour} label={verdict.label} />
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

                  <Divider />

                  <Typography variant="caption" color="text.secondary">
                    {review.benchmarkChangePercent === undefined
                      ? `${review.daysSince} days ago. No benchmark was recorded.`
                      : `${review.daysSince} days ago. Benchmark ${
                          review.benchmarkChangePercent >= 0 ? 'up' : 'down'
                        } ${Math.abs(review.benchmarkChangePercent)}% since.`}
                    {entry.evidence.driftPercent !== undefined &&
                      ` It was ${entry.evidence.driftPercent > 0 ? '+' : ''}${entry.evidence.driftPercent} points off target.`}
                    {entry.evidence.sentimentLabel &&
                      ` News sentiment was ${entry.evidence.sentimentLabel}.`}
                  </Typography>

                  {entry.reviewNote && (
                    <Typography variant="body2" color="text.secondary">
                      Note: {entry.reviewNote}
                    </Typography>
                  )}
                </Stack>
              </CardContent>
            </Card>
          );
        })}
      </Stack>
    </PageShell>
  );
}
