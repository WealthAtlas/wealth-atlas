import { Chip } from '@mui/material';
import { IInsight, isInsightStale } from '@/shared/Insight';

const COLORS = { good: 'success', watch: 'warning', act: 'error', unknown: 'default' } as const;

/** Claude's verdict in a word or two; grey once it is old. */
export function InsightChip({ insight }: { insight: IInsight }) {
  return (
    <Chip
      size="small"
      variant="outlined"
      color={isInsightStale(insight, new Date()) ? 'default' : COLORS[insight.tone]}
      label={`Claude: ${insight.label}`}
    />
  );
}
