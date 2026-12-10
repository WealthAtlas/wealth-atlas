import { describe, expect, it } from 'vitest';
import { missingYears, rateForYear } from './YearlyRate';

describe('rateForYear', () => {
  const points = [
    [2020, 90],
    [2022, 100],
    [2026, 120],
  ] as const;

  it('has no rate without any point', () => {
    expect(rateForYear([], 2023)).toBeUndefined();
  });

  it('uses a stored year as it is', () => {
    expect(rateForYear(points, 2022)).toBe(100);
  });

  it('interpolates a gap linearly', () => {
    expect(rateForYear(points, 2021)).toBe(95);
    expect(rateForYear(points, 2025)).toBe(115);
  });

  it('stays flat before the first point and after the last', () => {
    expect(rateForYear(points, 2015)).toBe(90);
    expect(rateForYear(points, 2040)).toBe(120);
  });

  it('uses a single point for every year', () => {
    expect(rateForYear([[2026, 112]], 2001)).toBe(112);
  });
});

describe('missingYears', () => {
  it('lists the last ten closed years without a rate', () => {
    expect(missingYears({ '2017': 1, '2020': 1 }, undefined, 2026)).toEqual([
      2016, 2018, 2019, 2021, 2022, 2023, 2024, 2025,
    ]);
  });

  it('reaches back to the first record in the currency', () => {
    expect(missingYears(undefined, 2013, 2020).slice(0, 3)).toEqual([2010, 2011, 2012]);
    expect(missingYears(undefined, 2003, 2020)[0]).toBe(2003);
  });

  it('never lists the current year, which uses the live rate', () => {
    expect(missingYears(undefined, 2026, 2026)).not.toContain(2026);
  });
});
