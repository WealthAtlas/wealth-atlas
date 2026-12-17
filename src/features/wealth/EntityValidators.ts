import { IAsset } from './Asset';
import { IInvestment, InvestmentType } from './Investment';
import { ISIP } from './SIP';
import { ValueModel } from './ValueModel';
import { IGoal } from './Goal';
import { IAssetClass } from '@/shared/Settings';
import { round } from '@/shared/MoneyFormat';
import { validateSchedule } from '@/shared/AbstractSchedule';
import {
  isPositiveNumber,
  isUsableDate,
  validateCurrency,
  ValidationIssue,
} from '@/shared/ValidationIssue';

/**
 * Entity validation lives here rather than in the dialogs so that every write
 * path is held to the same rules.
 *
 * These are pure functions returning issues rather than throwing, so a caller
 * can render them inline or ignore them.
 */

export function validateAsset(asset: IAsset): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!asset.name || asset.name.trim() === '') {
    issues.push({ field: 'name', message: 'Name is required' });
  }
  if (!asset.category) {
    issues.push({ field: 'category', message: 'Category is required' });
  }
  if (!asset.assetClass) {
    issues.push({ field: 'assetClass', message: 'Asset class is required' });
  }
  validateCurrency(asset.currency, issues);
  if (asset.isin !== undefined && !isIsin(asset.isin)) {
    issues.push({
      field: 'isin',
      message: 'ISIN is 12 characters with a valid check digit, e.g. INF879O01027',
    });
  }

  if (!asset.valueModel) {
    issues.push({ field: 'valueModel', message: 'Valuation model is required' });
    return issues;
  }
  if (!Object.values(ValueModel).includes(asset.valueModel)) {
    issues.push({ field: 'valueModel', message: 'Unknown valuation model' });
  }

  if (asset.valueModel === ValueModel.FIXED_INCOME && !isPositiveNumber(asset.interestRate)) {
    issues.push({
      field: 'interestRate',
      message: 'Fixed income assets need an interest rate greater than 0',
    });
  }

  if (
    asset.valueModel === ValueModel.FIXED_INCOME &&
    asset.maturityDate !== undefined &&
    !isUsableDate(asset.maturityDate)
  ) {
    issues.push({ field: 'maturityDate', message: 'Maturity date is not a valid date' });
  }

  if (asset.valueModel === ValueModel.MATURITY_BASED) {
    if (!isUsableDate(asset.maturityDate)) {
      issues.push({ field: 'maturityDate', message: 'Maturity-based assets need a maturity date' });
    }
    if (!isPositiveNumber(asset.maturityAmount)) {
      issues.push({
        field: 'maturityAmount',
        message: 'Maturity-based assets need a maturity amount greater than 0',
      });
    }
  }

  const thisYear = new Date().getUTCFullYear();
  for (const [year, value] of Object.entries(asset.yearEndValues ?? {})) {
    let message: string | undefined;
    if (!/^\d{4}$/.test(year)) message = `"${year}" is not a year`;
    else if (Number(year) >= thisYear)
      message = `${year} is not over yet: the current year uses the latest value`;
    else if (typeof value !== 'number' || !Number.isFinite(value) || value < 0)
      message = `The ${year} year-end value must be 0 or more`;
    if (message) issues.push({ field: 'yearEndValues', message });
  }

  return issues;
}

/** ISO 6166: country, nine-character code, then a Luhn check digit over letters read as 10–35. */
export function isIsin(value: string): boolean {
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(value)) return false;
  const digits = [...value].map(char => parseInt(char, 36)).join('');
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) digit = digit * 2 > 9 ? digit * 2 - 9 : digit * 2;
    sum += digit;
  }
  return sum % 10 === 0;
}

export function validateInvestment(investment: IInvestment): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  // A split or bonus issue is a buy of units for nothing; any other zero is a typo.
  const unitsOnly =
    investment.type === InvestmentType.BUY &&
    investment.totalAmount === 0 &&
    isPositiveNumber(investment.quantity);
  if (!unitsOnly && !isPositiveNumber(investment.totalAmount)) {
    issues.push({
      field: 'totalAmount',
      message:
        investment.type === InvestmentType.BUY
          ? 'Amount must be greater than 0, or 0 with units for a split or bonus'
          : 'Amount must be greater than 0',
    });
  }
  if (!isUsableDate(investment.date)) {
    issues.push({ field: 'date', message: 'A valid date is required' });
  }
  if (!Object.values(InvestmentType).includes(investment.type)) {
    issues.push({
      field: 'type',
      message: 'Transaction type must be buy, sell, received or dividend',
    });
  }
  if (investment.type === InvestmentType.DIVIDEND && isPositiveNumber(investment.quantity)) {
    issues.push({ field: 'quantity', message: 'A dividend records no units' });
  }
  if (investment.quantity !== undefined && investment.quantity < 0) {
    issues.push({
      field: 'quantity',
      message: 'Quantity must be positive — use type "sell" to reduce a holding',
    });
  }
  if (!investment.assetId) {
    issues.push({ field: 'assetId', message: 'Transaction must belong to an asset' });
  }

  return issues;
}

export function validateSIP(sip: ISIP): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!isPositiveNumber(sip.price)) {
    issues.push({ field: 'price', message: 'Amount must be greater than 0' });
  }
  if (!sip.assetId) {
    issues.push({ field: 'assetId', message: 'SIP must belong to an asset' });
  }
  validateSchedule(sip, issues);

  return issues;
}

export function validateGoal(goal: IGoal): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!goal.name || goal.name.trim() === '') {
    issues.push({ field: 'name', message: 'Name is required' });
  }
  if (!isPositiveNumber(goal.targetAmount)) {
    issues.push({ field: 'targetAmount', message: 'Target must be greater than 0' });
  }
  if (!isUsableDate(goal.maturityDate)) {
    issues.push({ field: 'maturityDate', message: 'A valid target date is required' });
  }
  if (!(goal.inflationRate >= 0 && goal.inflationRate < 1)) {
    issues.push({ field: 'inflationRate', message: 'Inflation must be from 0% to under 100%' });
  }
  validateCurrency(goal.currency, issues);

  return issues;
}

/**
 * The asset classes and their targets, validated as a whole: the shares only mean anything relative
 * to each other, and a class an asset still uses (`inUse`) cannot be left out.
 */
export function validateAssetClasses(
  classes: IAssetClass[],
  inUse: readonly string[]
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const isPercent = (value: unknown) => typeof value === 'number' && value >= 0 && value <= 100;
  const seen = new Set<string>();

  for (const { category, targetPercent, bandPercent } of classes) {
    if (typeof category !== 'string' || category === '' || category !== category.trim()) {
      issues.push({
        field: 'category',
        message: 'Every asset class needs a name, with no spaces around it',
      });
      continue;
    }
    const key = category.toLowerCase();
    if (seen.has(key)) {
      issues.push({ field: 'category', message: `"${category}" is listed more than once` });
    }
    seen.add(key);
    if (targetPercent !== undefined && !isPercent(targetPercent)) {
      issues.push({
        field: 'targetPercent',
        message: `Target for "${category}" must be between 0 and 100`,
      });
    }
    if (bandPercent !== undefined && !isPercent(bandPercent)) {
      issues.push({
        field: 'bandPercent',
        message: `Band for "${category}" must be between 0 and 100`,
      });
    }
  }

  // Under 100 is allowed: the rest of the portfolio is undirected, which the screen shows.
  const total = round(classes.reduce((sum, { targetPercent }) => sum + (targetPercent ?? 0), 0));
  if (total > 100) {
    issues.push({
      field: 'targetPercent',
      message: `Targets add up to ${total}%, which is more than 100%`,
    });
  }

  const listed = new Set(classes.map(({ category }) => category));
  for (const name of new Set(inUse)) {
    if (listed.has(name)) continue;
    const count = inUse.filter(used => used === name).length;
    issues.push({
      field: 'category',
      message: `"${name}" is still used by ${count} ${count === 1 ? 'asset' : 'assets'}: keep it on the list, or move them to another class first`,
    });
  }

  return issues;
}

/**
 * A goal's allocations, each a share of its asset in (0, 100]. Other goals may
 * claim the same asset past 100% in all: Plan A and Plan B can both lean on one
 * fund. The form and card warn when they do, and portfolio totals count each
 * asset at most once (`computeGoalPortfolioTotals`).
 */
export function validateGoalAllocations(
  requested: { assetId: number; percentage: number }[],
  nameOf: (assetId: number) => string = assetId => `asset ${assetId}`
): ValidationIssue[] {
  return requested
    .filter(({ percentage }) => !Number.isFinite(percentage) || percentage <= 0 || percentage > 100)
    .map(({ assetId }) => ({
      field: 'allocationPercentage',
      message: `Allocation of ${nameOf(assetId)} must be more than 0% and at most 100%`,
    }));
}

/** A value script's shape, shown under the editor as the user types. Null when fine or empty. */
export function validateScript(script: string): string | null {
  if (!script || script.trim() === '') return null;
  if (!script.includes('getValue')) {
    return 'Script should export a getValue function';
  }
  return null;
}
