import { PageShell } from '@/ui/PageShell';
import { UIUtils } from '@/ui/UIUtils';
import {
  Box,
  List,
  ListItemButton,
  ListItemText,
  Tab,
  Tabs,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { ReactNode } from 'react';
import { SETTINGS_SECTIONS, SettingsSection } from './settingsSections';

export interface SettingsPageProps {
  section: SettingsSection;
  onSectionChange: (section: SettingsSection) => void;
  /** The section's own container. */
  children: ReactNode;
}

export function SettingsPage({ section, onSectionChange, children }: SettingsPageProps) {
  return (
    <PageShell
      title="Settings"
      subtitle={`Version ${UIUtils.formatTimestamp(new Date(__BUILT_AT__))}`}
    >
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '224px minmax(0, 1fr)' },
          gap: { xs: 2, md: 4 },
          alignItems: 'start',
        }}
      >
        <SettingsSectionNav section={section} onSectionChange={onSectionChange} />
        <Box sx={{ maxWidth: 760, minWidth: 0 }}>{children}</Box>
      </Box>
    </PageShell>
  );
}

function SettingsSectionNav({
  section,
  onSectionChange,
}: {
  section: SettingsSection;
  onSectionChange: (section: SettingsSection) => void;
}) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));

  if (!isDesktop) {
    return (
      <Tabs
        value={section}
        onChange={(_, id: SettingsSection) => onSectionChange(id)}
        variant="scrollable"
        allowScrollButtonsMobile
        aria-label="Settings sections"
        sx={{ borderBottom: 1, borderColor: 'divider' }}
      >
        {SETTINGS_SECTIONS.map(item => (
          <Tab key={item.id} value={item.id} label={item.label} />
        ))}
      </Tabs>
    );
  }

  return (
    <List component="nav" aria-label="Settings sections" dense sx={{ position: 'sticky', top: 0 }}>
      {SETTINGS_SECTIONS.map(item => (
        <ListItemButton
          key={item.id}
          selected={item.id === section}
          aria-current={item.id === section ? 'page' : undefined}
          onClick={() => onSectionChange(item.id)}
          sx={{ borderRadius: 2, mb: 0.5 }}
        >
          <ListItemText primary={item.label} />
        </ListItemButton>
      ))}
    </List>
  );
}
