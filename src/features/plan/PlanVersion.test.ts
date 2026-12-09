import { describe, expect, it } from 'vitest';
import { isSameText } from './PlanService';
import { IPlanVersion, validatePlanVersion } from './PlanVersion';

describe('validatePlanVersion', () => {
  const version = (overrides: Partial<IPlanVersion> = {}): IPlanVersion => ({
    createdAt: new Date('2026-12-09T10:00:00.000Z'),
    text: '# Plan\n\nIndex funds only.',
    note: 'First draft',
    ...overrides,
  });

  it('accepts a plan with a note', () => {
    expect(validatePlanVersion(version())).toEqual([]);
  });

  it('requires the plan and the reason for the change', () => {
    const fields = validatePlanVersion(version({ text: '  ', note: '' })).map(i => i.field);
    expect(fields).toEqual(['text', 'note']);
  });

  it('refuses an unusable date', () => {
    expect(validatePlanVersion(version({ createdAt: new Date('nope') }))[0].field).toBe(
      'createdAt'
    );
  });
});

describe('isSameText', () => {
  it('treats edge whitespace as no change, and no plan as different from any', () => {
    expect(isSameText('plan\n', 'plan')).toBe(true);
    expect(isSameText('plan', 'plan, revised')).toBe(false);
    expect(isSameText(undefined, 'plan')).toBe(false);
  });
});
