import { expect, it } from 'vitest';
import { IInsight, validateInsight } from '@/shared/Insight';
import { Asset } from './Asset';
import { costOfSelling, reviewQuestion, toReview } from './ReviewCheck';
import { GROUP, TONES, TWIN, Verdict } from './ReviewDraft';

const now = new Date('2026-12-31T10:00:00Z');
/** Half of its value is gain. */
const asset = {
  id: 4,
  name: 'A Fund',
  isin: 'INF1',
  assetClass: 'Equity',
  getValue: () => 200,
  getTotalInvestedAmount: () => 60,
  getTotalReceivedAmount: () => 40,
} as unknown as Asset;

function draft(label: Verdict, twin?: string): IInsight {
  const items = [{ label: GROUP, value: 'Gold' }, ...(twin ? [{ label: TWIN, value: twin }] : [])];
  return {
    ...{ id: 9, subject: 'asset', subjectId: 4, topic: 'review', by: 'button', createdAt: now },
    ...{ label, tone: TONES[label], summary: '₹500 goes here.', sources: [] },
    blocks: [{ type: 'facts', items }],
  };
}
const nothing = {
  summary: 'Nothing changed.',
  takes_new_money: 'yes',
  changed_for_worse: '',
  is_same: false,
  against_new_money: '',
  yearly_cost: 1,
  cheaper: null,
  exit_load: 0,
  tax_on_gain: 10,
  sources: [{ title: 'Fact sheet', url: 'https://example.com' }],
};
const judge = (label: Verdict, change: object, twin?: string) => {
  const result = toReview(
    { ...nothing, ...change },
    { id: 4, asset, draft: draft(label, twin) },
    now
  );
  expect(validateInsight(result)).toEqual([]);
  return result;
};

it('keeps the draft when nothing speaks against it', () => {
  const { label, tone, summary } = judge('Add', {});
  expect([label, tone, summary]).toEqual(['Add', 'good', '₹500 goes here. Nothing changed.']);
});

it('sends no new money where none is taken, or a source speaks against it', () => {
  expect(judge('Add', { takes_new_money: 'no' }).label).toBe('Keep');
  expect(judge('Add', { against_new_money: 'It merges in March' }).summary).toContain('merges');
  expect(judge('Pause', { takes_new_money: 'no' }).label).toBe('Pause');
});

it('moves for a cheaper fund only when the cost of selling is earned back in 3 years', () => {
  // 10% tax on half of the value: 5% to earn back.
  const cheaper = (yearly_cost: number) => ({ cheaper: { name: 'B Index Fund', yearly_cost } });
  expect(judge('Keep', { ...cheaper(0.1), yearly_cost: 2 }).label).toBe('Move'); // 2.6 years
  expect(judge('Keep', cheaper(0.1)).label).toBe('Keep'); // 5.6 years
  expect(judge('Keep', { ...cheaper(0.95), exit_load: 0, tax_on_gain: 0 }).label).toBe('Keep');
  const free = { yearly_cost: 0.3, tax_on_gain: 0 };
  expect(judge('Keep', { ...cheaper(0.1), ...free }).label).toBe('Move'); // 0.2 less, whatever the floats say
  expect(judge('Keep', { ...cheaper(0.1), yearly_cost: 2, tax_on_gain: null }).label).toBe('Keep');
});

it('works the cost of selling out from the gain, and knows none without one', () => {
  expect(costOfSelling(asset, 1, 10)).toBe(6);
  const worth = (value?: number) => ({
    getValue: () => value,
    getTotalInvestedAmount: () => 100,
    getTotalReceivedAmount: () => 0,
  });
  expect(costOfSelling(worth(80), 1, 10)).toBe(1);
  expect(costOfSelling(worth(), 1, 10)).toBeUndefined();
});

it('moves out of a duplicate only when one was named, and never without a source', () => {
  expect(judge('Keep', { is_same: true }, 'B Fund').label).toBe('Move');
  expect(judge('Keep', { is_same: true }).label).toBe('Keep');
  const unbacked = { is_same: true, changed_for_worse: 'New manager', sources: [] };
  expect(judge('Keep', unbacked, 'B Fund').label).toBe('Keep');
});

it('sends no amount and nothing of the draft but the other fund', () => {
  const { prompt } = reviewQuestion({ id: 4, asset, draft: draft('Add', 'B Fund') }, now);
  expect(prompt).toContain('B Fund');
  expect(prompt).not.toMatch(/500|₹/);
});
