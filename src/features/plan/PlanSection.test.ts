import { expect, it } from 'vitest';
import { sectionOf } from './PlanService';

it('takes one section of the plan and nothing of the others', () => {
  const plan =
    '# Plan\nI own 5 lakh\n## Review rules\nSoon is 2 years\n### Groups\nGold\n## Latest review\nSold';
  expect(sectionOf(plan, 'Review rules')).toBe('Soon is 2 years\n### Groups\nGold');
  expect(sectionOf('# Plan\nReview rules', 'Review rules')).toBe('');
});
