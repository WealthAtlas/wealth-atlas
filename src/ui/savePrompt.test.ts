import { describe, expect, it } from 'vitest';
import { savePrompt } from './savePrompt';

describe('savePrompt', () => {
  it('asks for what is missing instead of reporting an error', () => {
    const issue = { field: 'amount', message: 'Amount must be greater than 0' };
    expect(savePrompt(issue, 'save')).toBe('Enter an amount to save');
    expect(savePrompt({ field: 'name', message: 'Name is required' }, 'continue')).toBe(
      'Enter a name to continue'
    );
  });

  it('keeps the message for a field it has no prompt for', () => {
    const issue = { field: 'isin', message: 'ISIN is 12 characters' };
    expect(savePrompt(issue, 'save')).toBe('ISIN is 12 characters');
  });
});
