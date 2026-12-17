import { ValidationIssue } from '@/shared/ValidationIssue';

/** Fields that are invalid because nothing is in them yet, and what to ask for. */
const ASKS: Record<string, string> = {
  name: 'Enter a name',
  amount: 'Enter an amount',
  price: 'Enter an amount',
  totalAmount: 'Enter an amount',
  principalAmount: 'Enter the amount borrowed',
  targetAmount: 'Enter a target amount',
  category: 'Choose a category',
  assetClass: 'Choose an asset class',
  interestRate: 'Enter an interest rate',
  maturityAmount: 'Enter the maturity amount',
  maturityDate: 'Choose a date',
};

/** The line beside a disabled Save: an instruction on a new form, not an error. */
export function savePrompt(issue: ValidationIssue, action: 'save' | 'continue'): string {
  const ask = ASKS[issue.field];
  return ask ? `${ask} to ${action}` : issue.message;
}
