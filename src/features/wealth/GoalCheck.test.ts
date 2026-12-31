import { expect, it } from 'vitest';
import { validateInsight } from '@/shared/Insight';
import { Currency } from '@/shared/Currency';
import { goalInsight, goalQuestion } from './GoalCheck';

const now = new Date('2026-12-31T10:00:00Z');
const sources = [{ title: 'Statistics', url: 'https://example.com/a' }];
const answer = { taken_as: 'College fees', low: 8, high: 10, summary: 'S', advice: 'A', sources };
const read = (inflationRate: number, data: object = {}) =>
  goalInsight({ ...answer, ...data }, 3, now, { inflationRate });

it('names the goal, never its amount or the rate assumed', () => {
  const goal = {
    ...{ name: 'College', currency: Currency.INR, maturityDate: new Date('2035-06-01') },
    ...{ targetAmount: 987654, inflationRate: 0.0613 },
  };
  expect(goalQuestion(goal, now).prompt).toBe(
    'Goal: College. Currency: INR. Needed by: 2035-06-01. Today: 2026-12-31.'
  );
});

it.each([
  [0.06, 'watch', 'Assumes too little'],
  [0.08, 'good', 'Fits'],
  [0.1, 'good', 'Fits'],
  [0.12, 'watch', 'Assumes a lot'],
])('compares the fraction %s with a range in percent', (rate, tone, label) => {
  expect(read(rate)).toMatchObject({ subject: 'goal', subjectId: 3, tone, label });
});

it.each([
  ['no source', { sources: [] }],
  ['no range', { low: null, high: null }],
  ['a range the wrong way round', { low: 10, high: 8 }],
  ['a rate as text', { low: '8' }],
])('gives no verdict with %s', (_name, data) => {
  expect(read(0.06, data).tone).toBe('unknown');
});

it('cuts the longest answer to what may be stored', () => {
  const long = 'x'.repeat(5000);
  const url = `https://a.example/${'y'.repeat(230)}`;
  const insight = read(0.06, {
    ...{ taken_as: long, summary: long, advice: long },
    sources: Array(9).fill({ title: long, url, date: '2026-01-01' }),
  });
  expect(validateInsight(insight)).toEqual([]);
});
