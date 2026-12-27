/**
 * An SVG line through `values`, evenly spaced over `width`, its highest point at the top of
 * `height` and zero at the bottom. Undefined with nothing to draw: under two points, or none
 * above zero.
 */
export function reliefLine(values: number[], width: number, height: number): string | undefined {
  const peak = Math.max(...values);
  if (values.length < 2 || !(peak > 0)) return undefined;
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * width;
    const y = height * (1 - Math.max(value, 0) / peak);
    return `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
  });
  return `M${points.join('L')}`;
}
