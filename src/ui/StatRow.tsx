import { Box, Card, Typography } from '@mui/material';
import { ReactNode } from 'react';

export interface Stat {
  label: string;
  value: ReactNode;
  /** A palette colour for the figure, e.g. gain/loss. */
  color?: string;
}

/**
 * A page's headline figures in one strip, divided rather than boxed: they are
 * read together, so they share a frame instead of each taking a card.
 */
export function StatRow({ stats }: { stats: Stat[] }) {
  return (
    <Card sx={{ mb: 3 }}>
      <Box
        component="dl"
        sx={{
          m: 0,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr 1fr', md: `repeat(${stats.length}, 1fr)` },
          '& > div': { px: { xs: 2, md: 3 }, py: 2 },
          '& > div + div': { borderLeft: { md: 1 }, borderColor: { md: 'divider' } },
        }}
      >
        {stats.map(stat => (
          <div key={stat.label}>
            <Typography component="dt" variant="body2" color="text.secondary">
              {stat.label}
            </Typography>
            <Typography component="dd" variant="h5" sx={{ m: 0, mt: 0.5 }} color={stat.color}>
              {stat.value}
            </Typography>
          </div>
        ))}
      </Box>
    </Card>
  );
}
