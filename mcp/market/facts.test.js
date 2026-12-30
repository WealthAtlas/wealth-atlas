import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMarketFacts, readFacts } from './facts.js';

// Shapes and figures as Yahoo sent them on 2026-12-30.
const fund = {
  price: { quoteType: 'MUTUALFUND', currency: 'INR', longName: 'UTI Nifty 50 Index Fund Dir Gr' },
  fundProfile: { feesExpensesInvestment: { annualReportExpenseRatio: 0.0019 } },
  topHoldings: {
    stockPosition: 0.9996,
    bondPosition: 0,
    cashPosition: 0.0004,
    holdings: [{ holdingName: 'HDFC Bank Ltd', holdingPercent: 0.1109394 }],
    equityHoldings: { priceToEarnings: 0.04509, priceToBook: 0.33727 },
    sectorWeightings: [{ realestate: 0 }, { energy: 0.0989 }, { financial_services: 0.3918 }],
  },
};
const stock = (currency, financialCurrency, priceToBook) => ({
  price: { quoteType: 'EQUITY', currency, longName: 'A Company' },
  summaryDetail: { trailingPE: 17.669992, dividendYield: 0.0279 },
  defaultKeyStatistics: { priceToBook },
  financialData: { financialCurrency, returnOnEquity: 0.16956, debtToEquity: 127.393 },
  assetProfile: { sector: 'Energy' },
});

test('a fund: percentages in percent, P/E and P/B turned the right way up', () => {
  const facts = readFacts('INF789F01XA0', fund);
  assert.equal(facts.type, 'fund');
  assert.equal(facts.expenseRatioPercent, 0.19);
  assert.equal(facts.pe, 22.18);
  assert.equal(facts.pb, 2.96);
  assert.deepEqual(facts.topHoldings, [{ name: 'HDFC Bank Ltd', percent: 11.09 }]);
  assert.deepEqual(facts.sectorsPercent, { financial_services: 39.18, energy: 9.89 });
});

test('a fund P/E that Yahoo sends the right way up stays as it is', () => {
  const equityHoldings = { priceToEarnings: 22.18, priceToBook: 0.9 };
  const facts = readFacts('VOO', { ...fund, topHoldings: { equityHoldings } });
  assert.equal(facts.pe, 22.18);
  assert.equal(facts.pb, 0.9);
});

test("a debt fund's zeros are unknown, not a P/E or a fee of 0", () => {
  const facts = readFacts('INF179KB1HP9', {
    price: fund.price,
    fundProfile: { feesExpensesInvestment: { annualReportExpenseRatio: 0 } },
    topHoldings: { equityHoldings: { priceToEarnings: 0, priceToBook: 0 }, holdings: [] },
  });
  assert.equal(facts.pe, null);
  assert.equal(facts.pb, null);
  assert.equal(facts.expenseRatioPercent, null);
  assert.equal(facts.topHoldings, null);
});

test('an Indian ETF that Yahoo calls a stock is an ETF, by ISIN or by name', () => {
  const answer = {
    price: { quoteType: 'EQUITY', currency: 'INR', longName: 'Nippon India ETF Nifty 50 BeES' },
    summaryDetail: { trailingPE: 21.250921 },
  };
  for (const code of ['INF204KB14I2', 'NIFTYBEES.NS']) {
    const facts = readFacts(code, answer);
    assert.equal(facts.type, 'etf');
    assert.equal(facts.pe, 21.25);
    assert.equal(facts.expenseRatioPercent, null);
  }
});

test('a stock: percentages in percent, unknown is null', () => {
  const facts = readFacts('RELIANCE.NS', stock('INR', 'INR', 1.7490642));
  assert.equal(facts.type, 'stock');
  assert.equal(facts.pb, 1.75);
  assert.equal(facts.returnOnEquityPercent, 16.96);
  assert.equal(facts.debtToEquityPercent, 127.39);
  assert.equal(facts.dividendYieldPercent, 2.79);
  assert.equal(facts.forwardPe, null);
});

test('price to book: London in pence, and none when the accounts are in another currency', () => {
  assert.equal(readFacts('TSCO.L', stock('GBp', 'GBP', 284.99988)).pb, 2.85);
  assert.equal(readFacts('SHEL.L', stock('GBp', 'USD', 150.40921)).pb, null);
  const infosys = readFacts('INFY.NS', stock('INR', 'USD', 4.5221734));
  assert.equal(infosys.type, 'stock'); // not an ETF, though it starts like an Indian fund's ISIN
  assert.equal(infosys.pb, null);
});

test('an ISIN is looked up, a symbol is not, and one failure keeps the others', async () => {
  const client = {
    search: async isin => ({ quotes: isin === 'INF789F01XA0' ? [{ symbol: 'UTI.BO' }] : [] }),
    quoteSummary: async symbol => {
      if (symbol === 'NOPE') throw new Error('Quote not found');
      return fund;
    },
  };
  const found = await getMarketFacts(['inf789f01xa0', 'INF999Z01ZZ9', 'NOPE', 'UTI.BO'], client);
  assert.deepEqual(
    found.map(({ code, symbol, error }) => [code, symbol, error]),
    [
      ['INF789F01XA0', 'UTI.BO', undefined],
      ['INF999Z01ZZ9', undefined, 'Yahoo does not know this ISIN'],
      ['NOPE', undefined, 'Quote not found'],
      ['UTI.BO', 'UTI.BO', undefined],
    ]
  );
});
