import { Add, ArrowBack } from '@mui/icons-material';
import { Box, Button, Fab, Stack, Typography, useMediaQuery, useTheme } from '@mui/material';
import { ReactNode } from 'react';

export interface PageShellProps {
  title: string;
  /** One line under the title: what the page holds, or its headline figures. */
  subtitle?: ReactNode;
  /** Secondary header actions (export, refresh). */
  actions?: ReactNode;
  /**
   * The page's main action — "Add asset". A header button on a wide screen,
   * where the header is always in view; a floating button on a phone, where it
   * scrolls away.
   */
  primaryAction?: { label: string; onClick: () => void };
  /** For a detail page: a link back to the list it was opened from. */
  parent?: { label: string; onClick: () => void };
  children: ReactNode;
}

/** The frame every page sits in: one h1, its actions, and a readable max width. */
export function PageShell({
  title,
  subtitle,
  actions,
  primaryAction,
  parent,
  children,
}: PageShellProps) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));

  return (
    <Box
      sx={{
        maxWidth: 1360,
        mx: 'auto',
        px: { xs: 2, md: 4 },
        py: { xs: 2, md: 4 },
        // Room for the floating button over the last card on a phone.
        pb: { xs: primaryAction ? 12 : 4, md: 6 },
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: { xs: 'flex-start', sm: 'center' },
          flexDirection: { xs: 'column', sm: 'row' },
          gap: 2,
          mb: { xs: 2, md: 3 },
        }}
      >
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          {parent && (
            <Button
              size="small"
              startIcon={<ArrowBack />}
              onClick={parent.onClick}
              sx={{ ml: -1, mb: 0.5, color: 'text.secondary' }}
            >
              {parent.label}
            </Button>
          )}
          <Typography variant="h4" component="h1" sx={{ overflowWrap: 'anywhere' }}>
            {title}
          </Typography>
          {subtitle && (
            <Box sx={{ mt: 0.5, color: 'text.secondary', typography: 'body2' }}>{subtitle}</Box>
          )}
        </Box>
        <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
          {actions}
          {primaryAction && isDesktop && (
            <Button variant="contained" startIcon={<Add />} onClick={primaryAction.onClick}>
              {primaryAction.label}
            </Button>
          )}
        </Stack>
      </Box>

      {children}

      {primaryAction && !isDesktop && (
        <Fab
          color="primary"
          aria-label={primaryAction.label}
          onClick={primaryAction.onClick}
          sx={{
            position: 'fixed',
            right: 16,
            // Above the bottom bar and the device's home indicator.
            bottom: 'calc(72px + env(safe-area-inset-bottom))',
          }}
        >
          <Add />
        </Fab>
      )}
    </Box>
  );
}
