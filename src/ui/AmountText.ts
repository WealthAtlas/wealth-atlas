/** An amount as input text: at most two decimals, no trailing zeros, blank for zero. */
export function formatAmountText(value: number): string {
  if (!(value > 0)) return '';
  return value.toFixed(2).replace(/\.?0+$/, '');
}

export type ParsedNumberText = { ok: true; value: number | undefined } | { ok: false };

/**
 * Reads what was typed into a number field: plain digits with at most `decimals`
 * places. Empty or a lone point is no value yet. Anything else (a comma, an
 * exponent, a sign, one decimal too many) is refused, so the field keeps its
 * last text and the figure never changes without the user seeing it.
 */
export function parseNumberText(text: string, decimals: number): ParsedNumberText {
  const pattern = decimals > 0 ? new RegExp(`^\\d*\\.?\\d{0,${decimals}}$`) : /^\d*$/;
  if (!pattern.test(text)) return { ok: false };
  return { ok: true, value: text === '' || text === '.' ? undefined : parseFloat(text) };
}

/** A number as input text, rounded to the field's decimals, trailing zeros dropped. */
export function formatNumberText(value: number | undefined, decimals: number): string {
  if (value === undefined || !Number.isFinite(value)) return '';
  const fixed = value.toFixed(decimals);
  return decimals > 0 ? fixed.replace(/\.?0+$/, '') : fixed;
}
