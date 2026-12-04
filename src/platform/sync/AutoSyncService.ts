import { Logger } from '@/shared/Logger';
import Dexie from 'dexie';
import { ALL_TABLES } from '@/platform/database';
import { getSyncConflict } from './conflict';
import { SyncService } from './Syncer';
import { isNoOpUpdate, type StoredRow } from './RowChanges';
import { getKeyId, markPendingChange } from './state';

export class AutoSyncService {
  private static syncTimeout: NodeJS.Timeout | null = null;
  private static hooked = false;
  private static readonly SYNC_DELAY_MS = 2000; // 2 seconds delay to batch changes

  /** A depth, not a flag, so nested callers cannot switch scheduling back on for each other. */
  private static suppressionDepth = 0;

  private static discarded = new WeakSet<object>();

  private static pollTimer: NodeJS.Timeout | null = null;
  private static pollInFlight = false;
  private static readonly POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

  /**
   * Registers the change hooks, once. Every edit on a linked device is marked as
   * unpushed and schedules a push; there is no off switch, because an edit that
   * is not marked is one the next pull erases without asking.
   */
  static startListening(): void {
    if (AutoSyncService.hooked) return;
    AutoSyncService.hooked = true;

    for (const table of ALL_TABLES) {
      table.hook('creating', (_primKey, _obj, transaction) => {
        if (AutoSyncService.isDiscarded(transaction)) return;
        AutoSyncService.scheduleSync('create', table.name);
      });
      table.hook('updating', (modifications, _primKey, obj, transaction) => {
        if (AutoSyncService.isDiscarded(transaction)) return;
        // A form saved without edits changes nothing the cloud has not got.
        if (isNoOpUpdate(modifications as Record<string, unknown>, obj as unknown as StoredRow))
          return;
        AutoSyncService.scheduleSync('update', table.name);
      });
      table.hook('deleting', (_primKey, _obj, transaction) => {
        if (AutoSyncService.isDiscarded(transaction)) return;
        AutoSyncService.scheduleSync('delete', table.name);
      });
    }
  }

  /**
   * Runs `fn` with change-driven pushes off: what it writes is neither marked nor
   * pushed. For automatic writes (an import, schedule conversions, a price
   * refresh). Process-wide, so wrap only the write, never a network wait.
   */
  static async withoutScheduling<T>(fn: () => Promise<T>): Promise<T> {
    AutoSyncService.suppressionDepth++;
    try {
      return await fn();
    } finally {
      AutoSyncService.suppressionDepth--;
    }
  }

  /**
   * For a transaction that is certain to be rolled back: what it writes claims
   * nothing. Scoped to that transaction, unlike `withoutScheduling`, so an edit
   * made by anyone else meanwhile still counts.
   */
  static discardCurrentTransaction(): void {
    AutoSyncService.discarded.add(Dexie.currentTransaction);
  }

  /** Nested service transactions hang off the one that was marked. */
  private static isDiscarded(transaction: unknown): boolean {
    for (let t = transaction as { parent?: unknown } | undefined; t; t = t.parent as typeof t) {
      if (AutoSyncService.discarded.has(t)) return true;
    }
    return false;
  }

  private static scheduleSync(operation: string, tableName: string): void {
    if (AutoSyncService.suppressionDepth > 0) return;
    if (!getKeyId()) return;

    // Before the debounce: this mark is what stops a later pull erasing the edit.
    markPendingChange();

    // A conflict waits on the user; retrying would only reach the same answer.
    if (getSyncConflict()) {
      Logger.log(`AutoSyncService: Not pushing ${operation} on ${tableName} - conflict unresolved`);
      return;
    }

    Logger.log(`AutoSyncService: Scheduling sync for ${operation} on ${tableName}`);

    if (AutoSyncService.syncTimeout) {
      clearTimeout(AutoSyncService.syncTimeout);
    }

    AutoSyncService.syncTimeout = setTimeout(async () => {
      try {
        Logger.info('AutoSyncService: Performing automatic sync');
        const result = await SyncService.push();
        Logger.info(`AutoSyncService: Sync completed successfully, version: ${result.version}`);
      } catch (error) {
        // A conflict is recorded by the push itself and shown in Settings.
        Logger.warn('AutoSyncService: Auto-sync failed:', error);
      } finally {
        AutoSyncService.syncTimeout = null;
      }
    }, AutoSyncService.SYNC_DELAY_MS);
  }

  /** Polls for other devices' changes; a hidden tab skips its ticks and catches up when shown. */
  static startPeriodicPull(): void {
    if (AutoSyncService.pollTimer) return;

    AutoSyncService.pollTimer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void AutoSyncService.pollNow();
    }, AutoSyncService.POLL_INTERVAL_MS);

    document.addEventListener('visibilitychange', AutoSyncService.handleVisibilityChange);
    window.addEventListener('online', AutoSyncService.handleOnline);
    Logger.info('AutoSyncService: Periodic pull enabled (5 minutes, foreground only)');
  }

  static stopPeriodicPull(): void {
    if (AutoSyncService.pollTimer) {
      clearInterval(AutoSyncService.pollTimer);
      AutoSyncService.pollTimer = null;
    }
    document.removeEventListener('visibilitychange', AutoSyncService.handleVisibilityChange);
    window.removeEventListener('online', AutoSyncService.handleOnline);
    Logger.info('AutoSyncService: Periodic pull disabled');
  }

  private static readonly handleVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') void AutoSyncService.pollNow();
  };

  private static readonly handleOnline = (): void => {
    void AutoSyncService.pollNow();
  };

  /** Pulls unless one is in flight. A tab that drifts behind has its next edit refused. */
  private static async pollNow(): Promise<void> {
    if (AutoSyncService.pollInFlight) return;
    AutoSyncService.pollInFlight = true;
    try {
      const result = await SyncService.autoSync();
      if (result.version) {
        Logger.info(`AutoSyncService: Pulled version ${result.version}`);
      }
    } finally {
      AutoSyncService.pollInFlight = false;
    }
  }
}
