import { Grid, Skeleton } from '@mui/material';

/** Placeholder cards in the grid a list page is about to fill, sized like `StatusCard`. */
export function CardSkeletons({ count = 3, wide }: { count?: number; wide?: boolean }) {
  return Array.from({ length: count }, (_, index) => (
    <Grid key={index} size={wide ? { xs: 12, lg: 6 } : { xs: 12, sm: 6, md: 4 }}>
      <Skeleton variant="rounded" height={wide ? 280 : 320} sx={{ borderRadius: 3 }} />
    </Grid>
  ));
}
