import { describe, expect, it } from 'vitest';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { addUtcMonths, utcToday } from '@/shared/DateUtils';
import { Frequency } from '@/shared/Frequency';
import { validateInsight } from '@/shared/Insight';
import { Allocation } from './Allocation';
import { Asset, IAsset } from './Asset';
import { Goal } from './Goal';
import { draftReview, missingForReview, readSorting, sortQuestion } from './ReviewDraft';
import { SIP } from './SIP';
import { ValueModel } from './ValueModel';

const now = new Date();
const converter = new CurrencyConverter(Currency.INR, new Map([[Currency.USD, 100]]));

function asset(id: number, name: string, value?: number, more: Partial<IAsset> = {}, sip = false) {
  return new Asset({
    id,
    name,
    description: '',
    assetClass: 'Equity',
    currency: Currency.INR,
    valueModel: ValueModel.MARKET_BASED,
    manualValue: value,
    manualValueUpdatedAt: now,
    investments: [],
    sips: sip
      ? [
          new SIP({
            id,
            assetId: id,
            price: 1000,
            startDate: utcToday(),
            frequency: Frequency.MONTHLY,
          }),
        ]
      : [],
    ...more,
  } as never);
}

function goal(months: number, targetAmount: number, shares: [Asset, number][]) {
  return new Goal({
    id: 1,
    name: 'House',
    targetAmount,
    maturityDate: addUtcMonths(utcToday(), months),
    inflationRate: 0,
    currency: Currency.INR,
    createdAt: now,
    assetAllocations: shares.map(
      ([asset, allocationPercentage]) =>
        new Allocation({ id: 1, goalId: 1, assetId: asset.id!, allocationPercentage, asset })
    ),
  });
}

const row = (number: number, group: string, same_as: number | null = null) => ({
  number,
  group,
  same_as,
});
const answer = (holdings: object[], adds: (number | null)[] = [null, null], safe = null) => ({
  groups: [
    { name: 'Indian shares', add_to: adds[0] },
    { name: 'Gold', add_to: adds[1] },
  ],
  safe_add_to: safe as number | null,
  soon_years: null,
  holdings,
});

function review(assets: Asset[], goals: Goal[], said: object, amount: number) {
  const sorting = readSorting(said as Record<string, unknown>, assets);
  const { assets: drafts, portfolio } = draftReview({
    assets,
    goals,
    sorting,
    amount,
    converter,
    now,
  });
  for (const insight of [...drafts.values(), portfolio])
    expect(validateInsight(insight)).toEqual([]);
  return { labels: assets.map(({ id }) => drafts.get(id!)!.label), drafts, portfolio };
}

describe('readSorting', () => {
  const assets = [asset(11, 'A', 1), asset(12, 'B', 1), asset(13, 'C', 1)];

  it('gives an unknown or missing group none, and new money only to a holding of the group', () => {
    const said = answer([row(1, 'indian SHARES'), row(2, 'Bonds')], [2, 9]);
    const sorting = readSorting(said, assets);
    expect([...sorting.groupOf.values()]).toEqual(['Indian shares', 'none', 'none']);
    expect(sorting.groups.map(({ addTo }) => addTo)).toEqual([undefined, undefined]);
  });

  it('never gives up both of two that are the same', () => {
    const all = 'Indian shares';
    const both = readSorting(answer([row(1, all, 2), row(2, all, 1), row(3, all)]), assets);
    expect(both.sameAs.size).toBe(0);
    const one = readSorting(answer([row(1, all, 3), row(2, all), row(3, all)], [1, null]), assets);
    expect([...one.sameAs]).toEqual([[11, 13]]);
    expect(one.groups[0].addTo).toBeUndefined();
  });

  it('sends no amount, account or goal', () => {
    const own = asset(1, 'Fund', 987654, { account: 'My bank', isin: 'INF1' });
    const { prompt, search } = sortQuestion([own], 'Soon is 2 years');
    expect(prompt).toContain('1. Fund, ISIN INF1, held as Equity');
    expect(prompt).not.toMatch(/987|bank/);
    expect(search).toBe(false);
  });
});

describe('draftReview', () => {
  it('adds to the smallest group, pauses the SIP of one that gets nothing', () => {
    const assets = [
      asset(1, 'Nifty', 500, {}, true),
      asset(2, 'Gold ETF', 1, { currency: Currency.USD }),
      asset(3, 'Flat', 9000),
    ];
    const said = answer([row(1, 'Indian shares'), row(2, 'Gold'), row(3, 'none')], [1, 2]);
    const { labels, drafts, portfolio } = review(assets, [], said, 50);
    expect(labels).toEqual(['Pause', 'Add', 'Keep']);
    expect(drafts.get(2)!.summary).toContain('₹50');
    expect(portfolio.summary).toBe('₹50: ₹50 to Gold.');
  });

  it('fills a goal due soon first, and counts what it uses in no group', () => {
    const deposit = asset(1, 'FD', 300);
    const fund = asset(2, 'Nifty', 1000);
    const gold = asset(3, 'Gold ETF', 400);
    const said = answer(
      [row(1, 'safe'), row(2, 'Indian shares'), row(3, 'Gold')],
      [2, 3],
      1 as never
    );
    // 900 wanted, 300 of it safe: 600 is missing. Half of the fund is spoken for.
    const goals = [
      goal(12, 900, [
        [deposit, 100],
        [fund, 50],
      ]),
    ];
    const enough = review([deposit, fund, gold], goals, said, 700);
    expect(enough.labels).toEqual(['Add', 'Keep', 'Add']);
    expect(enough.drafts.get(1)!.summary).toContain('₹600');
    expect(enough.portfolio.summary).toBe('₹700: ₹600 to House, ₹100 to Gold.');

    const tooLittle = review([deposit, fund, gold], goals, said, 200);
    expect(tooLittle.labels).toEqual(['Add', 'Move', 'Keep']);
    expect(tooLittle.drafts.get(2)!.summary).toContain('₹400');
    expect(tooLittle.portfolio.label).toBe('Goal short');
  });

  it('takes no notice of a sold asset that a goal still names', () => {
    const deposit = asset(1, 'FD', 300);
    const gold = asset(2, 'Gold ETF', 400);
    const sold = asset(9, 'Sold fund', 0);
    const said = answer([row(1, 'safe'), row(2, 'Gold')], [null, 2]);
    const summary = (shares: [Asset, number][]) =>
      review([deposit, gold], [goal(12, 900, shares)], said, 700).portfolio.summary;
    expect(
      summary([
        [deposit, 100],
        [sold, 50],
      ])
    ).toBe(summary([[deposit, 100]]));
  });

  it('does not name a duplicate when the one to keep has to go', () => {
    const direct = asset(1, 'Direct', 1000);
    const regular = asset(2, 'Regular', 500);
    const said = answer([row(1, 'Indian shares'), row(2, 'Indian shares', 1)]);
    const facts = (goals: Goal[]) =>
      JSON.stringify(review([direct, regular], goals, said, 100).drafts.get(2)!.blocks);
    expect(facts([])).toContain('"Direct"');
    expect(facts([goal(12, 900, [[direct, 100]])])).not.toContain('"Direct"');
  });

  it('leaves a goal that is far away, and what is kept out of the allocation, alone', () => {
    const fund = asset(1, 'Nifty', 1000);
    const jewels = asset(2, 'Jewellery', 5, { excludeFromAllocation: true });
    const said = answer([row(1, 'Indian shares'), row(2, 'Gold')], [1, 2]);
    const { labels, portfolio } = review([fund, jewels], [goal(60, 9e6, [[fund, 100]])], said, 100);
    expect(labels).toEqual(['Keep', 'Keep']);
    expect(portfolio.summary).toBe('₹100: ₹100 to Gold.');
  });

  it('refuses to count an unknown value or rate as 0', () => {
    expect(missingForReview([asset(1, 'Fund')], [], converter)).toContain('Fund');
    const euro = asset(1, 'Fund', 5, { currency: 'EUR' as Currency });
    expect(missingForReview([euro], [], converter)).toContain('EUR');
    expect(missingForReview([asset(1, 'Fund', 5)], [], converter)).toBeUndefined();
    const bond = asset(2, 'Bond', undefined, { excludeFromAllocation: true });
    expect(missingForReview([bond], [], converter)).toBeUndefined();
    expect(missingForReview([bond], [goal(12, 900, [[bond, 100]])], converter)).toContain('Bond');
  });
});
