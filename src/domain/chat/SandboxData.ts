import { computeExpenseBreakdown } from '../services/ExpenseService';
import { addUtcYears, isoDate, monthKey } from '../utils/DateUtils';
import { ChatToolContext } from './ChatToolContext';
import { round } from '../utils/Coercion';
import { assetRow, goalRow, loanRow } from './ChatRows';

/**
 * The dataset handed to a sandboxed snippet as `data`.
 *
 * The snippet cannot reach the database — that is the point of the sandbox — so
 * everything it may compute over has to be passed in. Shapes and key names
 * match what `listAssets`, `getLoanSummary` and `getGoalProgress` already
 * return, so a model that has read a tool result can write a snippet against
 * the same fields without being taught a second vocabulary.
 *
 * Asset, loan and goal amounts are already converted to the base currency by the
 * same `CurrencyConverter` the pages use, so a snippet never has to know a rate.
 * The per-asset native figures come along too, for a question asked in the
 * asset's own currency.
 *
 * Expenses are the exception and arrive unconverted, split by the currency they
 * were paid in — the same shape the expense pages show. A snippet that wants one
 * spending figure has to pick a currency; there is no rate here to blend them
 * with, deliberately.
 *
 * `loans[].futureEmis` and `assets[].futureContributions` are the one place a
 * *dated* cashflow leaves this file — every other field is a snapshot total.
 * They exist so a snippet can answer a question like "this loan's effective
 * rate against that SIP's contributions", which needs the schedule, not just
 * the aggregate `irrPercentage`. Both carry only occurrences strictly after
 * `today`; anything already paid or invested is in the aggregate fields
 * already. Each entry has the native amount alongside `amountInBase`, the same
 * convention as `outstandingInBase`/`investedInBase` below.
 */

/** Enough for arithmetic over a real portfolio; bounded so one call cannot blow the frame. */
const ROW_LIMIT = 500;

/**
 * How far ahead an open-ended (no `endDate`) EMI or SIP schedule is projected.
 * A generous ceiling on realistic loan/SIP tenures, not a business rule — both
 * `EMI.getPendingOccurrences` and `Asset.getInvestments` fall back to "today"
 * when handed no explicit bound, which would silently drop every future
 * cashflow for a schedule with no end date.
 */
const FUTURE_HORIZON_YEARS = 30;

export interface SandboxDataset {
  today: string;
  baseCurrency: string;
  /** Holdings in these currencies counted as 0, exactly as elsewhere. Expenses are unaffected — they are never converted. */
  unratedCurrencies: string[];
  assets: unknown[];
  loans: unknown[];
  goals: unknown[];
  monthlyExpenses: unknown[];
  /** Set when a list was cut, so the model does not read a partial total as complete. */
  truncated: string[];
}

export async function buildSandboxData(ctx: ChatToolContext): Promise<SandboxDataset> {
  const [assets, loans, goals, monthlyExpenses] = await Promise.all([
    ctx.assets(),
    ctx.loans(),
    ctx.goals(),
    ctx.monthlyExpenses(),
  ]);

  const truncated: string[] = [];
  const cap = <T>(items: T[], name: string): T[] => {
    if (items.length > ROW_LIMIT) truncated.push(name);
    return items.slice(0, ROW_LIMIT);
  };

  const horizon = addUtcYears(ctx.today, FUTURE_HORIZON_YEARS);

  return {
    today: isoDate(ctx.today),
    baseCurrency: ctx.converter.getBaseCurrency(),
    unratedCurrencies: ctx.converter.getUnratedCurrencies([
      ...assets.map(asset => asset.currency),
      ...loans.map(loan => loan.currency),
    ]),

    assets: cap(assets, 'assets').map(asset => ({
      ...assetRow(asset, ctx.converter),
      futureContributions: asset
        .getInvestments(horizon, true)
        .filter(tx => tx.date > ctx.today)
        .map(tx => ({
          date: isoDate(tx.date),
          amount: round(tx.getSignedAmount()),
          amountInBase: round(ctx.converter.toBase(tx.getSignedAmount(), asset.currency)),
        })),
    })),

    loans: cap(loans, 'loans').map(loan => ({
      ...loanRow(loan, ctx.converter),
      futureEmis: loan.emis
        .flatMap(emi => emi.getPendingOccurrences(horizon))
        .sort((a, b) => a.date.getTime() - b.date.getTime())
        .map(payment => ({
          date: isoDate(payment.date),
          amount: round(payment.amount),
          amountInBase: round(ctx.converter.toBase(payment.amount, loan.currency)),
        })),
    })),

    goals: cap(goals, 'goals').map(goal => goalRow(goal, ctx.converter)),

    // Per month rather than per row: a snippet asked about spending trends wants
    // the series, and the individual rows are what `listExpenses` is for. Split
    // by currency because nothing converts an expense, so a month spent in two
    // currencies has two totals and adding them would be meaningless.
    monthlyExpenses: cap(monthlyExpenses, 'monthlyExpenses').map(month => ({
      month: monthKey(month.month),
      byCurrency: computeExpenseBreakdown([month]).map(breakdown => ({
        currency: breakdown.currency,
        total: round(breakdown.total),
        essential: round(breakdown.essentialTotal),
        nonEssential: round(breakdown.nonEssentialTotal),
        byCategory: breakdown.categories.map(category => ({
          category: category.category,
          amount: round(category.amount),
        })),
      })),
    })),

    truncated,
  };
}
