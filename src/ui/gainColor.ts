import { roundReturn } from '@/shared/NumberFormat';

/**
 * Green for a gain, red for a loss, neutral for what shows as zero or nothing.
 * Only for returns and P/L: a balance or a rate is never coloured. Rounds as the
 * text does, so "0.00%" is never red.
 */
export function gainColor(
  value: number | undefined
): 'success.main' | 'error.main' | 'text.secondary' {
  if (value === undefined || !Number.isFinite(value)) return 'text.secondary';
  const shown = roundReturn(value);
  if (shown === 0) return 'text.secondary';
  return shown > 0 ? 'success.main' : 'error.main';
}
