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
 * The text of a number field as it is typed: digits grouped at once, the decimal
 * part left alone, and the cursor kept after the same digit. Grouped by pattern,
 * not by value, so leading zeros survive while a first digit is being replaced.
 */
export function formatTypedText(
  text: string,
  caret: number,
  locale: 'en-US' | 'en-IN' = 'en-US'
): { text: string; caret: number } {
  const plain = text.replace(/[,\s\p{Sc}]/gu, '');
  const [whole = '', ...fraction] = plain.split('.');
  const boundary = locale === 'en-IN' ? /\B(?=(\d{2})*\d{3}(?!\d))/g : /\B(?=(\d{3})+(?!\d))/g;
  const grouped = [whole.replace(boundary, ','), ...fraction].join('.');

  let toPass = text.slice(0, caret).replace(/[^\d.]/g, '').length;
  let position = 0;
  while (toPass > 0 && position < grouped.length) {
    if (grouped[position] !== ',') toPass--;
    position++;
  }
  return { text: grouped, caret: position };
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
