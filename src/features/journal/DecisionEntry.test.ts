import { describe, expect, it } from 'vitest';
import { AssetCategory } from '@/shared/AssetCategory';
import { Currency } from '@/shared/Currency';
import { issueFor, isValid } from '@/shared/ValidationIssue';
import { IDecisionEntry, validateDecisionEntry } from './DecisionEntry';

describe('validateDecisionEntry', () => {
  function entry(overrides: Partial<IDecisionEntry> = {}): IDecisionEntry {
    return {
      id: undefined,
      createdAt: new Date('2026-08-20T00:00:00.000Z'),
      category: AssetCategory.GOLD,
      action: 'sell',
      status: 'acted',
      amount: 150000,
      currency: Currency.INR,
      rationale: 'Well over target after the rally.',
      evidence: {},
      reviewedAt: undefined,
      reviewNote: undefined,
      ...overrides,
    };
  }

  it('accepts a complete entry', () => {
    expect(validateDecisionEntry(entry())).toEqual([]);
  });

  it('requires a rationale, which is the whole point of the record', () => {
    // Without it the row is a trade log line, and a trade log cannot be reviewed
    // for whether the thinking held up.
    const issues = validateDecisionEntry(entry({ rationale: '   ' }));

    expect(issueFor(issues, 'rationale')).toContain('Say why');
  });

  it('rejects a category the app does not know', () => {
    expect(
      issueFor(validateDecisionEntry(entry({ category: 'Beanie Babies' })), 'category')
    ).toContain('not an asset category');
  });

  it('rejects an unknown action or status', () => {
    expect(
      issueFor(validateDecisionEntry(entry({ action: 'yolo' as never })), 'action')
    ).toBeDefined();
    expect(
      issueFor(validateDecisionEntry(entry({ status: 'maybe' as never })), 'status')
    ).toBeDefined();
  });

  it('requires an amount once a directional decision was acted on', () => {
    const issues = validateDecisionEntry(entry({ status: 'acted', amount: undefined }));

    expect(issueFor(issues, 'amount')).toContain('how much was moved');
  });

  it('does not require an amount for a hold, or for one not acted on', () => {
    expect(
      isValid(validateDecisionEntry(entry({ action: 'hold', status: 'acted', amount: undefined })))
    ).toBe(true);
    expect(isValid(validateDecisionEntry(entry({ status: 'declined', amount: undefined })))).toBe(
      true
    );
  });

  it('rejects a non-positive amount', () => {
    expect(issueFor(validateDecisionEntry(entry({ amount: 0 })), 'amount')).toBeDefined();
    expect(issueFor(validateDecisionEntry(entry({ amount: -5 })), 'amount')).toBeDefined();
  });

  it('rejects an unusable date', () => {
    expect(
      issueFor(validateDecisionEntry(entry({ createdAt: new Date('nope') })), 'createdAt')
    ).toBeDefined();
  });
});
