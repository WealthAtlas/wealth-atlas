import { isCurrencyCode } from './Currency';

export interface ValidationIssue {
  /** Entity field the problem belongs to, so a form can render it inline. */
  field: string;
  message: string;
}

export function isValid(issues: ValidationIssue[]): boolean {
  return issues.length === 0;
}

/** First issue for a field, if any. Convenience for `helperText` in MUI inputs. */
export function issueFor(issues: ValidationIssue[], field: string): string | undefined {
  return issues.find(issue => issue.field === field)?.message;
}

/** Renders issues as a single line, for logs and import warnings. */
export function summariseIssues(issues: ValidationIssue[]): string {
  return issues.map(issue => `${issue.field}: ${issue.message}`).join('; ');
}

export function isPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function isUsableDate(value: unknown): value is Date {
  return value instanceof Date && !Number.isNaN(value.getTime());
}

export function validateCurrency(currency: unknown, issues: ValidationIssue[]): void {
  if (!currency) {
    issues.push({ field: 'currency', message: 'Currency is required' });
  } else if (typeof currency !== 'string' || !isCurrencyCode(currency)) {
    issues.push({ field: 'currency', message: `Unsupported currency "${String(currency)}"` });
  }
}
