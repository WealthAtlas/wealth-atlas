import { Logger } from '@/shared/Logger';
import { readAllTables, replaceAllTables, withTransaction } from '@/platform/database';

import { rehydrateSnapshotDates } from '@/platform/rehydrateDates';

import { emitDatabaseReplaced } from '@/platform/databaseEvents';
import { buildSyncApiUrl } from './config';
import {
  clearSyncConflict,
  decidePull,
  decidePush,
  getSyncConflict,
  getSyncTooLarge,
  setSyncTooLarge,
  setSyncConflict,
  SyncConflict,
  SyncConflictError,
  SyncDirection,
} from './conflict';
import { CryptoMeta, decryptJson, encryptJson } from './crypto';
import {
  clearPendingChange,
  getChangeCount,
  getKeyId,
  getLastRemoteVersion,
  getLastSyncAt,
  getPassphrase,
  getPendingChangeSince,
  setKeyId,
  setLastRemoteVersion,
  setLastSyncAt,
  setPassphrase,
} from './state';
import { RemoteDataResponse, Snapshot, SyncStatus } from './types';

export class SyncApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'SyncApiError';
  }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const url = buildSyncApiUrl(path);
  // Content-Type only with a body: on a GET it forces a CORS preflight, doubling billed calls.
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json', ...init?.headers } : init?.headers,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new SyncApiError(res.status, `API ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

/** The cloud's current version: the pointer alone, never the blob. */
async function fetchRemoteVersion(keyId: string): Promise<number> {
  return (await api<{ version: number }>(`/data/${encodeURIComponent(keyId)}/version`)).version;
}

/** Sync snapshot version, unrelated to the Dexie version. No upgrade chain: older snapshots import as they stand. */
const SNAPSHOT_VERSION = 31;

function getSchemaVersion(): number {
  return SNAPSHOT_VERSION;
}

/**
 * Refuses a snapshot from a newer build: importing it drops the fields this build
 * cannot name, and the next push writes the truncated copy over the cloud.
 */
function requireReadableSnapshot(snapshot: Snapshot): Snapshot {
  if (snapshot.schemaVersion > SNAPSHOT_VERSION) {
    throw new Error(
      `The cloud copy was written by a newer version of Wealth Atlas ` +
        `(snapshot v${snapshot.schemaVersion} where this device reads v${SNAPSHOT_VERSION}). ` +
        'Update this device before syncing. Nothing here has been changed.'
    );
  }
  return snapshot;
}

/** JSON turns every Date column into a string; convert them back before writing. */
function rehydrateSnapshot(snapshot: Snapshot): void {
  rehydrateSnapshotDates(snapshot.data as unknown as Record<string, Record<string, unknown>[]>);
}

/**
 * The backend keeps a snapshot in one DynamoDB item, capped at 400 KB; this
 * leaves room for the key and metadata beside the payload.
 *
 * shortcut: one item per dataset; split the payload or move it to S3 when this
 * limit is reached.
 */
const MAX_PAYLOAD_CHARS = 380_000;

/** Encrypts a snapshot, refusing one the backend would fail to store. */
async function sealSnapshot(snapshot: Snapshot, passphrase: string) {
  const sealed = await encryptJson(snapshot, passphrase, snapshot.schemaVersion);
  if (sealed.payload.length > MAX_PAYLOAD_CHARS) {
    const kb = (chars: number) => Math.ceil(chars / 1000);
    throw new SnapshotTooLargeError(
      `Your data is too large to sync (${kb(sealed.payload.length)} KB of a ` +
        `${kb(MAX_PAYLOAD_CHARS)} KB limit). Changes stay on this device only; ` +
        'export a backup to keep a second copy.'
    );
  }
  return sealed;
}

class SnapshotTooLargeError extends Error {}

async function exportSnapshot(): Promise<Snapshot> {
  return {
    schemaVersion: getSchemaVersion(),
    data: (await readAllTables()) as Snapshot['data'],
  };
}

/** Where the cloud is, for the conflict card. Best effort: a failure must not stop the conflict being raised. */
async function probeRemote(keyId: string): Promise<{ version?: number; updatedAt?: string }> {
  try {
    const resp = await api<RemoteDataResponse<CryptoMeta>>(`/data/${encodeURIComponent(keyId)}`);
    return { version: resp.version, updatedAt: resp.updatedAt };
  } catch (error) {
    Logger.warn('Could not read the current state of the cloud copy:', error);
    return {};
  }
}

/**
 * Runs remote operations one at a time. The poll can fire inside the push
 * debounce, and an interleaved pull and push on one device would upload a
 * half-replaced database; compare-and-swap cannot catch a race with itself.
 */
let sequence: Promise<unknown> = Promise.resolve();

function runExclusive<T>(operation: () => Promise<T>): Promise<T> {
  const result = sequence.then(() => operation());
  // Never carry a rejection forward, or one failed sync fails every later one.
  sequence = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

function raiseConflict(
  direction: SyncDirection,
  baseVersion: number | undefined,
  remoteVersion: number,
  remoteUpdatedAt?: string
): never {
  const conflict: SyncConflict = {
    direction,
    baseVersion,
    remoteVersion,
    pendingSince: getPendingChangeSince(),
    remoteUpdatedAt,
    detectedAt: new Date().toISOString(),
  };
  setSyncConflict(conflict);
  Logger.warn(
    `Sync ${direction} refused: local base v${baseVersion ?? '?'} against remote v${remoteVersion}`
  );
  throw new SyncConflictError(conflict);
}

async function importSnapshot(incoming: Snapshot, beforeWrite?: () => void): Promise<void> {
  const snapshot = requireReadableSnapshot(incoming);
  rehydrateSnapshot(snapshot);

  // Suppressed: `bulkPut` fires the change hooks, which would mark the import as unpushed work.
  const { AutoSyncService } = await import('./AutoSyncService');
  await AutoSyncService.withoutScheduling(() =>
    withTransaction(async () => {
      beforeWrite?.();
      await replaceAllTables(snapshot.data, 'put');
    })
  );

  clearPendingChange();
  clearSyncConflict();
  setSyncTooLarge(undefined);

  emitDatabaseReplaced();
}

async function pushSnapshot(
  passphrase: string | undefined,
  options: { force: boolean }
): Promise<{ version: number }> {
  const keyId = getKeyId();
  if (!keyId) throw new Error('Sync not set up');

  const actualPassphrase = passphrase || getPassphrase();
  if (!actualPassphrase) throw new Error('No passphrase provided and none stored');

  const baseVersion = getLastRemoteVersion();

  // Checked before encrypting and uploading, so a stale device never spends a PUT
  // to find out. A forced push (the user chose this device in a conflict)
  // overwrites whatever version is there now.
  const remoteVersion = await fetchRemoteVersion(keyId);
  if (!options.force && decidePush({ baseVersion, remoteVersion }) === 'conflict') {
    raiseConflict('push', baseVersion, remoteVersion, (await probeRemote(keyId)).updatedAt);
  }

  const changesBefore = getChangeCount();
  const snapshot = await exportSnapshot();
  const { payload, meta } = await sealSnapshot(snapshot, actualPassphrase).catch(error => {
    if (error instanceof SnapshotTooLargeError) setSyncTooLarge(error.message);
    throw error;
  });

  // Checked again by the server, atomically: another device writing between the
  // read above and this PUT is refused with a 409 rather than silently replaced.
  let resp: RemoteDataResponse<CryptoMeta>;
  try {
    resp = await api<RemoteDataResponse<CryptoMeta>>(`/data/${encodeURIComponent(keyId)}`, {
      method: 'PUT',
      body: JSON.stringify({ payload, meta, expectedVersion: remoteVersion }),
    });
  } catch (error) {
    // Another device wrote between the check and this PUT; nothing was stored.
    if (error instanceof SyncApiError && error.status === 409) {
      const remote = await probeRemote(keyId);
      raiseConflict('push', baseVersion, remote.version ?? -1, remote.updatedAt);
    }
    throw error;
  }

  setLastRemoteVersion(resp.version);
  setLastSyncAt(new Date().toISOString());
  // Only a completed push clears this, and only if no edit landed after the
  // snapshot was read: that edit is not in the cloud yet.
  if (getChangeCount() === changesBefore) clearPendingChange();
  clearSyncConflict();
  setSyncTooLarge(undefined);

  return { version: resp.version };
}

/**
 * Replaces every local table with a snapshot's rows, refused while this device
 * holds work the cloud has never seen. That refusal is the whole safeguard.
 */
async function replaceFromSnapshot(
  snapshot: Snapshot,
  version: number,
  baseVersion: number | undefined,
  options: { force: boolean; remoteUpdatedAt?: string }
): Promise<{ version: number | null }> {
  let beforeWrite: (() => void) | undefined;
  if (!options.force) {
    const changesAtDecision = getChangeCount();
    // An edit saved after the decision above must not be replaced unseen.
    beforeWrite = () => {
      if (getChangeCount() !== changesAtDecision)
        raiseConflict('pull', baseVersion, version, options.remoteUpdatedAt);
    };
    const decision = decidePull({
      baseVersion,
      remoteVersion: version,
      hasUnpushedChanges: Boolean(getPendingChangeSince()),
    });
    if (decision === 'skip') return { version: null };
    if (decision === 'conflict')
      raiseConflict('pull', baseVersion, version, options.remoteUpdatedAt);
  }

  await importSnapshot(snapshot, beforeWrite);
  setLastRemoteVersion(version);
  setLastSyncAt(new Date().toISOString());
  return { version };
}

async function pullSnapshot(
  passphrase: string | undefined,
  options: { force: boolean }
): Promise<{ version: number | null }> {
  const keyId = getKeyId();
  if (!keyId) throw new Error('Sync not set up');

  const actualPassphrase = passphrase || getPassphrase();
  if (!actualPassphrase) throw new Error('No passphrase provided and none stored');

  const baseVersion = getLastRemoteVersion();

  // Most polls find nothing new: settle that on the pointer, not the blob. Any
  // other version is decided by `decidePull` with the snapshot in hand.
  if ((await fetchRemoteVersion(keyId)) === (baseVersion ?? -1)) return { version: null };

  const resp = await api<RemoteDataResponse<CryptoMeta>>(`/data/${encodeURIComponent(keyId)}`);

  // Decrypted first: a wrong passphrase must change nothing.
  const snapshot = await decryptJson<Snapshot>(resp.payload, resp.meta, actualPassphrase);

  const result = await replaceFromSnapshot(snapshot, resp.version, baseVersion, {
    force: options.force,
    remoteUpdatedAt: resp.updatedAt,
  });

  return result;
}

export class SyncService {
  static getStatus(): SyncStatus {
    return {
      enabled: Boolean(getKeyId()),
      keyId: getKeyId(),
      lastSyncAt: getLastSyncAt(),
      pendingChangeSince: getPendingChangeSince(),
      conflict: getSyncConflict(),
      tooLarge: getSyncTooLarge(),
      needsRelink: Boolean(getKeyId()) && !getPassphrase(),
    };
  }

  static async setupSync(passphrase: string): Promise<{ keyId: string; version: number }> {
    return runExclusive(async () => {
      const changesBefore = getChangeCount();
      const snapshot = await exportSnapshot();
      const { payload, meta } = await sealSnapshot(snapshot, passphrase);
      const resp = await api<RemoteDataResponse<CryptoMeta>>('/data', {
        method: 'POST',
        body: JSON.stringify({ payload, meta }),
      });
      setKeyId(resp.keyId);
      setLastRemoteVersion(resp.version);
      setLastSyncAt(new Date().toISOString());
      // An edit made during the upload is not in the cloud yet.
      if (getChangeCount() === changesBefore) clearPendingChange();
      clearSyncConflict();
      setSyncTooLarge(undefined);
      setPassphrase(passphrase);

      return { keyId: resp.keyId, version: resp.version };
    });
  }

  /** Adopts an existing key, replacing this device with the cloud copy. The Settings form warns first. */
  static async linkSync(keyId: string, passphrase: string): Promise<void> {
    return runExclusive(async () => {
      const resp = await api<RemoteDataResponse<CryptoMeta>>(`/data/${encodeURIComponent(keyId)}`);
      const snapshot = await decryptJson<Snapshot>(resp.payload, resp.meta, passphrase);
      await replaceFromSnapshot(snapshot, resp.version, undefined, { force: true });
      setKeyId(resp.keyId);
      setPassphrase(passphrase);
    });
  }

  /** Takes the cloud copy, refusing while this device holds unpushed work. Runs at startup and on every poll. */
  static async pull(passphrase?: string): Promise<{ version: number | null }> {
    return runExclusive(() => pullSnapshot(passphrase, { force: false }));
  }

  static async push(passphrase?: string): Promise<{ version: number }> {
    return runExclusive(() => pushSnapshot(passphrase, { force: false }));
  }

  /** The only exit from a conflict: the user keeps one copy and the other is overwritten. */
  static async resolveConflict(
    resolution: 'keep-local' | 'take-remote',
    passphrase?: string
  ): Promise<void> {
    return runExclusive(async () => {
      if (!getSyncConflict()) return;

      if (resolution === 'take-remote') {
        await pullSnapshot(passphrase, { force: true });
        return;
      }

      await pushSnapshot(passphrase, { force: true });
    });
  }

  static async unlink(): Promise<void> {
    // Behind any sync in flight, which would otherwise write its version back.
    return runExclusive(async () => {
      setKeyId(undefined);
      setLastRemoteVersion(undefined);
      setLastSyncAt(undefined);
      setPassphrase(undefined);
      clearPendingChange();
      clearSyncConflict();
      setSyncTooLarge(undefined);
    });
  }

  static async autoSync(): Promise<{ version: number | null }> {
    const keyId = getKeyId();
    const passphrase = getPassphrase();

    if (!keyId || !passphrase) {
      return { version: null };
    }

    try {
      return await this.pull();
    } catch (error) {
      // Recorded and shown in Settings; only the user's answer clears it.
      if (error instanceof SyncConflictError) {
        Logger.warn('Auto-sync stopped: this device and the cloud have both changed');
        return { version: null };
      }
      Logger.warn('Auto-sync failed:', error);
      return { version: null };
    }
  }
}
