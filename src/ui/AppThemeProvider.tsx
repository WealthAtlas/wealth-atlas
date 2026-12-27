import '@fontsource-variable/manrope';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { ReactNode, useMemo } from 'react';
import { buildTheme } from './theme';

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
