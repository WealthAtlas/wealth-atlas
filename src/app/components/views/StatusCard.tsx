import {
  Box,
  Card,
  CardContent,
  Grid,
  Paper,
  Theme,
  Typography,
  TypographyProps,
  alpha,
  useTheme,
} from '@mui/material';
import { ReactNode } from 'react';

export type Tone =
  'success.main' | 'warning.main' | 'error.main' | 'primary.main' | 'grey.600' | 'text.secondary';

/** The raw colour behind a tone, for `alpha`. Anything that is not a status colour tints grey. */
function toneColor(theme: Theme, tone: Tone): string {
  const name = tone.split('.')[0];
  return name === 'success' || name === 'warning' || name === 'error' || name === 'primary'
    ? theme.palette[name].main
    : theme.palette.grey[600];
}

export interface StatusCardProps {
  tone: Tone;
  icon: ReactNode;
  status: string;
  /** Right-hand side of the status band. */
  aside?: ReactNode;
  /** Keeps the aside beside the status rather than at the far end (goals). */
  raisedBand?: boolean;
  /** Half width at lg (assets) instead of a third. */
  wide?: boolean;
  children: ReactNode;
  actions?: ReactNode;
}

export function StatusCard({
  tone,
  icon,
  status,
  aside,
  raisedBand,
  wide,
  children,
  actions,
}: StatusCardProps) {
  const theme = useTheme();
  const color = toneColor(theme, tone);

  // A tinted header rather than a solid band: the status reads in its own
  // colour, which keeps AA contrast for every tone, and the icon a view paints
  // in that tone stays visible instead of vanishing into a band of the same hue.
  return (
    <Grid size={wide ? { xs: 12, lg: 6 } : { xs: 12, sm: 6, md: 4 }}>
      <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
        <Box
          sx={{
            bgcolor: alpha(color, 0.08),
            borderBottom: `1px solid ${alpha(color, 0.2)}`,
            color: tone,
            py: 1,
            px: 2,
            display: 'flex',
            justifyContent: raisedBand ? 'flex-start' : 'space-between',
            alignItems: 'center',
            gap: 1,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {icon}
            <Typography variant="body2" fontWeight={600}>
              {status}
            </Typography>
          </Box>
          {aside}
        </Box>
        <CardContent sx={{ flexGrow: 1, p: { xs: 2, md: 3 } }}>{children}</CardContent>
        {actions}
      </Card>
    </Grid>
  );
}

/** The outlined box holding a card's headline figures. */
export function StatusPanel({ tone, children }: { tone: Tone; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Paper
      elevation={0}
      sx={{
        p: 2.5,
        mb: 3,
        border: `1px solid ${alpha(toneColor(theme, tone), 0.2)}`,
        borderRadius: 2,
      }}
    >
      {children}
    </Paper>
  );
}

/** A filled callout inside a card. */
export function TintedPanel({
  tone,
  sx,
  children,
}: {
  tone: Tone;
  sx?: object;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Paper
      elevation={0}
      sx={{
        p: 2,
        backgroundColor: alpha(toneColor(theme, tone), 0.1),
        border: `1px solid ${alpha(toneColor(theme, tone), 0.3)}`,
        borderRadius: 2,
        ...sx,
      }}
    >
      {children}
    </Paper>
  );
}

/** A caption over a figure. Typography props style the figure. */
export function Metric({ label, ...figure }: TypographyProps & { label: string }) {
  return (
    <>
      <Typography variant="body2" color="text.secondary" gutterBottom>
        {label}
      </Typography>
      <Typography variant="body1" fontWeight={600} {...figure} />
    </>
  );
}
