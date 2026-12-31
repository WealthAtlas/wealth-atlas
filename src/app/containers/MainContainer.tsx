import { MainLayout } from '@/app/components/layouts/MainLayout';
import { navItemFor } from '@/app/router/navigation';
import { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { BackupNoticeContainer } from './shell/BackupNoticeContainer';
import { SyncNoticeContainer } from './shell/SyncNoticeContainer';
import { useInstallPrompt } from './shell/installPrompt';

/** The shell every route renders inside: navigation and the routed page. */
export function MainContainer() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const onInstall = useInstallPrompt();

  return (
    <MainLayout
      current={navItemFor(pathname)}
      onNavigate={path => navigate(path)}
      moreOpen={moreOpen}
      onMoreOpen={() => setMoreOpen(true)}
      onMoreClose={() => setMoreOpen(false)}
      onInstall={onInstall}
    >
      <BackupNoticeContainer />
      <SyncNoticeContainer />
      <Outlet />
    </MainLayout>
  );
}
