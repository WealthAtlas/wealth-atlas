/** The grouping a money input uses: lakhs for rupees. Both point with ".", as parsing expects. */
export function inputLocale(currency: string | undefined): 'en-US' | 'en-IN' {
  return currency === 'INR' ? 'en-IN' : 'en-US';
}

export type ParsedNumberText = { ok: true; value: number | undefined } | { ok: false };

/**
 * Reads what was typed or pasted into a number field: digits with at most
 * `decimals` places; commas, spaces and currency symbols are ignored. Empty or a
 * lone point is no value yet. Anything else (an exponent, a sign, one decimal
 * too many) is refused, so the field keeps its last text and the figure never
 * changes without the user seeing it.
 */
export function parseNumberText(text: string, decimals: number): ParsedNumberText {
  const pattern = decimals > 0 ? new RegExp(`^\\d*\\.?\\d{0,${decimals}}$`) : /^\d*$/;
  const digits = text.replace(/[,\s\p{Sc}]/gu, '');
  if (!pattern.test(digits)) return { ok: false };
  return { ok: true, value: digits === '' || digits === '.' ? undefined : parseFloat(digits) };
}

/**
 * A number as input text: grouped, rounded to the field's decimals, trailing
 * zeros dropped. The locale must group with "," and point with ".", which is
 * what `parseNumberText` reads back.
 */
export function formatNumberText(
  value: number | undefined,
  decimals: number,
  locale: 'en-US' | 'en-IN' = 'en-US'
): string {
  if (value === undefined || !Number.isFinite(value)) return '';
  return value.toLocaleString(locale, { maximumFractionDigits: decimals });
}

/**
 * The field's text after its value changed. Text that already reads as the value
 * is kept, so "1." or "0." survives mid-typing (a caller may store 0 as no
 * value); anything else follows the new value.
 */
export function syncNumberText(
  text: string,
  value: number | undefined,
  decimals: number,
  locale?: 'en-US' | 'en-IN'
): string {
  const typed = parseNumberText(text, decimals);
  return typed.ok && (typed.value || undefined) === (value || undefined)
    ? text
    : formatNumberText(value, decimals, locale);
}
