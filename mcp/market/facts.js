// Costs, valuation and holdings from Yahoo Finance, for funds, ETFs and stocks. Not an official API: it can break
// without notice. Calls work from Node only: Yahoo sends no CORS header, so the app itself can't make them.
import YahooFinance from 'yahoo-finance2';

const MODULES = [
  'price',
  'summaryDetail',
  'defaultKeyStatistics',
  'financialData',
  'assetProfile',
  'fundProfile',
  'topHoldings',
];
const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
const toStderr = (...args) => console.error(...args);

// The library's own logger writes to stdout, which carries the MCP protocol.
const yahoo = new YahooFinance({
  suppressNotices: ['yahooSurvey'],
  logger: { info: toStderr, warn: toStderr, error: toStderr, debug: () => {}, dir: toStderr },
});
// Yahoo adds and drops fields all the time; `readFacts` checks the ones it uses.
const unchecked = { validateResult: false };

/** One entry per code, in order. A code that fails says why and doesn't lose the others. */
export function getMarketFacts(codes, client = yahoo) {
  const wanted = [...new Set(codes.map(code => code.trim().toUpperCase()))];
  return Promise.all(
    wanted.map(async code => {
      try {
        const symbol = ISIN.test(code) ? await symbolOf(code, client) : code;
        if (!symbol) return { code, error: 'Yahoo does not know this ISIN' };
        const answer = await client.quoteSummary(symbol, { modules: MODULES }, unchecked);
        return { code, symbol, ...readFacts(code, answer) };
      } catch (error) {
        return { code, error: error.message };
      }
    })
  );
}

async function symbolOf(isin, client) {
  const { quotes } = await client.search(isin, { quotesCount: 1, newsCount: 0 }, unchecked);
  return quotes.find(quote => quote.symbol)?.symbol;
}

const round = value => Math.round(value * 100) / 100;
const number = (value, times = 1) => (Number.isFinite(value) ? round(value * times) : null);
/** For figures where Yahoo's 0 means that it has none. */
const positive = (value, times = 1) => (value > 0 ? number(value, times) : null);

/** Yahoo's answer under our names. null is unknown, never 0. */
export function readFacts(code, answer) {
  const { price = {}, summaryDetail = {}, assetProfile = {} } = answer;
  const name = price.longName ?? price.shortName ?? null;
  const facts = { name, currency: price.currency === 'GBp' ? 'GBP' : (price.currency ?? null) };

  if (price.quoteType === 'MUTUALFUND' || price.quoteType === 'ETF') {
    return { ...facts, type: price.quoteType === 'ETF' ? 'etf' : 'fund', ...fundFacts(answer) };
  }
  if (price.quoteType !== 'EQUITY') {
    return { ...facts, type: price.quoteType?.toLowerCase() ?? null };
  }
  // Yahoo calls Indian ETFs stocks. Their ISIN starts with INF, a company's with INE.
  const indianFund = ISIN.test(code) && code.startsWith('INF'); // INFY.NS is a company
  if (indianFund || (!assetProfile.sector && /\bETF\b|\bBeES\b/i.test(name))) {
    return { ...facts, type: 'etf', ...fundFacts(answer), pe: positive(summaryDetail.trailingPE) };
  }
  return { ...facts, type: 'stock', ...stockFacts(answer) };
}

function fundFacts({ fundProfile, topHoldings = {} }) {
  const { priceToEarnings, priceToBook } = topHoldings.equityHoldings ?? {};
  // Yahoo sends these upside down (0.045 is a P/E of 22). No fund has a P/E under 1, so it tells which way up both are.
  const ratio = value => (priceToEarnings < 1 ? positive(1 / value) : positive(value));
  const known = priceToEarnings > 0;
  const holdings = topHoldings.holdings ?? [];
  const sectors = (topHoldings.sectorWeightings ?? [])
    .flatMap(sector => Object.entries(sector))
    .filter(([, share]) => share > 0)
    .sort(([, a], [, b]) => b - a);
  return {
    expenseRatioPercent: positive(
      fundProfile?.feesExpensesInvestment?.annualReportExpenseRatio,
      100
    ),
    pe: known ? ratio(priceToEarnings) : null,
    pb: known && priceToBook > 0 ? ratio(priceToBook) : null,
    stocksPercent: number(topHoldings.stockPosition, 100),
    bondsPercent: number(topHoldings.bondPosition, 100),
    cashPercent: number(topHoldings.cashPosition, 100),
    topHoldings: holdings.length
      ? holdings.map(held => ({
          name: held.holdingName,
          percent: number(held.holdingPercent, 100),
        }))
      : null,
    sectorsPercent: sectors.length
      ? Object.fromEntries(sectors.map(([sector, share]) => [sector, number(share, 100)]))
      : null,
  };
}

function stockFacts(answer) {
  const { price, summaryDetail = {}, defaultKeyStatistics = {} } = answer;
  const { financialData = {}, assetProfile = {} } = answer;
  const pence = price.currency === 'GBp';
  // Accounts in another currency than the price: Yahoo divides one by the other without converting.
  const accounts = financialData.financialCurrency;
  const sameCurrency = accounts === (pence ? 'GBP' : price.currency);
  return {
    sector: assetProfile.sector ?? null,
    industry: assetProfile.industry ?? null,
    pe: positive(summaryDetail.trailingPE),
    forwardPe: positive(summaryDetail.forwardPE),
    pb: sameCurrency ? positive(defaultKeyStatistics.priceToBook, pence ? 0.01 : 1) : null,
    returnOnEquityPercent: number(financialData.returnOnEquity, 100),
    debtToEquityPercent: number(financialData.debtToEquity), // in percent already
    netMarginPercent: number(financialData.profitMargins, 100),
    dividendYieldPercent: number(summaryDetail.dividendYield, 100),
  };
}
