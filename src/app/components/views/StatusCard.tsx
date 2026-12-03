import {
  Box,
  Card,
  CardContent,
  Grid,
  Paper,
  SxProps,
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
  /** Band that casts the hover shadow at rest and keeps the aside beside the status (goals). */
  raisedBand?: boolean;
  /** Half-width bordered card (assets) instead of the third-width rounded one. */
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
  const hoverShadow = (offset: string, opacity: number) =>
    `${offset} ${alpha(toneColor(theme, tone), opacity)}`;
  const cardSx: SxProps<Theme> = wide
    ? {
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        border: '1px solid',
        borderColor: 'grey.200',
        '&:hover': {
          transform: 'translateY(-2px)',
          borderColor: tone,
          boxShadow: hoverShadow('0 8px 25px', 0.2),
        },
      }
    : {
        display: 'flex',
        flexDirection: 'column',
        borderRadius: 3,
        transition: 'all 0.3s ease-in-out',
        '&:hover': {
          transform: 'translateY(-4px)',
          borderColor: tone,
          boxShadow: hoverShadow('0 12px 32px', 0.25),
        },
      };

  return (
    <Grid
      item
      xs={12}
      sm={wide ? undefined : 6}
      md={wide ? undefined : 4}
      lg={wide ? 6 : undefined}
    >
      <Card elevation={wide ? 2 : 3} sx={{ height: '100%', overflow: 'hidden', ...cardSx }}>
        <Box
          sx={{
            bgcolor: tone,
            color: 'white',
            py: 1,
            px: 2,
            display: 'flex',
            justifyContent: raisedBand ? 'flex-start' : 'space-between',
            alignItems: 'center',
            boxShadow: raisedBand ? hoverShadow('0 12px 32px', 0.25) : undefined,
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
