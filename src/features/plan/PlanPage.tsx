import { UIUtils } from '@/ui/UIUtils';
import { ExpandMore } from '@mui/icons-material';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Button,
  Chip,
  Paper,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import { TextInput } from '@/ui/TextInput';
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
  onTextChange: (text: string) => void;
  onNoteChange: (note: string) => void;
  onSave: () => void;
  onRevert: () => void;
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
  onTextChange,
  onNoteChange,
  onSave,
  onRevert,
}: PlanPageProps) {
  return (
    <PageShell
      title="Investment plan"
      subtitle="Your current strategy, rules and open questions. Each save keeps the version before it."
    >
      <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, mb: 4 }}>
        {loading ? (
          <Skeleton variant="rounded" height={240} />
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
      </Paper>

      <Typography variant="h6" component="h2" sx={{ mb: 2 }}>
        History
      </Typography>
      {!loading && history.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          No versions yet. The first save starts the history.
        </Typography>
      )}
      {history.map((version, index) => (
        <Accordion key={version.id} variant="outlined" disableGutters>
          <AccordionSummary expandIcon={<ExpandMore />}>
            <Stack spacing={0.5} sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Typography variant="body2" color="text.secondary">
                  {savedAt(version)}
                </Typography>
                {index === 0 && <Chip size="small" color="primary" label="Current" />}
              </Stack>
              <Typography variant="body2">{version.note}</Typography>
            </Stack>
          </AccordionSummary>
          <AccordionDetails>
            <Typography
              variant="body2"
              component="pre"
              sx={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace', m: 0 }}
            >
              {version.text}
            </Typography>
          </AccordionDetails>
        </Accordion>
      ))}
    </PageShell>
  );
}
