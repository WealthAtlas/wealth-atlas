/** A value known on a date: a stored year-end, a recorded value, a maturity payout. */
export interface ValuePoint {
  date: Date;
  value: number;
}

/** Money in (positive) or out (negative) on a date. */
export interface Flow {
  date: Date;
  amount: number;
}

/**
 * The value on `on`, between two known points, by Modified Dietz: the segment's gain (end value
 * less start value less money in) is shared by capital × time, so it is exact at both points and
 * money earns only once it is in. Closed form; no IRR solver, whose sub-year rounding
 * (`IRRCalculator.calculateFutureValueOnIRR`) would flatten every point inside a one-year segment.
 * `flows` are those strictly after `p0.date`; later ones than `on` are ignored.
 */
export function segmentValue(p0: ValuePoint, p1: ValuePoint, flows: Flow[], on: Date): number {
  const inSegment = flows.filter(flow => flow.date > p0.date && flow.date <= p1.date);
  const moneyIn = (till: Date) =>
    inSegment.filter(flow => flow.date <= till).reduce((sum, flow) => sum + flow.amount, 0);
  const capitalTime = (till: Date) =>
    p0.value * (till.getTime() - p0.date.getTime()) +
    inSegment
      .filter(flow => flow.date <= till)
      .reduce((sum, flow) => sum + flow.amount * (till.getTime() - flow.date.getTime()), 0);

  const gain = p1.value - p0.value - moneyIn(p1.date);
  const whole = capitalTime(p1.date);
  // Nothing (or less than nothing) was in for any time: share the gain by time alone.
  const share =
    whole > 0
      ? capitalTime(on) / whole
      : (on.getTime() - p0.date.getTime()) / (p1.date.getTime() - p0.date.getTime());
  return p0.value + moneyIn(on) + gain * share;
}
