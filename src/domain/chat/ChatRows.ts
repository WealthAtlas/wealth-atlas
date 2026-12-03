import { Asset } from '../entities/assets/Asset';
import { Goal } from '../entities/goals/Goal';
import { Loan } from '../entities/loans/Loan';
import { CurrencyConverter } from '../entities/shared/CurrencyConverter';
import { computeGoalProgress } from '../services/GoalService';
import { round } from '../utils/Coercion';
import { isoDate } from '../utils/DateUtils';

/**
 * The rows `ChatTools` and the sandbox dataset share, so a snippet and a tool
 * result use one vocabulary. Each caller adds its own extra keys.
 */

/** Native figures with the base-currency equivalent alongside, so neither side does arithmetic. */
export function assetRow(asset: Asset, converter: CurrencyConverter) {
  return {
    id: asset.id,
    name: asset.name,
    category: asset.category,
    currency: asset.currency,
    valueModel: asset.valueModel,
    invested: round(asset.getTotalInvestedAmount()),
    investedInBase: round(converter.toBase(asset.getTotalInvestedAmount(), asset.currency)),
    currentValue: round(asset.getValue()),
    currentValueInBase: round(converter.toBase(asset.getValue() ?? 0, asset.currency)),
    profitLoss: round(asset.getProfitLoss()),
    irrPercentage: round(asset.getIRR()),
    quantityHeld: round(asset.getTotalQty()),
  };
}

export function loanRow(loan: Loan, converter: CurrencyConverter) {
  const nextPaymentDate = loan.getNextPaymentDate();
  return {
    id: loan.id,
    name: loan.name,
    currency: loan.currency,
    principalAmount: loan.principalAmount,
    // Principal still owed: what net worth subtracts. `remainingRepayments`
    // adds the interest the schedule has yet to charge.
    outstanding: round(loan.getOutstandingPrincipal()),
    outstandingInBase: round(converter.toBase(loan.getOutstandingPrincipal(), loan.currency)),
    remainingRepayments: round(loan.getOutstandingAmount()),
    paid: round(loan.getPaidAmount()),
    interest: round(loan.getInterestAmount()),
    irrPercentage: round(loan.getIRR()),
    isFullyPaid: loan.isFullyPaid(),
    nextPaymentDate: nextPaymentDate ? isoDate(nextPaymentDate) : undefined,
    paymentsRemaining: loan.getPendingPaymentsCount(),
  };
}

export function goalRow(goal: Goal, converter: CurrencyConverter) {
  const progress = computeGoalProgress(goal, converter);
  return {
    id: goal.id,
    name: goal.name,
    maturityDate: isoDate(goal.maturityDate),
    inflationRatePercentage: round(goal.inflationRate * 100),
    targetAmount: round(progress.targetAmount),
    inflationAdjustedTarget: round(progress.inflationAdjustedTarget),
    projectedValueAtMaturity: round(progress.projectedValue),
    valueToday: round(progress.currentValue),
    progressPercentage: round(progress.progressPercentage),
    shortfall: round(progress.shortfall),
    yearsToMaturity: round(progress.yearsToMaturity),
  };
}
