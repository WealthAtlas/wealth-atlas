import { Box, Card, Typography } from '@mui/material';
import { ReactNode } from 'react';

export interface Stat {
  label: string;
  value: ReactNode;
  /** A second line under the figure, such as the percentage a gain is. */
  sub?: ReactNode;
  /** A palette colour for the figure, e.g. gain/loss. */
  color?: string;
}

/**
 * A page's headline figures in one strip, divided rather than boxed: they are
 * read together, so they share a frame instead of each taking a card.
 */
export function StatRow({ stats }: { stats: Stat[] }) {
  return (
    <Card sx={{ mb: 3, overflow: 'hidden' }}>
      <Box
        component="dl"
        sx={{
          // Each cell rules its top and left; the outer ones are pushed out of the card.
          mt: '-1px',
          mr: 0,
          mb: 0,
          ml: '-1px',
          // Wide: the cells of a short last row stretch, so every rule runs edge to edge.
          display: { xs: 'grid', md: 'flex' },
          flexWrap: 'wrap',
          gridTemplateColumns: '1fr 1fr',
          '& > div': {
            flex: '1 1 170px',
            px: { xs: 2, md: 3 },
            py: 2,
            borderTop: { md: 1 },
            borderLeft: { md: 1 },
            borderColor: { md: 'divider' },
          },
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
            {stat.sub && (
              <Typography component="dd" variant="body2" sx={{ m: 0 }} color={stat.color}>
                {stat.sub}
              </Typography>
            )}
          </div>
        ))}
      </Box>
    </Card>
  );
}
