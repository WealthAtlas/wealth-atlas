import { MainLayout } from '@/app/components/layouts/MainLayout';
import { navItemFor } from '@/app/router/navigation';
import { LinkTarget } from '@/domain/chat/EntityLinks';
import { useMediaQuery, useTheme } from '@mui/material';
import { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ChatContainer } from './chat/ChatContainer';

/** The page that shows a record a reply links to: its own page where it has one. */
function pathForLink(target: LinkTarget): string {
  switch (target.kind) {
    case 'asset':
      return `/assets/${target.id}`;
    case 'loan':
      return `/loans/${target.id}`;
    case 'goal':
      return '/goals';
  }
}

/**
 * The shell every route renders inside: navigation, the routed page, and the
 * assistant — so the assistant is reachable from Settings and the journal too,
 * not only from the five money tabs.
 */
export function MainContainer() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const [chatOpen, setChatOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  /** A record named in a reply: show its page. The side panel stays open beside it; the sheet would cover it. */
  const handleChatNavigate = (target: LinkTarget) => {
    if (!isDesktop) setChatOpen(false);
    navigate(pathForLink(target));
  };

  return (
    <MainLayout
      current={navItemFor(pathname)}
      onNavigate={path => navigate(path)}
      onAssistantClick={() => setChatOpen(open => (isDesktop ? !open : true))}
      moreOpen={moreOpen}
      onMoreOpen={() => setMoreOpen(true)}
      onMoreClose={() => setMoreOpen(false)}
      assistant={
        <ChatContainer
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          onNavigate={handleChatNavigate}
        />
      }
    >
      <Outlet />
    </MainLayout>
  );
}
