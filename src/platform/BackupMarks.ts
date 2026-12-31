/**
 * What this browser knows about its copies on the Mac, in `localStorage`, so that every tab sees the same.
 * No imports: the Dexie hooks and the database itself mark changes here.
 */
const CHANGED = 'backup.changed';
const SAVED = 'backup.saved';
const SAVED_AT = 'backup.savedAt';
const ERROR = 'backup.error';

/** Called inside the change's transaction, so a copy read after it waits for the change. */
export function markBackupDue(): void {
  // Not `randomUUID`, which a page on plain http lacks: throwing here would fail the user's edit.
  localStorage.setItem(CHANGED, crypto.getRandomValues(new Uint32Array(4)).join('-'));
}

/** Another one with each change. Read it before the data: a change that comes meanwhile is for the next copy. */
export const changeMark = (): string => localStorage.getItem(CHANGED) ?? '';
export const savedMark = (): string => localStorage.getItem(SAVED) ?? '';
export const savedAt = (): string | undefined => localStorage.getItem(SAVED_AT) ?? undefined;
export const backupError = (): string | undefined => localStorage.getItem(ERROR) ?? undefined;

export function recordSaved(mark: string, at: string): void {
  localStorage.setItem(SAVED, mark);
  localStorage.setItem(SAVED_AT, at);
  localStorage.removeItem(ERROR);
}

export const recordFailed = (message: string): void => localStorage.setItem(ERROR, message);
