import { describe, expect, it } from 'vitest';
import { Asset, IAsset } from './Asset';
import { Investment, InvestmentType } from './Investment';
import { ValueModel } from './ValueModel';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { computeAllocationDrift } from './AllocationDrift';

const USD_RATE = 88;

function converter(rates: Partial<Record<Currency, number>> = {}): CurrencyConverter {
  return new CurrencyConverter(
    Currency.INR,
    new Map(Object.entries(rates) as [Currency, number][])
  );
}

function asset(overrides: Partial<IAsset> & { invested: number }): Asset {
  const { invested, ...fields } = overrides;
  return new Asset({
    id: 1,
    name: 'Holding',
    description: '',
    category: 'Index Fund',
    currency: Currency.INR,
    valueModel: ValueModel.FIXED_INCOME,
    interestRate: 0,
    maturityDate: undefined,
    maturityAmount: undefined,
    manualValue: undefined,
    manualValueUpdatedAt: undefined,
    script: undefined,
    scriptValue: undefined,
    scriptValueUpdatedAt: undefined,
    ...fields,
    investments: [
      new Investment({
        id: undefined,
        assetId: fields.id ?? 1,
        type: InvestmentType.BUY,
        quantity: 100,
        totalAmount: invested,
        date: new Date('2025-08-20'),
      }),
    ],
    sips: [],
  });
}

/**
 * A holding worth exactly `value`, whatever day the suite runs on.
 *
 * A MARKET_BASED model solves an IRR and projects it to `new Date()`, so its
 * value drifts with the clock. FIXED_INCOME at 0% just
 * carries the invested amount forward unchanged, which is what a drift test
 * needs: the arithmetic under test is the share of the total, not the
 * valuation.
 */
let nextId = 1;
function holding(
  assetClass: string,
  value: number,
  currency: Currency = Currency.INR,
  excludeFromAllocation = false
) {
  return asset({
    id: nextId++,
    assetClass,
    excludeFromAllocation,
    currency,
    valueModel: ValueModel.FIXED_INCOME,
    interestRate: 0,
    invested: value,
  });
}

describe('computeAllocationDrift', () => {
  it('calls an underweight category a buy and an overweight one a sell', () => {
    const drift = computeAllocationDrift(
      [holding('Equity', 700000), holding('Debt', 300000)],
      [
        { category: 'Equity', targetPercent: 60 },
        { category: 'Debt', targetPercent: 40 },
      ],
      converter()
    );

    const stock = drift.rows.find(row => row.category === 'Equity');
    const debt = drift.rows.find(row => row.category === 'Debt');

    expect(stock?.actualPercent).toBe(70);
    expect(stock?.driftPercent).toBe(10);
    expect(stock?.action).toBe('sell');
    expect(stock?.adjustmentAmount).toBe(-100000);

    expect(debt?.driftPercent).toBe(-10);
    expect(debt?.action).toBe('buy');
    expect(debt?.adjustmentAmount).toBe(100000);
  });

  it('holds while the drift is inside the band', () => {
    const drift = computeAllocationDrift(
      [holding('Equity', 630000), holding('Debt', 370000)],
      [
        { category: 'Equity', targetPercent: 60, bandPercent: 5 },
        { category: 'Debt', targetPercent: 40, bandPercent: 5 },
      ],
      converter()
    );

    expect(drift.rows.every(row => row.action === 'hold')).toBe(true);
    // Still reported, so the user sees a small drift rather than nothing.
    expect(drift.rows.find(row => row.category === 'Equity')?.driftPercent).toBe(3);
  });

  it('reports a targeted category that is held not at all', () => {
    const drift = computeAllocationDrift(
      [holding('Equity', 1000000)],
      [
        { category: 'Equity', targetPercent: 80 },
        { category: 'Gold', targetPercent: 20 },
      ],
      converter()
    );

    const gold = drift.rows.find(row => row.category === 'Gold');

    expect(gold).toBeDefined();
    expect(gold?.currentValue).toBe(0);
    expect(gold?.action).toBe('buy');
    expect(gold?.adjustmentAmount).toBe(200000);
  });

  it('lists held categories the policy never mentions instead of ignoring them', () => {
    const drift = computeAllocationDrift(
      [holding('Equity', 800000), holding('Crypto', 200000)],
      [{ category: 'Equity', targetPercent: 100 }],
      converter()
    );

    expect(drift.untargeted).toEqual([
      { category: 'Crypto', actualPercent: 20, currentValue: 200000 },
    ]);
  });

  it('orders the largest absolute drift first', () => {
    const drift = computeAllocationDrift(
      [holding('Equity', 900000), holding('Debt', 100000)],
      [
        { category: 'Debt', targetPercent: 20 },
        { category: 'Equity', targetPercent: 50 },
      ],
      converter()
    );

    expect(drift.rows[0].category).toBe('Equity');
  });

  it('converts foreign holdings and passes on the currencies it could not rate', () => {
    const drift = computeAllocationDrift(
      [holding('Equity', 1000, Currency.USD), holding('Gold', 88000)],
      [
        { category: 'Equity', targetPercent: 50 },
        { category: 'Gold', targetPercent: 50 },
      ],
      converter({ USD: USD_RATE })
    );

    expect(drift.totalValue).toBe(176000);
    expect(drift.rows.every(row => row.action === 'hold')).toBe(true);
    expect(drift.unratedCurrencies).toEqual([]);
  });

  it('reports an unrated currency, whose holdings counted as zero', () => {
    const drift = computeAllocationDrift(
      [holding('Equity', 1000, Currency.GBP), holding('Gold', 50000)],
      [
        { category: 'Equity', targetPercent: 50 },
        { category: 'Gold', targetPercent: 50 },
      ],
      converter()
    );

    expect(drift.unratedCurrencies).toContain(Currency.GBP);
    // The GBP holding vanished from the total, so equity looks absent.
    expect(drift.rows.find(row => row.category === 'Equity')?.currentValue).toBe(0);
  });

  it('reports zero shares rather than dividing by an empty portfolio', () => {
    const drift = computeAllocationDrift(
      [],
      [{ category: 'Equity', targetPercent: 60 }],
      converter()
    );

    expect(drift.totalValue).toBe(0);
    expect(drift.rows[0].actualPercent).toBe(0);
    expect(drift.rows[0].adjustmentAmount).toBe(0);
  });

  it('leaves out holdings excluded from allocation, and reports what they were worth', () => {
    const drift = computeAllocationDrift(
      [
        holding('Equity', 600000),
        holding('Debt', 400000),
        holding('Real Estate', 5000000, Currency.INR, true),
      ],
      [
        { category: 'Equity', targetPercent: 60 },
        { category: 'Debt', targetPercent: 40 },
      ],
      converter()
    );

    expect(drift.totalValue).toBe(1000000);
    expect(drift.excludedValue).toBe(5000000);
    expect(drift.untargeted).toEqual([]);
    expect(drift.rows.every(row => row.action === 'hold')).toBe(true);
  });
});
