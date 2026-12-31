import { Alert, Box, Button, Card, CardContent, Stack, useMediaQuery } from '@mui/material';
import { Theme } from '@mui/material/styles';
import { IInsight } from '@/shared/Insight';
import { InsightCard } from './InsightCard';
import { Text } from './Text';

/** The topic of the insights that the button asks for. */
const CHECK = 'check';

export interface ClaudeSectionProps {
  insights: IInsight[];
  /** What Claude looks for, before the first check. */
  intro: string;
  /** Absent when there is nothing to ask about this item. */
  ask?: {
    isAsking: boolean;
    /** Why the last check failed. */
    failure: string | undefined;
    /** What is missing before it can be asked. */
    needs?: string;
    onAsk: () => void;
  };
  /** Inside a card of its own item: no cards in it. */
  flat?: boolean;
}

/** What Claude found on one item, and the button that asks. */
export function ClaudeSection({ insights, intro, ask, flat }: ClaudeSectionProps) {
  // The runner is on this computer, so a phone or tablet has nothing to ask.
  const isComputer = useMediaQuery<Theme>('(pointer: fine)');
  const again = insights.some(insight => insight.topic === CHECK);
  const button = isComputer && ask && (
    <Stack spacing={1} alignItems="flex-start">
      {ask.failure && <Alert severity="warning">The last check failed: {ask.failure}</Alert>}
      <Button
        variant="outlined"
        size="small"
        onClick={ask.onAsk}
        disabled={!!ask.needs || ask.isAsking}
      >
        {ask.isAsking ? 'Asking Claude, a minute or two…' : again ? 'Ask again' : 'Ask Claude'}
      </Button>
      {ask.needs && <Text kind="hint">{ask.needs}</Text>}
    </Stack>
  );
  const first = !again && button && (
    <>
      <Text sx={{ mb: 2 }}>{intro}</Text>
      {button}
    </>
  );
  return (
    <>
      {first &&
        (flat ? (
          <Box sx={{ mt: 3 }}>{first}</Box>
        ) : (
          <Card sx={{ mb: 3 }}>
            <CardContent>{first}</CardContent>
          </Card>
        ))}
      {insights.map(insight => (
        <InsightCard
          key={insight.id}
          insight={insight}
          flat={flat}
          action={insight.topic === CHECK && button}
        />
      ))}
    </>
  );
}
