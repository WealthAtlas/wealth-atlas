import type { TableName } from '@/platform/tables';

import type { SyncConflict, SyncOverwrite } from './conflict';

export interface Snapshot {
  schemaVersion: number;
  data: Record<TableName, unknown[]>;
}

export interface SyncStatus {
  enabled: boolean;
  keyId?: string;
  lastSyncAt?: string;
  autoSyncEnabled: boolean;
  /** When this device first changed something the cloud has not seen. */
  pendingChangeSince?: string;
  /** A refused sync awaiting the user's decision. */
  conflict?: SyncConflict;
  /** A push that replaced another device's push. A report, not a question. */
  overwrite?: SyncOverwrite;
  /** Why this device's data no longer fits in the cloud. */
  tooLarge?: string;
}

export interface RemoteDataResponse<TMeta = unknown> {
  keyId: string;
  version: number;
  payload: string;
  meta: TMeta;
  updatedAt?: string;
}
