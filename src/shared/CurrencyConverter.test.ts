import { describe, expect, it } from 'vitest';
import { Currency } from './Currency';
import { CurrencyConverter } from './CurrencyConverter';

function converter(
  base: Currency = Currency.INR,
  rates: Partial<Record<Currency, number>> = { [Currency.USD]: 88, [Currency.GBP]: 112 }
): CurrencyConverter {
  return new CurrencyConverter(base, new Map(Object.entries(rates) as [Currency, number][]));
}

describe('CurrencyConverter', () => {
  it('leaves an amount already in the target currency untouched', () => {
    expect(converter().convert(1234.56, Currency.INR, Currency.INR)).toBe(1234.56);
    expect(converter().convert(1234.56, Currency.USD, Currency.USD)).toBe(1234.56);
  });

  it('converts into the base currency at the stored rate', () => {
    expect(converter().toBase(1000, Currency.USD)).toBe(88000);
  });

  it('converts between two non-base currencies through the base', () => {
    // 1000 GBP = 112,000 INR = 1272.73 USD
    expect(converter().convert(1000, Currency.GBP, Currency.USD)).toBe(1272.73);
  });

  it('treats the base currency as rate 1 without needing a stored row', () => {
    expect(converter().hasRate(Currency.INR)).toBe(true);
    expect(converter().convert(500, Currency.INR, Currency.USD)).toBe(5.68);
  });

  it('yields 0 rather than guessing when a rate is missing', () => {
    const noUsdRate = converter(Currency.INR, { [Currency.GBP]: 112 });

    expect(noUsdRate.toBase(1000, Currency.USD)).toBe(0);
    expect(noUsdRate.hasRate(Currency.USD)).toBe(false);
  });

  it('rejects a stored rate that is zero or negative', () => {
    const broken = converter(Currency.INR, { [Currency.USD]: 0, [Currency.GBP]: -5 });

    expect(broken.hasRate(Currency.USD)).toBe(false);
    expect(broken.hasRate(Currency.GBP)).toBe(false);
    expect(broken.toBase(1000, Currency.USD)).toBe(0);
  });

  it('reports which of the given currencies cannot be converted', () => {
    const onlyGbp = converter(Currency.INR, { [Currency.GBP]: 112 });

    expect(onlyGbp.getUnratedCurrencies([Currency.INR, Currency.GBP, Currency.USD])).toEqual([
      Currency.USD,
    ]);
  });

  it('deduplicates repeated unrated currencies', () => {
    const noRates = converter(Currency.INR, {});

    expect(noRates.getUnratedCurrencies([Currency.USD, Currency.USD, Currency.GBP])).toEqual([
      Currency.USD,
      Currency.GBP,
    ]);
  });

  it('preserves ratios, so a converted profit percentage is unchanged', () => {
    const invested = converter().toBase(10000, Currency.USD);
    const value = converter().toBase(12500, Currency.USD);

    expect((value - invested) / invested).toBeCloseTo(0.25, 10);
  });

  it('rounds to 2 decimals so totals read as money', () => {
    expect(converter(Currency.INR, { [Currency.USD]: 88.4237 }).toBase(3, Currency.USD)).toBe(
      265.27
    );
  });

  it('shrugs off a non-finite amount', () => {
    expect(converter().toBase(Number.NaN, Currency.USD)).toBe(0);
    expect(converter().toBase(Number.POSITIVE_INFINITY, Currency.USD)).toBe(0);
  });

  describe('with a primary currency other than the rate currency', () => {
    // Rates stored in INR, figures shown in GBP.
    const inGbp = new CurrencyConverter(
      Currency.INR,
      new Map([
        [Currency.USD, 88],
        [Currency.GBP, 112],
      ]),
      Currency.GBP
    );

    it('reports totals in the primary currency', () => {
      expect(inGbp.getBaseCurrency()).toBe(Currency.GBP);
      expect(inGbp.toBase(112000, Currency.INR)).toBe(1000);
      expect(inGbp.toBase(1000, Currency.USD)).toBe(785.71);
      expect(inGbp.toBase(50, Currency.GBP)).toBe(50);
    });

    it('names the primary currency, not the amount, when the primary has no rate', () => {
      const noEurRate = new CurrencyConverter(Currency.INR, new Map([[Currency.USD, 88]]), 'EUR');

      expect(noEurRate.hasRate(Currency.INR)).toBe(false);
      expect(noEurRate.hasRate('EUR')).toBe(true);
      expect(noEurRate.toBase(1000, Currency.USD)).toBe(0);
      expect(noEurRate.getUnratedCurrencies([Currency.INR, Currency.USD, 'EUR'])).toEqual(['EUR']);
    });
  });

  describe('with yearly rates', () => {
    const day = (year: number, month: number, date: number) =>
      new Date(Date.UTC(year, month - 1, date));
    // Rates stored in INR; today is 2026, where GBP's live rate is 120.
    const yearly = (primary: Currency = Currency.INR, live: number | undefined = 120) =>
      new CurrencyConverter(
        Currency.INR,
        new Map(live === undefined ? [] : [[Currency.GBP, live]]),
        primary,
        new Map([
          [Currency.GBP, { '2020': 90, '2022': 100 }],
          [Currency.USD, { '2020': 75, '2022': 80 }],
        ]),
        2026
      );

    it("converts a dated amount at its year's rate and an undated one at today's", () => {
      expect(yearly().toBase(10, Currency.GBP, day(2022, 6, 1))).toBe(1000);
      expect(yearly().toBase(10, Currency.GBP)).toBe(1200);
      expect(yearly().toBase(10, Currency.GBP, day(2026, 3, 1))).toBe(1200);
    });

    it('estimates a missing year between stored years and today', () => {
      expect(yearly().toBase(10, Currency.GBP, day(2021, 1, 1))).toBe(950);
      expect(yearly().toBase(10, Currency.GBP, day(2024, 1, 1))).toBe(1100);
      expect(yearly().toBase(10, Currency.GBP, day(2012, 1, 1))).toBe(900);
    });

    it('takes the year of the UTC calendar day, at either edge of a year', () => {
      expect(yearly().toBase(10, Currency.GBP, day(2020, 12, 31))).toBe(900);
      expect(yearly().toBase(10, Currency.GBP, day(2021, 1, 1))).toBe(950);
    });

    it("lets today's live rate win over a stored current or future year", () => {
      const stored = new CurrencyConverter(
        Currency.INR,
        new Map([[Currency.GBP, 120]]),
        Currency.INR,
        new Map([[Currency.GBP, { '2026': 1, '2027': 1 }]]),
        2026
      );

      expect(stored.toBase(10, Currency.GBP, day(2026, 6, 1))).toBe(1200);
      expect(stored.toBase(10, Currency.GBP, day(2027, 6, 1))).toBe(1200);
    });

    it('uses the latest stored year for today when there is no live rate', () => {
      expect(yearly().toBase(10, Currency.USD)).toBe(800);
      expect(yearly().hasRate(Currency.USD)).toBe(true);
    });

    it('crosses through the rate currency at the same year for both sides', () => {
      // 2020: 1 GBP = 90 INR = 1.2 USD.
      expect(yearly(Currency.USD).toBase(10, Currency.GBP, day(2020, 5, 1))).toBe(12);
    });
  });
});

describe('currency drift', () => {
  // INR per unit; current year 2026, window 2016–2025.
  const converter = new CurrencyConverter(
    Currency.INR,
    new Map([
      [Currency.GBP, 112],
      [Currency.USD, 88],
    ]),
    Currency.INR,
    new Map<Currency, Record<string, number>>([
      [Currency.GBP, { '2010': 50, '2016': 100, '2021': 105, '2025': 121 }],
      [Currency.USD, { '2016': 50, '2025': 60.5 }],
    ]),
    2026
  );

  it('annualises the oldest to newest stored year in the window', () => {
    // 100 → 121 over 9 years; 2010 is outside the window.
    const drift = converter.drift(Currency.GBP, Currency.INR)!;
    expect(drift.percent).toBeCloseTo((Math.pow(1.21, 1 / 9) - 1) * 100);
    expect([drift.firstYear, drift.lastYear]).toEqual([2016, 2025]);
  });

  it('runs the other way as the inverse', () => {
    expect(converter.drift(Currency.INR, Currency.GBP)!.percent).toBeCloseTo(
      (Math.pow(1 / 1.21, 1 / 9) - 1) * 100
    );
  });

  it('crosses two foreign currencies through the rate currency', () => {
    // GBP in USD: 2 in 2016, 2 in 2025.
    expect(converter.drift(Currency.GBP, Currency.USD)!.percent).toBeCloseTo(0);
  });

  it('is undefined for one currency or fewer than two stored years', () => {
    expect(converter.drift(Currency.GBP, Currency.GBP)).toBeUndefined();
    expect(converter.drift('EUR', Currency.INR)).toBeUndefined();
  });

  it('checks a rate towards any currency', () => {
    expect(converter.hasRate(Currency.GBP, Currency.USD)).toBe(true);
    expect(converter.getUnratedCurrencies([Currency.GBP, 'EUR'], Currency.USD)).toEqual(['EUR']);
  });
});
