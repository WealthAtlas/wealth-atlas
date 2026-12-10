import { describe, expect, it } from 'vitest';
import { segmentValue } from './ModifiedDietz';

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe('segmentValue', () => {
  const start = { date: day('2023-12-31'), value: 100 };
  const end = { date: day('2024-12-31'), value: 110 };

  it('is exact at both known points', () => {
    expect(segmentValue(start, end, [], start.date)).toBe(100);
    expect(segmentValue(start, end, [], end.date)).toBeCloseTo(110, 9);
  });

  it('spreads the gain over time when no money moves', () => {
    expect(segmentValue(start, end, [], day('2024-07-01'))).toBeCloseTo(105, 0);
  });

  it('gives the gain to money only once it is in', () => {
    const from = { date: day('2024-01-01'), value: 0 };
    const to = { date: day('2024-12-31'), value: 110 };
    const buy = [{ date: day('2024-07-01'), amount: 100 }];
    expect(segmentValue(from, to, buy, day('2024-06-30'))).toBe(0);
    expect(segmentValue(from, to, buy, day('2024-07-01'))).toBe(100);
    expect(segmentValue(from, to, buy, to.date)).toBeCloseTo(110, 9);
  });

  it('counts a sell as money out', () => {
    const sell = [{ date: day('2024-07-01'), amount: -50 }];
    const to = { date: day('2024-12-31'), value: 55 };
    expect(segmentValue(start, to, sell, day('2024-07-01'))).toBeLessThan(55);
    expect(segmentValue(start, to, sell, to.date)).toBeCloseTo(55, 9);
  });

  it('falls back to a straight line when no capital was in', () => {
    const from = { date: day('2023-12-31'), value: 0 };
    const to = { date: day('2025-12-31'), value: 50 };
    expect(segmentValue(from, to, [], day('2024-12-31'))).toBeCloseTo(25, 1);
  });

  it('ignores money moved after the asked date', () => {
    const late = [{ date: day('2024-11-01'), amount: 1000 }];
    const to = { date: day('2024-12-31'), value: 1110 };
    expect(segmentValue(start, to, late, day('2024-01-31'))).toBeGreaterThan(100);
    expect(segmentValue(start, to, late, day('2024-01-31'))).toBeLessThan(102);
  });
});
