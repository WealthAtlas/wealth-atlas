/** An amount as input text: at most two decimals, no trailing zeros, blank for zero. */
export function formatAmountText(value: number): string {
  if (!(value > 0)) return '';
  return value.toFixed(2).replace(/\.?0+$/, '');
}
