import { describe, expect, it } from 'vitest';
import { validateInsight } from '@/shared/Insight';
import { holdingQuestion, toInsight } from './HoldingCheck';

const now = new Date('2026-12-31T10:00:00Z');
const source = { title: 'Notice', url: 'https://example.com/a', date: '2026-11-12' };
const answer = (data: object = {}) => ({
  verdict: 'good',
  summary: 'Nothing changed',
  changes: [],
  watch_for: '',
  sources: [source],
  ...data,
});

it('asks with the name, ISIN and class only', () => {
  const held = { name: 'A Fund', isin: 'INF1', assetClass: 'Equity', manualValue: 987654 };
  const { prompt } = holdingQuestion(held, now);
  expect(prompt).toBe('A Fund, ISIN INF1, held as Equity. Today: 2026-12-31.');
});

describe('toInsight', () => {
  it('keeps a verdict that a source backs', () => {
    expect(toInsight(answer({ verdict: 'act' }), 4, now)).toMatchObject({
      subjectId: 4,
      tone: 'act',
      label: 'Problem',
      sources: [source],
    });
  });

  it.each([
    ['no source', { sources: [] }],
    ['a source that is no web link', { sources: [{ title: 'x', url: 'javascript:alert(1)' }] }],
    ['a verdict that does not exist', { verdict: 'constructor' }],
  ])('is unknown with %s', (_name, data) => {
    expect(toInsight(answer(data), 4, now).tone).toBe('unknown');
  });

  it('cuts the longest answer to what may be stored', () => {
    const long = 'x'.repeat(5000);
    const insight = toInsight(
      answer({
        summary: long,
        watch_for: long,
        changes: Array(9).fill({ what: long, when: long }),
        sources: Array(9).fill({
          ...source,
          title: long,
          url: `https://a.example/${'y'.repeat(230)}`,
        }),
      }),
      4,
      now
    );
    expect(validateInsight(insight)).toEqual([]);
  });

  it('refuses an answer without a summary', () => {
    expect(() => toInsight(answer({ summary: '' }), 4, now)).toThrow('summary');
  });
});
