import { BridgeConnectionService } from '@/features/bridge';
import { AutoBackupService } from '@/platform/AutoBackupService';
import { AutoSyncService } from '@/platform/sync/AutoSyncService';
import { reloadWhenPrepared } from '@/platform/Runner';
import { sync } from '@/platform/sync/client';
import { AssetService, goalCheck, holdingCheck, reviewCheck } from '@/features/wealth';
import { loanCheck, LoanService } from '@/features/loan';
import { Logger } from '@/shared/Logger';
import { useEffect } from 'react';
import { CurrencyProvider } from '@/ui/CurrencyProvider';
import { NotificationProvider } from '@/ui/NotificationProvider';
import { AppFailureBoundary } from './containers/shell/AppFailureBoundary';
import { AssetValueFailureReporter } from './containers/shell/AssetValueFailureReporter';
import { AppRouter } from './router/AppRouter';
import { AppThemeProvider } from '@/ui/AppThemeProvider';

export default function App() {
  useEffect(() => {
    const initializeApp = async () => {
      try {
        // The cloud first: the conversions below write, and converting against
        // a stale database creates rows the cloud holds under other ids.
        const syncResult = await sync.pullQuietly();
        if (syncResult.version) {
          Logger.info(`Auto-sync completed, updated to version ${syncResult.version}`);
        }

        // Due SIP/EMI rows, suppressed: derived from the synced schedules and
        // regenerated after a pull, so marking them would make every launch a conflict.
        await AutoSyncService.withoutScheduling(async () => {
          await new AssetService().createSIPInvestments();
          await new LoanService().createEMIPayments();
        });

        // Not derived data, so outside the suppression: removing orphans pushes once, then the
        // cloud is clean. Its own try, so a failure cannot stop the rest of startup.
        await new AssetService()
          .removeOrphanedAllocations()
          .catch(error => Logger.warn('Could not remove orphaned allocations:', error));

        // Prices last and unawaited; `updateValues` announces itself when it lands.
        void new AssetService()
          .updateValues()
          .catch(error => Logger.warn('Could not refresh the value scripts:', error));

        // After the pull: a check that was running at the last reload saves onto the current items.
        for (const check of [holdingCheck, reviewCheck, goalCheck, loanCheck]) void check.resume();

        // After the pull and conversions, so Claude never sees a half-started database.
        new BridgeConnectionService().start();
      } catch (error) {
        Logger.error('Failed to initialize app:', error);
      } finally {
        // After the pull, and also when something above failed: then a copy matters most.
        AutoBackupService.start();
      }
    };

    const onError = (event: ErrorEvent) =>
      Logger.error('Not caught:', event.error ?? event.message);
    const onRejection = (event: PromiseRejectionEvent) => Logger.error('Not caught:', event.reason);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);

    const stopListening = reloadWhenPrepared();
    initializeApp();
    sync.startPolling();

    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      stopListening();
      sync.stopPolling();
    };
  }, []);

  return (
    <AppThemeProvider>
      {/* Inside the theme so the failure screen is styled, and outside everything
          else so a provider that throws is caught rather than blanking the app. */}
      <AppFailureBoundary>
        <NotificationProvider>
          {/* Inside the provider so it can toast, outside the router so a
              failure raised on any route is reported. */}
          <AssetValueFailureReporter />
          <CurrencyProvider>
            <AppRouter />
          </CurrencyProvider>
        </NotificationProvider>
      </AppFailureBoundary>
    </AppThemeProvider>
  );
}
