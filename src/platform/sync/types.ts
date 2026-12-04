import type { TableName } from '@/platform/tables';

import type { SyncConflict } from './conflict';

export interface Snapshot {
  schemaVersion: number;
  data: Record<TableName, unknown[]>;
}

export interface SyncStatus {
  enabled: boolean;
  keyId?: string;
  lastSyncAt?: string;
  /** When this device first changed something the cloud has not seen. */
  pendingChangeSince?: string;
  /** A refused sync awaiting the user's decision. */
  conflict?: SyncConflict;
  /** Why this device's data no longer fits in the cloud. */
  tooLarge?: string;
  /** Linked but no passphrase stored (auto-sync was once switched off): syncs nothing. */
  needsRelink?: boolean;
}

export interface RemoteDataResponse<TMeta = unknown> {
  keyId: string;
  version: number;
  payload: string;
  meta: TMeta;
  updatedAt?: string;
}
