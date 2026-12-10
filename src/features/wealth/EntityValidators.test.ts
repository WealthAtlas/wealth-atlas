import { describe, expect, it } from 'vitest';
import { IAsset } from './Asset';
import { AssetClass } from '@/shared/AssetClass';
import { IInvestment, InvestmentType } from './Investment';
import { ValueModel } from './ValueModel';
import { Currency } from '@/shared/Currency';
import {
  validateGoalAllocations,
  validateAsset,
  validateInvestment,
  validateTargetAllocation,
  validateScript,
  isIsin,
} from './EntityValidators';
import { issueFor, isValid } from '@/shared/ValidationIssue';

const MARKET_ASSET: IAsset = {
  id: 1,
  name: 'Nifty 50 Index',
  description: '',
  category: 'Index Fund',
  currency: Currency.INR,
  valueModel: ValueModel.MARKET_BASED,
  interestRate: undefined,
  maturityDate: undefined,
  maturityAmount: undefined,
  manualValue: undefined,
  manualValueUpdatedAt: undefined,
  script: undefined,
  scriptValue: undefined,
  scriptValueUpdatedAt: undefined,
};

describe('validateAsset', () => {
  it('accepts a well-formed market-based asset', () => {
    expect(validateAsset(MARKET_ASSET)).toEqual([]);
  });

  it('accepts a missing ISIN and a valid one, and rejects a typo by its check digit', () => {
    expect(validateAsset({ ...MARKET_ASSET, isin: undefined })).toEqual([]);
    for (const isin of ['INF879O01027', 'INE002A01018', 'US0378331005', 'GB0002634946']) {
      expect(isIsin(isin)).toBe(true);
    }
    expect(isIsin('US0378331006')).toBe(false);
    expect(isIsin('inf879o01027')).toBe(false);
    expect(issueFor(validateAsset({ ...MARKET_ASSET, isin: 'INF879O01028' }), 'isin')).toContain(
      'check digit'
    );
  });

  it('accepts a row with no asset class, and rejects one outside the list', () => {
    expect(validateAsset({ ...MARKET_ASSET, assetClass: AssetClass.EQUITY })).toEqual([]);
    expect(
      issueFor(validateAsset({ ...MARKET_ASSET, assetClass: 'Stamps' as AssetClass }), 'assetClass')
    ).toBe('Unknown asset class');
  });

  it('takes year-end values only for closed years, as a number of 0 or more', () => {
    const thisYear = new Date().getUTCFullYear();
    const withYears = (yearEndValues: Record<string, number>) =>
      issueFor(validateAsset({ ...MARKET_ASSET, yearEndValues }), 'yearEndValues');
    expect(withYears({ [thisYear - 1]: 0, [thisYear - 2]: 100 })).toBeUndefined();
    expect(withYears({ [thisYear]: 100 })).toContain('latest value');
    expect(withYears({ [thisYear + 1]: 100 })).toContain('latest value');
    expect(withYears({ '20x3': 100 })).toContain('year');
    for (const bad of [-1, NaN, Infinity]) expect(withYears({ 2020: bad })).toContain('0 or more');
  });

  it('rejects a blank or whitespace-only name', () => {
    const issues = validateAsset({ ...MARKET_ASSET, name: '   ' });
    expect(issueFor(issues, 'name')).toBe('Name is required');
  });

  it('rejects a currency that is not a supported code', () => {
    const issues = validateAsset({ ...MARKET_ASSET, currency: '₹' as Currency });
    expect(issueFor(issues, 'currency')).toContain('Unsupported currency');
  });

  it('requires an interest rate for fixed income assets', () => {
    const issues = validateAsset({ ...MARKET_ASSET, valueModel: ValueModel.FIXED_INCOME });
    expect(issueFor(issues, 'interestRate')).toBeDefined();

    const withRate = validateAsset({
      ...MARKET_ASSET,
      valueModel: ValueModel.FIXED_INCOME,
      interestRate: 7.5,
    });
    expect(isValid(withRate)).toBe(true);
  });

  it('takes an optional maturity date on a fixed income asset, but not an unusable one', () => {
    const fd = { ...MARKET_ASSET, valueModel: ValueModel.FIXED_INCOME, interestRate: 7.5 };
    expect(isValid(validateAsset(fd))).toBe(true);
    expect(isValid(validateAsset({ ...fd, maturityDate: new Date('2030-03-31') }))).toBe(true);
    expect(issueFor(validateAsset({ ...fd, maturityDate: new Date('nope') }), 'maturityDate')).toBe(
      'Maturity date is not a valid date'
    );
  });

  it('requires both maturity date and amount for maturity-based assets', () => {
    const issues = validateAsset({ ...MARKET_ASSET, valueModel: ValueModel.MATURITY_BASED });
    expect(issueFor(issues, 'maturityDate')).toBeDefined();
    expect(issueFor(issues, 'maturityAmount')).toBeDefined();

    const complete = validateAsset({
      ...MARKET_ASSET,
      valueModel: ValueModel.MATURITY_BASED,
      maturityDate: new Date('2030-01-01'),
      maturityAmount: 250_000,
    });
    expect(isValid(complete)).toBe(true);
  });

  it('does not demand an interest rate from a market-based asset', () => {
    expect(issueFor(validateAsset(MARKET_ASSET), 'interestRate')).toBeUndefined();
  });
});

describe('validateInvestment', () => {
  const BUY: IInvestment = {
    id: undefined,
    assetId: 1,
    type: InvestmentType.BUY,
    quantity: 10,
    totalAmount: 1000,
    date: new Date('2024-01-15'),
  };

  it('accepts a well-formed transaction', () => {
    expect(validateInvestment(BUY)).toEqual([]);
  });

  it('rejects a negative amount', () => {
    expect(issueFor(validateInvestment({ ...BUY, totalAmount: -1 }), 'totalAmount')).toBeDefined();
  });

  it('accepts a zero-amount buy that only adds units (a split or bonus)', () => {
    expect(validateInvestment({ ...BUY, totalAmount: 0, quantity: 5 })).toEqual([]);
  });

  it('rejects a zero-amount buy with no units', () => {
    expect(
      issueFor(validateInvestment({ ...BUY, totalAmount: 0, quantity: 0 }), 'totalAmount')
    ).toBeDefined();
    expect(
      issueFor(validateInvestment({ ...BUY, totalAmount: 0, quantity: undefined }), 'totalAmount')
    ).toBeDefined();
  });

  it('rejects a zero amount on a sell or a receipt', () => {
    for (const type of [InvestmentType.SELL, InvestmentType.RECEIVED]) {
      expect(
        issueFor(validateInvestment({ ...BUY, type, totalAmount: 0 }), 'totalAmount')
      ).toBeDefined();
    }
  });

  it('rejects a negative quantity and points at the sell type instead', () => {
    const issues = validateInvestment({ ...BUY, quantity: -10 });
    expect(issueFor(issues, 'quantity')).toContain('sell');
  });

  it('accepts a sell with positive values', () => {
    expect(validateInvestment({ ...BUY, type: InvestmentType.SELL })).toEqual([]);
  });

  it('rejects an invalid date', () => {
    expect(issueFor(validateInvestment({ ...BUY, date: new Date('x') }), 'date')).toBeDefined();
  });

  it('requires an owning asset', () => {
    expect(issueFor(validateInvestment({ ...BUY, assetId: 0 }), 'assetId')).toBeDefined();
  });
});

describe('validateTargetAllocation', () => {
  it('accepts an empty allocation, which is the state of having no policy', () => {
    expect(validateTargetAllocation([])).toEqual([]);
  });

  it('accepts targets that add up to 100', () => {
    const issues = validateTargetAllocation([
      { category: AssetClass.EQUITY, targetPercent: 60, bandPercent: 5 },
      { category: AssetClass.DEBT, targetPercent: 40 },
    ]);

    expect(issues).toEqual([]);
  });

  it('rejects targets adding up to more than 100, which cannot be held', () => {
    const issues = validateTargetAllocation([
      { category: AssetClass.EQUITY, targetPercent: 80 },
      { category: AssetClass.DEBT, targetPercent: 50 },
    ]);

    expect(issues.some(issue => issue.message.includes('more than 100%'))).toBe(true);
  });

  it('allows an allocation that covers less than the whole portfolio', () => {
    // A policy over part of the portfolio is a real choice, not an error: the
    // rest is simply undirected, which `untargeted` reports.
    const issues = validateTargetAllocation([{ category: AssetClass.EQUITY, targetPercent: 50 }]);

    expect(issues).toEqual([]);
  });

  it('rejects a category the app does not know', () => {
    const issues = validateTargetAllocation([{ category: 'Beanie Babies', targetPercent: 10 }]);

    expect(issues).toEqual([
      { field: 'category', message: '"Beanie Babies" is not an asset class' },
    ]);
  });

  it('rejects the same category twice, which would make the drift ambiguous', () => {
    const issues = validateTargetAllocation([
      { category: AssetClass.GOLD, targetPercent: 10 },
      { category: AssetClass.GOLD, targetPercent: 20 },
    ]);

    expect(issues.some(issue => issue.message.includes('more than one target'))).toBe(true);
  });

  it('rejects a percentage outside 0-100', () => {
    expect(
      validateTargetAllocation([{ category: AssetClass.GOLD, targetPercent: -1 }])
    ).toHaveLength(1);
    expect(
      validateTargetAllocation([{ category: AssetClass.GOLD, targetPercent: 101 }])
    ).toHaveLength(2); // out of range, and over the 100% total
  });

  it('accepts a deliberate zero target', () => {
    const issues = validateTargetAllocation([{ category: AssetClass.CRYPTO, targetPercent: 0 }]);

    expect(issues).toEqual([]);
  });

  it('rejects an unusable band', () => {
    const issues = validateTargetAllocation([
      { category: AssetClass.GOLD, targetPercent: 10, bandPercent: 200 },
    ]);

    expect(issues.some(issue => issue.field === 'bandPercent')).toBe(true);
  });
});

describe('validateGoalAllocations', () => {
  const other = (assetId: number, allocationPercentage: number, goalId = 2) => ({
    id: undefined,
    goalId,
    assetId,
    allocationPercentage,
  });

  it('accepts an allocation that fits in what other goals leave free', () => {
    expect(isValid(validateGoalAllocations([{ assetId: 1, percentage: 40 }], [other(1, 60)]))).toBe(
      true
    );
  });

  it('accepts thirds that only miss 100 by float noise', () => {
    const issues = validateGoalAllocations(
      [{ assetId: 1, percentage: 33.34 }],
      [other(1, 33.33), other(1, 33.33, 3)]
    );
    expect(isValid(issues)).toBe(true);
  });

  it('refuses an asset claimed past 100% across goals and says what is left', () => {
    const issues = validateGoalAllocations(
      [{ assetId: 1, percentage: 50 }],
      [other(1, 60)],
      () => 'Index Fund'
    );
    expect(issueFor(issues, 'allocationPercentage')).toBe(
      'Index Fund is already 60% allocated to other goals; at most 40% is left'
    );
  });

  it('refuses a share outside (0, 100]', () => {
    expect(isValid(validateGoalAllocations([{ assetId: 1, percentage: 0 }], []))).toBe(false);
    expect(isValid(validateGoalAllocations([{ assetId: 1, percentage: 101 }], []))).toBe(false);
  });
});

describe('validateScript', () => {
  it('accepts an empty script and one exporting getValue', () => {
    expect(validateScript('')).toBeNull();
    expect(validateScript('exports.getValue = async () => 1;')).toBeNull();
  });

  it('flags a script without getValue', () => {
    expect(validateScript('return 1;')).toBe('Script should export a getValue function');
  });
});
