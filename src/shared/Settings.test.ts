import { describe, expect, it } from 'vitest';
import { normaliseTargetAllocation } from './Settings';

describe('normaliseTargetAllocation', () => {
  it('reads a target saved against an old category as its asset class, summed per class', () => {
    expect(
      normaliseTargetAllocation([
        { category: 'Index Fund', targetPercent: 40, bandPercent: 5 },
        { category: 'Stock', targetPercent: 20, bandPercent: 3 },
        { category: 'Fixed Deposit', targetPercent: 30 },
        { category: 'Gold', targetPercent: 10 },
      ])
    ).toEqual([
      { category: 'Equity', targetPercent: 60, bandPercent: 3 },
      { category: 'Debt', targetPercent: 30 },
      { category: 'Gold', targetPercent: 10 },
    ]);
  });

  it('leaves an unknown label for the validator to reject out loud', () => {
    expect(normaliseTargetAllocation([{ category: 'Beanie Babies', targetPercent: 10 }])).toEqual([
      { category: 'Beanie Babies', targetPercent: 10 },
    ]);
  });
});
