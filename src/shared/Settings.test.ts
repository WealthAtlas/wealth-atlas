import { describe, expect, it } from 'vitest';
import { assetClassesOf } from './Settings';

describe('assetClassesOf', () => {
  it('offers the built-in classes, with no targets, until the list is edited', () => {
    const classes = assetClassesOf({ targetAllocation: [] });

    expect(classes).toContainEqual({ category: 'Equity' });
    expect(classes.every(entry => entry.targetPercent === undefined)).toBe(true);
  });

  it('is exactly the saved list once there is one', () => {
    const saved = [{ category: 'Pension', targetPercent: 15 }, { category: 'Art' }];

    expect(assetClassesOf({ targetAllocation: saved })).toEqual(saved);
  });
});
