import { Box, Card, Typography } from '@mui/material';
import { ReactNode } from 'react';
import { glass } from './surfaces';

export interface Stat {
  label: string;
  value: ReactNode;
  /** A second line under the figure, such as the percentage a gain is. */
  sub?: ReactNode;
  /** A palette colour for the figure, e.g. gain/loss. */
  color?: string;
}

function StatItem({ stat, lead }: { stat: Stat; lead?: boolean }) {
  return (
    <div>
      <Typography component="dt" variant="body2" color="text.secondary">
        {stat.label}
      </Typography>
      <Typography
        component="dd"
        variant={lead ? 'h2' : 'h5'}
        sx={{ m: 0, overflowWrap: 'anywhere' }}
        color={stat.color}
      >
        {stat.value}
      </Typography>
      {stat.sub && (
        <Typography component="dd" variant="body2" sx={{ m: 0 }} color={stat.color}>
          {stat.sub}
        </Typography>
      )}
    </div>
  );
}

/**
 * Supporting figures on one sheet of glass, divided rather than boxed: they are
 * read together, so they share a frame instead of each taking a card.
 */
export function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <Card sx={[{ overflow: 'hidden' }, theme => glass(theme, 'thin')]}>
      <Box
        component="dl"
        sx={{
          // Each cell rules its top and left; the outer ones are pushed out of the card.
          mt: '-1px',
          mr: 0,
          mb: 0,
          ml: '-1px',
          // Wide: the cells of a short last row stretch, so every rule runs edge to edge.
          py: { xs: 1, sm: 0 },
          display: { xs: 'grid', sm: 'flex' },
          flexWrap: 'wrap',
          gridTemplateColumns: '1fr 1fr',
          '& > div': {
            flex: '1 1 144px',
            px: { xs: 2, lg: 3 },
            py: { xs: 1, sm: 2 },
            borderTop: { sm: 1 },
            borderLeft: { sm: 1 },
            borderColor: { sm: 'divider' },
          },
        }}
      >
        {stats.map(stat => (
          <StatItem key={stat.label} stat={stat} />
        ))}
      </Box>
    </Card>
  );
}

/** A page's headline figures: the first leads, large on the open ground, and the rest support it. */
export function StatRow({ stats: [lead, ...rest] }: { stats: Stat[] }) {
  return (
    <Box sx={{ mb: { xs: 3, lg: 4 } }}>
      <Box component="dl" sx={{ m: 0, mb: 2 }}>
        <StatItem stat={lead} lead />
      </Box>
      <StatStrip stats={rest} />
    </Box>
  );
}
