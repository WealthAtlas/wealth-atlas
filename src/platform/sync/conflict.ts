import { Logger } from '@/shared/Logger';
import { createEvent } from '@/shared/createEvent';

/**
 * Sync conflict detection. Both directions replace the whole database, so neither
 * side is ever discarded by inference: a push may only overwrite the version it
 * was based on, a pull may only replace a device that has published everything,
 * and anything else is the user's decision with both copies intact.
 */

export type SyncDirection = 'push' | 'pull';

/** A divergence that was refused. Held until the user resolves it. */
export interface SyncConflict {
  /** The operation that was refused. */
  direction: SyncDirection;
  /** The remote version this device's data is based on. */
  baseVersion?: number;
  /** The version now in the cloud. */
  remoteVersion: number;
  /** When this device first changed something it has not pushed. */
  pendingSince?: string;
  /** When the cloud copy was last saved: what the user picks a copy by. Best effort. */
  remoteUpdatedAt?: string;
  detectedAt: string;
}

export type PushDecision = 'push' | 'conflict';
export type PullDecision = 'skip' | 'import' | 'conflict';

/**
 * Whether this device may replace the remote blob: only if the cloud is still on
 * the exact version this device is based on. The server repeats the check
 * atomically (`expectedVersion`), so this one only saves a stale device the upload.
 *
 * Equality, not "not ahead": the version is minted by the server, so a remote
 * version *below* the base means the blob was replaced (a recreated key, a reset
 * backend), and pushing over it would replace a stranger's data. An unknown base
 * is a conflict too: a device that cannot say what it is based on is not current.
 */
export function decidePush(input: { baseVersion?: number; remoteVersion: number }): PushDecision {
  if (input.baseVersion === undefined) return 'conflict';
  return input.remoteVersion === input.baseVersion ? 'push' : 'conflict';
}

/**
 * Whether a pull may replace every local table: only if this device holds nothing
 * the cloud has not got (`hasUnpushedChanges`). A remote version *below* the base
 * means a different blob (see `decidePush`), so it is a conflict, not a skip.
 */
export function decidePull(input: {
  baseVersion?: number;
  remoteVersion: number;
  hasUnpushedChanges: boolean;
}): PullDecision {
  const base = input.baseVersion ?? -1;
  if (input.remoteVersion === base) return 'skip';
  if (input.remoteVersion < base) return 'conflict';
  return input.hasUnpushedChanges ? 'conflict' : 'import';
}

/**
 * Raised instead of completing a destructive sync. Named so the UI can offer the
 * two resolutions rather than showing a toast the user can only dismiss.
 */
export class SyncConflictError extends Error {
  constructor(readonly conflict: SyncConflict) {
    super(
      conflict.direction === 'push'
        ? 'The cloud has changes this device has not seen, so pushing would delete them. ' +
            'Resolve the conflict in Settings.'
        : 'This device has changes the cloud has not seen, so pulling would delete them. ' +
            'Resolve the conflict in Settings.'
    );
    this.name = 'SyncConflictError';
  }
}

/**
 * Persisted, not just held in memory: a conflict outlives the tab that found it,
 * and a reload must not look like a resolution.
 */
const CONFLICT_KEY = 'sync.conflict';

const changed = createEvent<SyncConflict | undefined>('sync-conflict');
const notify = changed.emit;

export function getSyncConflict(): SyncConflict | undefined {
  const raw = localStorage.getItem(CONFLICT_KEY);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as SyncConflict;
  } catch (error) {
    // Unreadable is treated as absent, but the key is dropped: leaving it would
    // make every subsequent read fail the same way.
    Logger.warn('Discarding an unreadable sync conflict record:', error);
    localStorage.removeItem(CONFLICT_KEY);
    return undefined;
  }
}

export function setSyncConflict(conflict: SyncConflict): void {
  localStorage.setItem(CONFLICT_KEY, JSON.stringify(conflict));
  notify(conflict);
}

export function clearSyncConflict(): void {
  if (!localStorage.getItem(CONFLICT_KEY)) return;
  localStorage.removeItem(CONFLICT_KEY);
  notify(undefined);
}

/**
 * Why the last push was too large to store, until a push fits again. Persisted
 * like a conflict: the push that finds out runs in the background.
 */
const TOO_LARGE_KEY = 'sync.tooLarge';

export function getSyncTooLarge(): string | undefined {
  return localStorage.getItem(TOO_LARGE_KEY) || undefined;
}

export function setSyncTooLarge(message: string | undefined): void {
  if (message) localStorage.setItem(TOO_LARGE_KEY, message);
  else if (localStorage.getItem(TOO_LARGE_KEY)) localStorage.removeItem(TOO_LARGE_KEY);
  else return;
  notify(getSyncConflict());
}

export const onSyncConflictChanged = changed.on;
