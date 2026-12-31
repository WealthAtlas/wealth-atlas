import { Text } from '@/ui/Text';
import { UIUtils } from '@/ui/UIUtils';
import { ExpandMore } from '@mui/icons-material';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Button,
  Chip,
  Card,
  Skeleton,
  Stack,
  useMediaQuery,
} from '@mui/material';
import { TextInput } from '@/ui/TextInput';
import { InsightCard } from '@/ui/InsightCard';
import { IInsight } from '@/shared/Insight';
import { PageShell } from '@/ui/PageShell';
import { PlanVersion } from './PlanVersion';

export interface PlanPageProps {
  text: string;
  note: string;
  issues: string[];
  canSave: boolean;
  isDirty: boolean;
  loading: boolean;
  /** Newest first: the first is the current plan. */
  history: PlanVersion[];
  /** What Claude found on the whole portfolio, newest first. */
  insights: IInsight[];
  onTextChange: (text: string) => void;
  onNoteChange: (note: string) => void;
  onSave: () => void;
  onRevert: () => void;
  isOpeningReview: boolean;
  onReview: () => void;
}

/** An instant, shown in the user's own time zone. */
function savedAt(version: PlanVersion): string {
  return UIUtils.formatTimestamp(version.createdAt);
}

export function PlanPage({
  text,
  note,
  issues,
  canSave,
  isDirty,
  loading,
  history,
  insights,
  onTextChange,
  onNoteChange,
  onSave,
  onRevert,
  isOpeningReview,
  onReview,
}: PlanPageProps) {
  // Claude Code opens on this computer, so a phone or tablet has nothing to open.
  const isComputer = useMediaQuery('(pointer: fine)');

  return (
    <PageShell
      title="Investment plan"
      subtitle="Your current strategy, rules and open questions. Each save keeps the version before it."
      actions={
        isComputer && (
          <Button variant="outlined" onClick={onReview} loading={isOpeningReview}>
            Review with Claude
          </Button>
        )
      }
    >
      {insights.map(insight => (
        <InsightCard key={insight.id} insight={insight} />
      ))}

      <Card sx={{ p: { xs: 2, sm: 3 }, mb: 4 }}>
        {loading ? (
          <Skeleton height={240} />
        ) : (
          <Stack spacing={2}>
            <TextInput
              fullWidth
              multiline
              minRows={10}
              label="Plan (markdown)"
              placeholder="What you are investing for, how, and the rules you hold yourself to."
              value={text}
              onChange={event => onTextChange(event.target.value)}
              slotProps={{ htmlInput: { sx: { fontFamily: 'monospace' } } }}
            />
            {isDirty && (
              <TextInput
                fullWidth
                label="What changed, and why?"
                value={note}
                onChange={event => onNoteChange(event.target.value)}
              />
            )}
            {issues.length > 0 && <Alert severity="warning">{issues.join('. ')}</Alert>}
            <Stack direction="row" spacing={1}>
              <Button variant="contained" onClick={onSave} disabled={!canSave}>
                Save new version
              </Button>
              {isDirty && <Button onClick={onRevert}>Discard changes</Button>}
            </Stack>
          </Stack>
        )}
      </Card>

      <Text kind="title" component="h2" sx={{ mb: 2 }}>
        History
      </Text>
      {!loading && history.length === 0 && (
        <Text kind="muted">No versions yet. The first save starts the history.</Text>
      )}
      {history.map((version, index) => (
        <Accordion key={version.id} variant="outlined" disableGutters>
          <AccordionSummary expandIcon={<ExpandMore />}>
            <Stack spacing={0.5} sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Text kind="muted">{savedAt(version)}</Text>
                {index === 0 && <Chip size="small" color="primary" label="Current" />}
              </Stack>
              <Text>{version.note}</Text>
            </Stack>
          </AccordionSummary>
          <AccordionDetails>
            <Text component="pre" sx={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace', m: 0 }}>
              {version.text}
            </Text>
          </AccordionDetails>
        </Accordion>
      ))}
    </PageShell>
  );
}
