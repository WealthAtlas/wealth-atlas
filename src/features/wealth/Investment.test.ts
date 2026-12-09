import { describe, expect, it } from 'vitest';
import { InvestmentType, totalFromUnitPrice } from './Investment';

describe('totalFromUnitPrice', () => {
  it('adds fees to a buy and rounds to the paisa', () => {
    expect(totalFromUnitPrice(InvestmentType.BUY, 0.1, 3, 20)).toBe(20.3);
    expect(totalFromUnitPrice(InvestmentType.BUY, 123.456, 10.5, 0)).toBe(1296.29);
  });

  it('takes fees off the proceeds of a sell', () => {
    expect(totalFromUnitPrice(InvestmentType.SELL, 100, 10, 15)).toBe(985);
  });

  it('is 0 with no units yet, fees or not', () => {
    expect(totalFromUnitPrice(InvestmentType.BUY, 100, undefined, 20)).toBe(0);
    expect(totalFromUnitPrice(InvestmentType.BUY, 100, 0, 20)).toBe(0);
  });
});
