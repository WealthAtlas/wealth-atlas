import type {} from '@mui/x-charts/themeAugmentation';
import { createTheme, PaletteMode, Theme } from '@mui/material/styles';
import { glass } from './surfaces';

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

const { breakpoints } = createTheme();

export function buildTheme(mode: PaletteMode): Theme {
  return createTheme({
    palette: { mode, ...PALETTES[mode], contrastThreshold: 4.5 },
    shape: { borderRadius: 8 },
    typography: {
      fontFamily: '"Manrope Variable", system-ui, -apple-system, "Segoe UI", sans-serif',
      // The scale: 12, 14, 16, 20, 24, 32, 40, 64px, with line heights on the 4px step.
      h1: {
        fontSize: '2.5rem',
        lineHeight: 1.2,
        fontWeight: 700,
        letterSpacing: '-0.025em',
        [breakpoints.up('md')]: { fontSize: '4rem', lineHeight: 1.125 },
      },
      h2: {
        fontSize: '2rem',
        lineHeight: 1.25,
        fontWeight: 700,
        letterSpacing: '-0.02em',
        [breakpoints.up('md')]: { fontSize: '2.5rem', lineHeight: 1.2 },
      },
      h3: { fontSize: '2rem', lineHeight: 1.25, fontWeight: 700, letterSpacing: '-0.015em' },
      h4: { fontSize: '1.5rem', lineHeight: 4 / 3, fontWeight: 700, letterSpacing: '-0.01em' },
      h5: { fontSize: '1.25rem', lineHeight: 1.4, fontWeight: 700 },
      h6: { fontSize: '1rem', lineHeight: 1.5, fontWeight: 700 },
      subtitle1: { fontSize: '1rem', lineHeight: 1.5, fontWeight: 600 },
      subtitle2: { fontSize: '0.875rem', lineHeight: 10 / 7, fontWeight: 600 },
      body1: { fontSize: '1rem', lineHeight: 1.5 },
      body2: { fontSize: '0.875rem', lineHeight: 10 / 7 },
      caption: { fontSize: '0.75rem', lineHeight: 4 / 3 },
      button: { textTransform: 'none', fontWeight: 600 },
      overline: {
        fontSize: '0.75rem',
        lineHeight: 4 / 3,
        textTransform: 'none',
        letterSpacing: 0,
        fontWeight: 600,
      },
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
        styleOverrides: { root: { borderRadius: 16 } },
      },
      MuiCardContent: {
        styleOverrides: {
          root: ({ theme }) => ({
            padding: theme.spacing(2),
            '&:last-child': { paddingBottom: theme.spacing(2) },
            [theme.breakpoints.up('sm')]: {
              padding: theme.spacing(3),
              '&:last-child': { paddingBottom: theme.spacing(3) },
            },
          }),
        },
      },
      MuiButton: { defaultProps: { disableElevation: true } },
      // MUI's 80px minimum makes five items wider than a 390px phone.
      MuiBottomNavigationAction: {
        styleOverrides: {
          root: { minWidth: 0 },
          label: {
            fontSize: '0.75rem',
            '&.Mui-selected': { fontSize: '0.75rem', fontWeight: 600 },
          },
        },
      },
      MuiFab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
      MuiChip: { styleOverrides: { root: { borderRadius: 8, fontWeight: 600 } } },
      // A loading placeholder takes the shape of the card that replaces it; pages set only height.
      MuiSkeleton: {
        defaultProps: { variant: 'rounded' },
        styleOverrides: { rounded: { borderRadius: 16 } },
      },
      MuiLinearProgress: { styleOverrides: { root: { height: 8, borderRadius: 4 } } },
      MuiDialog: { styleOverrides: { paper: { borderRadius: 16 } } },
      // Menus and dropdowns; a form dialog stays solid.
      MuiPopover: { styleOverrides: { paper: ({ theme }) => glass(theme, 'thick') } },
      // MUI drops the top padding under a title, which cuts the first field's label in half.
      MuiDialogContent: {
        styleOverrides: { root: { '.MuiDialogTitle-root + &': { paddingTop: 8 } } },
      },
      MuiTextField: { defaultProps: { size: 'small' } },
      MuiAppBar: {
        defaultProps: { elevation: 0, color: 'inherit' },
        styleOverrides: {
          root: ({ theme }) => ({
            ...glass(theme, 'thin'),
            borderBottom: `1px solid ${theme.palette.divider}`,
          }),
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
