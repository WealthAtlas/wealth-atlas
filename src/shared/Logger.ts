/* eslint-disable no-console */
export type LogLevel = 'info' | 'warning' | 'error';

export interface LogRow {
  id: number;
  at: Date;
  level: LogLevel;
  text: string;
  /** Stacks, and whatever else was given. */
  detail?: string;
}

/** Rows kept; the oldest go first. */
const KEEP = 1000;

let rows: readonly LogRow[] = [];
let lastId = 0;
let isTelling = false;
const listeners = new Set<() => void>();

/** Later, and once for many rows: some are written while React renders. */
function tell(): void {
  if (isTelling) return;
  isTelling = true;
  queueMicrotask(() => {
    isTelling = false;
    for (const listener of [...listeners]) listener();
  });
}

function asText(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    // Not `String(value)`: it throws for an object without a prototype, and a log line must never stop the work.
    return Object.prototype.toString.call(value);
  }
}

/** Kept as text: an object could change later, and would be held in memory. */
function keep(level: LogLevel, args: unknown[]): void {
  const [first, ...rest] = args;
  const errors = args.filter(arg => arg instanceof Error);
  const others = rest.filter(arg => !(arg instanceof Error) && arg !== undefined);
  const text = [...(first instanceof Error ? [] : [asText(first)]), ...errors.map(e => e.message)];
  const detail = [...errors.map(e => e.stack ?? ''), ...others.map(asText)].filter(Boolean);
  const row = { id: ++lastId, at: new Date(), level, text: text.join(' ') };
  rows = [...rows.slice(1 - KEEP), detail.length ? { ...row, detail: detail.join('\n\n') } : row];
  tell();
}

/**
 * Diagnostics: to the console and to the Logs page. For debugging live, so in the memory of this tab only: never saved, synced or
 * backed up, and gone at a reload. Never give it a key, a passphrase or whole records.
 */
export const Logger = {
  error: (...args: unknown[]): void => {
    console.error(...args);
    keep('error', args);
  },
  warn: (...args: unknown[]): void => {
    console.warn(...args);
    keep('warning', args);
  },
  info: (...args: unknown[]): void => {
    console.info(...args);
    keep('info', args);
  },

  /** Oldest first; another array after each change. */
  rows: (): readonly LogRow[] => rows,
  clear: (): void => {
    rows = [];
    tell();
  },
  onChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
