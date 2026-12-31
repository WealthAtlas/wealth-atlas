import { SettingsRepository } from './SettingsRepository';
import { defaultSettings, ISettings } from '@/shared/Settings';
import { ALL_TABLES, db, readAllTables, replaceAllTables, withTransaction } from './database';
import { rehydrateSnapshotDates } from './rehydrateDates';
import { emitDatabaseReplaced } from './databaseEvents';
import { AutoSyncService } from '@/platform/sync/AutoSyncService';
import { sync } from '@/platform/sync/client';
import type { TableName } from './tables';
import { Logger } from '@/shared/Logger';

export interface BackupData {
  version: string;
  timestamp: string;
  /** `settings` and `currencyRates` (2.1.0), `plans` (4.0.0) and `insights` (16.0.0) are
   * absent from older files, which restore those tables empty or with defaults; their
   * `decisions` (2.6.0 to 3.0.0) are ignored. */
  data: Partial<Record<TableName, unknown[]>>;
}

export class BackupService {
  /**
   * The version stamped on an exported file.
   *
   * A file older than this one restores exactly as it stands: a field added
   * since reads as absent, which is what the defaults are for, and a field
   * removed since is one nothing reads. Only the other direction is refused —
   * see `upgradeBackupData`.
   */
  private static readonly BACKUP_VERSION = '17.0.0';

  /**
   * Export all data from the database as a JSON string
   */
  static async exportData({ withoutSecrets = false } = {}): Promise<string> {
    try {
      Logger.info('Starting data export...');

      // One transaction: a file must not hold half of a change.
      const data = (await db.transaction('r', ALL_TABLES, readAllTables)) as BackupData['data'];
      if (withoutSecrets) {
        data.settings = (data.settings as ISettings[]).map(row => ({ ...row, secrets: undefined }));
      }
      const jsonString = this.toBackupFile(data);
      Logger.info('Data export completed successfully');
      return jsonString;
    } catch (error) {
      Logger.error('Error exporting data:', error);
      throw new Error(
        `Failed to export data: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Import data from a JSON string, clearing existing data first. `check` runs once the
   * transaction holds its lock; when it throws, nothing is replaced.
   */
  static async importData(jsonString: string, check?: () => void): Promise<void> {
    try {
      Logger.info('Starting data import...');

      // Parse and validate the JSON
      const backupData = this.validateBackupData(jsonString);

      // Refuse a file from a newer build, then turn the ISO date strings JSON
      // gave us back into real Dates before they hit IndexedDB.
      this.upgradeBackupData(backupData);

      // Suppressed so the restore does not arm a push per row: a whole database
      // arriving one `bulkAdd` at a time would otherwise fire the debounced push
      // repeatedly while the store is still half-written. The restored rows
      // reach the cloud on the user's next edit.
      // One transaction, so a failed `bulkAdd` rolls the wipe back instead of
      // leaving a half-empty store — the same guarantee the sync import has.
      await AutoSyncService.withoutScheduling(() =>
        withTransaction(async () => {
          Logger.info('Replacing every table with the backup...');
          // A file with no secrets (Claude's backup, or an older one) keeps this device's.
          const { secrets } = await new SettingsRepository().get();
          check?.();
          const rows = backupData.data.settings as ISettings[] | undefined;
          const restored = rows?.length || !secrets ? rows : [defaultSettings()];
          backupData.data.settings = restored?.map(row => ({
            ...row,
            secrets: row.secrets ?? secrets,
          }));
          await replaceAllTables(backupData.data, 'add');
          // Unsent work, or the next pull replaces the restore without asking.
          sync.markChanged();
        })
      );

      emitDatabaseReplaced();

      Logger.info('Data import completed successfully');
    } catch (error) {
      Logger.error('Error importing data:', error);
      throw new Error(
        `Failed to import data: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Download data as a JSON file
   */
  static async downloadBackup(): Promise<void> {
    try {
      const jsonString = await this.exportData();
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `wealth-atlas-backup-${timestamp}.json`;

      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      URL.revokeObjectURL(url);
      Logger.info(`Backup downloaded as ${filename}`);
    } catch (error) {
      Logger.error('Error downloading backup:', error);
      throw error;
    }
  }

  /**
   * Upload and import data from a file
   */
  static async uploadAndImport(file: File): Promise<void> {
    try {
      Logger.info('Starting file upload and import...');

      if (!file.type.includes('json') && !file.name.endsWith('.json')) {
        throw new Error('Please select a valid JSON file');
      }

      const fileContent = await this.readFileAsText(file);
      await this.importData(fileContent);
    } catch (error) {
      Logger.error('Error uploading and importing data:', error);
      throw error;
    }
  }

  /**
   * Validate the backup data structure
   */
  private static validateBackupData(jsonString: string): BackupData {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonString);
    } catch (error) {
      Logger.error('Invalid JSON format:', error);
      throw new Error('Invalid JSON format');
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid backup file format');
    }

    const backupData = parsed as Partial<BackupData>;

    if (!backupData.version || !backupData.timestamp || !backupData.data) {
      throw new Error('Missing required backup file fields (version, timestamp, data)');
    }

    const requiredTables = [
      'assets',
      'investments',
      'sips',
      'expenses',
      'loans',
      'emis',
      'payments',
      'goals',
      'allocations',
    ];

    for (const table of requiredTables) {
      if (!Array.isArray(backupData.data[table as TableName])) {
        throw new Error(`Invalid or missing ${table} data in backup file`);
      }
    }

    return backupData as BackupData;
  }

  /**
   * Refuses a file this build cannot read, then turns the ISO date strings JSON
   * gave us back into real Dates. Mutates `backupData` in place.
   *
   * Only a *newer* file is refused. Reading an older one loses nothing, because
   * this build knows every field in it; reading a newer one would silently drop
   * whatever it has no place for and then write the truncated shape back.
   */
  private static upgradeBackupData(backupData: BackupData): void {
    const majorVersion = Number.parseInt(backupData.version.split('.')[0], 10);

    if (Number.isNaN(majorVersion)) {
      throw new Error(`Unrecognised backup version "${backupData.version}"`);
    }

    if (majorVersion > Number.parseInt(this.BACKUP_VERSION, 10)) {
      throw new Error(
        `Backup was created by a newer version of Wealth Atlas (${backupData.version}). ` +
          'Update this device before restoring.'
      );
    }

    rehydrateSnapshotDates(backupData.data as unknown as Record<string, Record<string, unknown>[]>);
  }

  /** Writes rows as a restorable backup file. */
  private static toBackupFile(data: BackupData['data']): string {
    const backupData: BackupData = {
      version: this.BACKUP_VERSION,
      timestamp: new Date().toISOString(),
      data,
    };
    return JSON.stringify(backupData, null, 2);
  }

  /**
   * Read file content as text
   */
  private static readFileAsText(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsText(file);
    });
  }
}
