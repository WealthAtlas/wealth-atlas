import { createSync } from 'wealth-sync';
import { readAllTables, replaceAllTables, withTransaction, db } from '@/platform/database';
import { emitDatabaseReplaced } from '@/platform/databaseEvents';
import { rehydrateSnapshotDates } from '@/platform/rehydrateDates';
import { Logger } from '@/shared/Logger';
import { AutoSyncService } from './AutoSyncService';

/** Sync snapshot version, unrelated to the Dexie version. No upgrade chain: older snapshots import as they stand. */
const SNAPSHOT_VERSION = 31;

type Rows = Record<string, Record<string, unknown>[]>;

export const sync = createSync<Rows>({
  // Linked devices hold their key and passphrase under it: another prefix unlinks them all.
  prefix: 'sync.',
  // Of whoever deploys the app. No default: a fork would push its data into someone else's account.
  apiUrl: import.meta.env.VITE_SYNC_API_URL || undefined,
  appName: 'Wealth Atlas',
  schemaVersion: SNAPSHOT_VERSION,
  read: async () => (await readAllTables()) as Rows,
  replace: async (data, check) => {
    rehydrateSnapshotDates(data);
    // Suppressed: `bulkPut` fires the change hooks, which would mark the import as unpushed work.
    await AutoSyncService.withoutScheduling(() =>
      withTransaction(async () => {
        await db.settings.count(); // the transaction holds its lock once this is answered
        check();
        await replaceAllTables(data, 'put');
      })
    );
    emitDatabaseReplaced();
  },
  log: Logger,
});
