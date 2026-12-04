import { createEvent } from '@/shared/createEvent';

/**
 * "Every table was just rewritten underneath you": a sync pull, a backup restore,
 * or the startup value refresh. Views reload what they read on mount. Not a
 * substitute for reloading after a container's own writes.
 */
const replaced = createEvent('database-replaced');

export const onDatabaseReplaced = replaced.on;

export function emitDatabaseReplaced(): void {
  replaced.emit();
}
