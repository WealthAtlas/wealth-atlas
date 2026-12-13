import { IAsset } from './Asset';
import { AssetClass, isAssetClass } from '@/shared/AssetClass';
import { IInvestment, InvestmentType } from './Investment';
import { ISIP } from './SIP';
import { ValueModel } from './ValueModel';
import { IAllocation } from './Allocation';
import { IGoal } from './Goal';
import { ICategoryTarget } from '@/shared/Settings';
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
  if (asset.assetClass !== undefined && !isAssetClass(asset.assetClass)) {
    issues.push({ field: 'assetClass', message: 'Unknown asset class' });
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
    issues.push({ field: 'type', message: 'Transaction type must be buy, sell or received' });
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
 * The target allocation, validated as a whole rather than row by row: the
 * shares only mean anything relative to each other, so "does this add up" is
 * the rule that matters and it cannot be checked one entry at a time.
 *
 * An empty allocation is valid — it is the state of having no policy yet, not a
 * broken one.
 */
export function validateTargetAllocation(targets: ICategoryTarget[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const known = new Set<string>(Object.values(AssetClass));
  const seen = new Set<string>();

  targets.forEach(target => {
    if (!target.category) {
      issues.push({ field: 'category', message: 'Every target needs an asset class' });
      return;
    }
    if (!known.has(target.category)) {
      issues.push({
        field: 'category',
        message: `"${target.category}" is not an asset class`,
      });
    }
    if (seen.has(target.category)) {
      issues.push({
        field: 'category',
        message: `"${target.category}" has more than one target`,
      });
    }
    seen.add(target.category);

    if (
      typeof target.targetPercent !== 'number' ||
      !Number.isFinite(target.targetPercent) ||
      target.targetPercent < 0 ||
      target.targetPercent > 100
    ) {
      issues.push({
        field: 'targetPercent',
        message: `Target for "${target.category}" must be between 0 and 100`,
      });
    }

    if (
      target.bandPercent !== undefined &&
      (!Number.isFinite(target.bandPercent) || target.bandPercent < 0 || target.bandPercent > 100)
    ) {
      issues.push({
        field: 'bandPercent',
        message: `Band for "${target.category}" must be between 0 and 100`,
      });
    }
  });

  const total = targets.reduce(
    (sum, target) => sum + (Number.isFinite(target.targetPercent) ? target.targetPercent : 0),
    0
  );

  // Over 100 is impossible to hold and would make every drift wrong. Under 100
  // is allowed but flagged: a policy covering 80% of the portfolio leaves the
  // rest undirected, which is a decision worth seeing rather than an error.
  if (targets.length > 0 && Math.round(total * 100) / 100 > 100) {
    issues.push({
      field: 'targetPercent',
      message: `Targets add up to ${Math.round(total * 100) / 100}%, which is more than 100%`,
    });
  }

  return issues;
}

/**
 * A goal's allocations, checked against what every *other* goal already claims.
 * Each goal counts `value × percentage` of an asset, so two goals at 60% of the
 * same fund would both count money that exists once — the totals double-count
 * and every goal looks better funded than it is. `otherGoals` must exclude the
 * goal being saved, or an edit would be measured against its own old rows.
 */
export function validateGoalAllocations(
  requested: { assetId: number; percentage: number }[],
  otherGoals: IAllocation[],
  nameOf: (assetId: number) => string = assetId => `asset ${assetId}`
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const claimed = new Map<number, number>();
  otherGoals.forEach(allocation =>
    claimed.set(
      allocation.assetId,
      (claimed.get(allocation.assetId) ?? 0) + allocation.allocationPercentage
    )
  );

  requested.forEach(({ assetId, percentage }) => {
    if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 100) {
      issues.push({
        field: 'allocationPercentage',
        message: `Allocation of ${nameOf(assetId)} must be more than 0% and at most 100%`,
      });
      return;
    }
    const total = (claimed.get(assetId) ?? 0) + percentage;
    // Rounded so 33.33 + 33.33 + 33.34 is not refused over float noise.
    if (Math.round(total * 100) / 100 > 100) {
      const free = Math.max(0, 100 - (claimed.get(assetId) ?? 0));
      issues.push({
        field: 'allocationPercentage',
        message: `${nameOf(assetId)} is already ${100 - free}% allocated to other goals; at most ${free}% is left`,
      });
    }
  });

  return issues;
}

/** A value script's shape, shown under the editor as the user types. Null when fine or empty. */
export function validateScript(script: string): string | null {
  if (!script || script.trim() === '') return null;
  if (!script.includes('getValue')) {
    return 'Script should export a getValue function';
  }
  return null;
}
