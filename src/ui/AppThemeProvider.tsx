import '@fontsource-variable/manrope';
import CssBaseline from '@mui/material/CssBaseline';
import type {} from '@mui/x-charts/themeAugmentation';
import { createTheme, PaletteMode, Theme, ThemeProvider } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { ReactNode, useMemo } from 'react';

/**
 * The look is borrowed from cartography, which is what an atlas is: sea ink for
 * the primary, contour green for gains, brick for losses, ochre as the one warm
 * accent, on a cool paper ground. Gains and losses are the colours a user reads
 * most, so they are tuned for AA contrast on both grounds rather than taken
 * from MUI's defaults.
 */
const PALETTES = {
  light: {
    primary: { main: '#17495E' },
    secondary: { main: '#8C6119' },
    success: { main: '#2E7553' },
    error: { main: '#B03A32' },
    warning: { main: '#965B08' },
    info: { main: '#2F6F95' },
    background: { default: '#F3F5F4', paper: '#FFFFFF' },
    text: { primary: '#14242C', secondary: '#53636B' },
    divider: 'rgba(20, 36, 44, 0.12)',
  },
  dark: {
    primary: { main: '#82BCD4' },
    secondary: { main: '#D9AE5F' },
    success: { main: '#6CC092' },
    error: { main: '#EE8A80' },
    warning: { main: '#E8A94A' },
    info: { main: '#7DB7DA' },
    background: { default: '#0E1B21', paper: '#14252D' },
    text: { primary: '#E4ECEE', secondary: '#9CAFB6' },
    divider: 'rgba(228, 236, 238, 0.12)',
  },
} as const;

function buildTheme(mode: PaletteMode): Theme {
  return createTheme({
    palette: { mode, ...PALETTES[mode], contrastThreshold: 4.5 },
    shape: { borderRadius: 8 },
    typography: {
      fontFamily: '"Manrope Variable", system-ui, -apple-system, "Segoe UI", sans-serif',
      h1: { fontSize: '2.5rem', fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.15 },
      h2: { fontSize: '2rem', fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.2 },
      h3: { fontSize: '1.75rem', fontWeight: 700, letterSpacing: '-0.015em', lineHeight: 1.2 },
      h4: { fontSize: '1.5rem', fontWeight: 700, letterSpacing: '-0.01em', lineHeight: 1.25 },
      h5: { fontSize: '1.25rem', fontWeight: 700, lineHeight: 1.3 },
      h6: { fontSize: '1.0625rem', fontWeight: 650, lineHeight: 1.35 },
      subtitle1: { fontWeight: 600 },
      subtitle2: { fontWeight: 600 },
      button: { textTransform: 'none', fontWeight: 600 },
      overline: { textTransform: 'none', letterSpacing: 0, fontWeight: 600 },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          // Figures line up in columns everywhere, which is most of this app.
          body: { fontVariantNumeric: 'tabular-nums' },
          '@media (prefers-reduced-motion: reduce)': {
            '*, *::before, *::after': {
              animationDuration: '0.01ms !important',
              transitionDuration: '0.01ms !important',
            },
          },
        },
      },
      MuiPaper: {
        // Dark mode tints raised surfaces with a white overlay; the palette
        // already separates paper from ground, so the overlay only muddies it.
        styleOverrides: { root: { backgroundImage: 'none' } },
      },
      MuiCard: {
        defaultProps: { variant: 'outlined' },
        styleOverrides: { root: { borderRadius: 12 } },
      },
      MuiButton: { defaultProps: { disableElevation: true } },
      // MUI's 80px minimum makes five items wider than a 390px phone.
      MuiBottomNavigationAction: { styleOverrides: { root: { minWidth: 0 } } },
      MuiFab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
      MuiChip: { styleOverrides: { root: { borderRadius: 6, fontWeight: 600 } } },
      // A loading placeholder takes the shape of the card that replaces it; pages set only height.
      MuiSkeleton: {
        defaultProps: { variant: 'rounded' },
        styleOverrides: { rounded: { borderRadius: 12 } },
      },
      MuiLinearProgress: { styleOverrides: { root: { height: 8, borderRadius: 4 } } },
      MuiDialog: { styleOverrides: { paper: { borderRadius: 14 } } },
      // MUI drops the top padding under a title, which cuts the first field's label in half.
      MuiDialogContent: {
        styleOverrides: { root: { '.MuiDialogTitle-root + &': { paddingTop: 8 } } },
      },
      MuiTextField: { defaultProps: { size: 'small' } },
      MuiAppBar: {
        defaultProps: { elevation: 0, color: 'inherit' },
        styleOverrides: {
          root: ({ theme }) => ({ borderBottom: `1px solid ${theme.palette.divider}` }),
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: ({ theme }) => ({ fontWeight: 600, color: theme.palette.text.secondary }),
        },
      },
      MuiTooltip: { defaultProps: { arrow: true } },
      // x-charts sets pan-y, which stops a finger swiping a wide chart's scroll wrapper sideways.
      MuiChartsSurface: { styleOverrides: { root: { touchAction: 'pan-x pan-y' } } },
    },
  });
}

interface AppThemeProviderProps {
  children: ReactNode;
}

/**
 * Follows the OS colour scheme. There is no in-app switch on purpose: every
 * preference the Settings page edits must travel through `settings` (root
 * CLAUDE.md), so a theme toggle would be a synced setting, not a local one.
 */
export function AppThemeProvider({ children }: AppThemeProviderProps) {
  // `noSsr` reads the query on first render, so a dark OS never flashes light.
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)', { noSsr: true });
  const theme = useMemo(() => buildTheme(prefersDark ? 'dark' : 'light'), [prefersDark]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}
