import { parseIsoDay } from './DateUtils';

/** Readers for untrusted JSON, mostly what a model returned. Anything unusable is undefined. */

export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** A finite number, or a string that parses to one. */
export function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

/** A non-blank string, trimmed. */
export function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/** A real calendar day written as `YYYY-MM-DD`. */
export function asDate(value: unknown): Date | undefined {
  const text = asString(value);
  return text ? parseIsoDay(text) : undefined;
}

/** Two decimal places. */
export function round(value: number): number;
export function round(value: number | undefined): number | undefined;
export function round(value: number | undefined): number | undefined {
  return value === undefined ? undefined : Math.round(value * 100) / 100;
}
