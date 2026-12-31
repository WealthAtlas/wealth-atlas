import Dexie from 'dexie';
import { ALL_TABLES } from '@/platform/database';
import { markBackupDue } from '@/platform/BackupMarks';
import { sync } from './client';
import { isNoOpUpdate, type StoredRow } from './RowChanges';

export class AutoSyncService {
  private static hooked = false;

  /** A depth, not a flag, so nested callers cannot switch scheduling back on for each other. */
  private static suppressionDepth = 0;

  private static discarded = new WeakSet<object>();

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
        AutoSyncService.scheduleSync();
      });
      table.hook('updating', (modifications, _primKey, obj, transaction) => {
        if (AutoSyncService.isDiscarded(transaction)) return;
        // A form saved without edits changes nothing the cloud has not got.
        if (isNoOpUpdate(modifications as Record<string, unknown>, obj as unknown as StoredRow))
          return;
        AutoSyncService.scheduleSync();
      });
      table.hook('deleting', (_primKey, _obj, transaction) => {
        if (AutoSyncService.isDiscarded(transaction)) return;
        AutoSyncService.scheduleSync();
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

  private static scheduleSync(): void {
    if (AutoSyncService.suppressionDepth > 0) return;
    // The mark comes before the debounce: it is what stops a later pull erasing the edit.
    sync.markChanged();
    markBackupDue();
    sync.schedulePush();
  }
}
