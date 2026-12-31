import {
  Box,
  Card,
  CardContent,
  Grid,
  Link,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import { IInsight, InsightBlock, isInsightStale, isWebLink } from '@/shared/Insight';
import { InsightChip } from './InsightChip';
import { Text } from './Text';
import { UIUtils } from './UIUtils';
import { ReactNode } from 'react';

function Block({ block }: { block: InsightBlock }) {
  switch (block.type) {
    case 'text':
      return <Text sx={{ whiteSpace: 'pre-line', maxWidth: '75ch' }}>{block.text}</Text>;
    case 'facts':
      return (
        <Grid container spacing={2}>
          {block.items.map((item, index) => (
            <Grid key={index} size={{ xs: 6, md: 3 }}>
              <Text kind="muted">{item.label}</Text>
              <Text fontWeight={600}>{item.value}</Text>
            </Grid>
          ))}
        </Grid>
      );
    case 'table':
      return (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                {block.columns.map((column, index) => (
                  <TableCell key={index}>{column}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {block.rows.map((row, index) => (
                <TableRow key={index}>
                  {row.map((cell, column) => (
                    <TableCell key={column}>{cell}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      );
  }
}

/** One thing Claude found: the verdict, what it rests on, and how old it is. All of it is shown as plain text. */
export function InsightCard({
  insight,
  action,
  flat,
}: {
  insight: IInsight;
  action?: ReactNode;
  /** Without a card, inside another. */
  flat?: boolean;
}) {
  const stale = isInsightStale(insight, new Date());
  const content = (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Text
          kind="title"
          component="h2"
          sx={{ '&::first-letter': { textTransform: 'uppercase' } }}
        >
          {insight.topic}
        </Text>
        <InsightChip insight={insight} />
      </Stack>
      <Text fontWeight={600}>{insight.summary}</Text>
      {insight.blocks.map((block, index) => (
        <Block key={index} block={block} />
      ))}
      {insight.sources.length > 0 && (
        <Box>
          <Text kind="muted">Sources</Text>
          {insight.sources.map((source, index) => (
            <Text key={index}>
              {/* Checked again: a row from a backup or the cloud passed no validator here. */}
              {isWebLink(source.url) ? (
                <Link href={source.url} target="_blank" rel="noopener noreferrer">
                  {source.title}
                </Link>
              ) : (
                source.title
              )}
              {source.date && `, ${source.date}`}
            </Text>
          ))}
        </Box>
      )}
      {action}
      <Text kind="hint" color={stale ? 'warning.main' : undefined}>
        {insight.by === 'button' ? 'Asked' : 'Saved from Claude Code'} on{' '}
        {UIUtils.formatTimestamp(insight.createdAt)}
        {stale && ', over 90 days ago'}. Advice only: it changes no figure.
      </Text>
    </Stack>
  );
  if (flat) return <Box sx={{ mt: 3, pt: 3, borderTop: 1, borderColor: 'divider' }}>{content}</Box>;
  return (
    <Card sx={{ mb: 3 }}>
      <CardContent>{content}</CardContent>
    </Card>
  );
}
