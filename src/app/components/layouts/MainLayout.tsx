import { Text } from '@/ui/Text';
import { NAV_ITEMS, NavItem } from '@/app/router/navigation';
import { Explore, InstallDesktop, InstallMobile, MoreHoriz } from '@mui/icons-material';
import {
  AppBar,
  BottomNavigation,
  BottomNavigationAction,
  Box,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Toolbar,
  Tooltip,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { ReactNode } from 'react';

const SIDEBAR_WIDTH = 248;
const MORE = 'more';

interface MainLayoutProps {
  children: ReactNode;
  current: NavItem;
  onNavigate: (path: string) => void;
  moreOpen: boolean;
  onMoreOpen: () => void;
  onMoreClose: () => void;
  /** Present only while the browser can install the app. */
  onInstall?: () => void;
}

function Brand() {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
      <Explore color="primary" />
      <Text kind="title" component="span" sx={{ fontWeight: 700, letterSpacing: '-0.01em' }}>
        Wealth Atlas
      </Text>
    </Box>
  );
}

function InstallButton({ onInstall, icon }: { onInstall?: () => void; icon: ReactNode }) {
  if (!onInstall) return null;
  return (
    <Tooltip title="Install app">
      <IconButton onClick={onInstall} aria-label="Install app" color="inherit">
        {icon}
      </IconButton>
    </Tooltip>
  );
}

function NavList({
  items,
  current,
  onNavigate,
  grouped,
}: {
  items: NavItem[];
  current: NavItem;
  onNavigate: (path: string) => void;
  grouped: boolean;
}) {
  const groups = grouped ? Array.from(new Set(items.map(item => item.group))) : [undefined];
  return (
    <>
      {groups.map(group => (
        <List
          key={group ?? 'all'}
          dense
          subheader={
            group && (
              <ListSubheader disableSticky sx={{ bgcolor: 'transparent', lineHeight: '32px' }}>
                {group}
              </ListSubheader>
            )
          }
          sx={{ px: 1 }}
        >
          {items
            .filter(item => !group || item.group === group)
            .map(item => (
              <ListItemButton
                key={item.path}
                selected={item.path === current.path}
                aria-current={item.path === current.path ? 'page' : undefined}
                onClick={() => onNavigate(item.path)}
                sx={{ borderRadius: 2, mb: 0.25 }}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>
                  <item.icon />
                </ListItemIcon>
                <ListItemText primary={item.label} />
              </ListItemButton>
            ))}
        </List>
      ))}
    </>
  );
}

export function MainLayout({
  children,
  current,
  onNavigate,
  moreOpen,
  onMoreOpen,
  onMoreClose,
  onInstall,
}: MainLayoutProps) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));

  if (isDesktop) {
    return (
      <Box sx={{ display: 'flex', height: '100dvh' }}>
        <Drawer
          variant="permanent"
          component="nav"
          aria-label="Main"
          sx={{
            width: SIDEBAR_WIDTH,
            flexShrink: 0,
            '& .MuiDrawer-paper': {
              width: SIDEBAR_WIDTH,
              boxSizing: 'border-box',
              bgcolor: 'background.default',
            },
          }}
        >
          <Box sx={{ px: 2.5, py: 2.5, display: 'flex', alignItems: 'center' }}>
            <Box sx={{ flexGrow: 1 }}>
              <Brand />
            </Box>
            <InstallButton onInstall={onInstall} icon={<InstallDesktop />} />
          </Box>
          <Box sx={{ flexGrow: 1, overflowY: 'auto' }}>
            <NavList items={NAV_ITEMS} current={current} onNavigate={onNavigate} grouped />
          </Box>
        </Drawer>
        <Box component="main" sx={{ flexGrow: 1, minWidth: 0, overflowY: 'auto' }}>
          {children}
        </Box>
      </Box>
    );
  }

  const primary = NAV_ITEMS.filter(item => item.primaryOnMobile);
  const others = NAV_ITEMS.filter(item => !item.primaryOnMobile);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100dvh' }}>
      <AppBar position="static" sx={{ pt: 'env(safe-area-inset-top)' }}>
        <Toolbar>
          <Box sx={{ flexGrow: 1 }}>
            <Brand />
          </Box>
          <InstallButton onInstall={onInstall} icon={<InstallMobile />} />
        </Toolbar>
      </AppBar>

      <Box component="main" sx={{ flexGrow: 1, overflowY: 'auto' }}>
        {children}
      </Box>

      <BottomNavigation
        component="nav"
        aria-label="Main"
        value={current.primaryOnMobile ? current.path : MORE}
        onChange={(_, value: string) => (value === MORE ? onMoreOpen() : onNavigate(value))}
        showLabels
        sx={{
          flexShrink: 0,
          borderTop: 1,
          borderColor: 'divider',
          height: 'calc(64px + env(safe-area-inset-bottom))',
          pb: 'env(safe-area-inset-bottom)',
        }}
      >
        {primary.map(item => (
          <BottomNavigationAction
            key={item.path}
            label={item.label}
            icon={<item.icon />}
            value={item.path}
          />
        ))}
        <BottomNavigationAction label="More" icon={<MoreHoriz />} value={MORE} />
      </BottomNavigation>

      <Drawer anchor="bottom" open={moreOpen} onClose={onMoreClose}>
        <Box sx={{ pb: 'calc(8px + env(safe-area-inset-bottom))', pt: 1 }}>
          <NavList
            items={others}
            current={current}
            onNavigate={path => {
              onMoreClose();
              onNavigate(path);
            }}
            grouped={false}
          />
        </Box>
      </Drawer>
    </Box>
  );
}
