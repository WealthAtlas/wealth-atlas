import { describe, expect, it } from 'vitest';
import { IInsight, isWebLink, leadingInsight, validateInsight } from './Insight';

const now = new Date('2026-12-31T00:00:00Z');
const insight = (data: object = {}): IInsight => ({
  subject: 'asset',
  subjectId: 1,
  topic: 'review',
  tone: 'good',
  label: 'KEEP',
  summary: 'Nothing to do',
  blocks: [],
  sources: [],
  by: 'terminal',
  createdAt: now,
  ...data,
});
const fields = (data: object) => validateInsight(insight(data)).map(issue => issue.field);

describe('validateInsight', () => {
  it('takes every kind of block', () => {
    const blocks = [
      { type: 'text', text: 'Why' },
      { type: 'facts', items: [{ label: 'Cost', value: '0.2%' }] },
      { type: 'table', columns: ['Fund', 'Cost'], rows: [['A', '']] },
    ];
    const sources = [{ title: 'Factsheet', url: 'https://example.com/a', date: '2026-12-01' }];
    expect(fields({ blocks, sources })).toEqual([]);
  });

  it.each([
    ['an unknown block', { blocks: [{ type: 'html', text: '<b>x</b>' }] }, 'blocks'],
    ['an unknown field', { blocks: [{ type: 'text', text: 'x', onClick: 'y' }] }, 'blocks'],
    [
      'a number as a value',
      { blocks: [{ type: 'facts', items: [{ label: 'x', value: 5 }] }] },
      'blocks',
    ],
    [
      'a row of another width',
      { blocks: [{ type: 'table', columns: ['a'], rows: [['1', '2']] }] },
      'blocks',
    ],
    ['too much text', { blocks: [{ type: 'text', text: 'x'.repeat(2990) }] }, 'blocks'],
    [
      'a link that is not https',
      { sources: [{ title: 'x', url: 'http://example.com' }] },
      'sources',
    ],
    ['a portfolio with an id', { subject: 'portfolio' }, 'subjectId'],
    ['an asset without one', { subjectId: 0 }, 'subjectId'],
    ['an unknown tone', { tone: 'red' }, 'tone'],
    ['a long label', { label: 'x'.repeat(21) }, 'label'],
  ])('refuses %s', (_name, data, field) => {
    expect(fields(data)).toEqual([field]);
  });
});

it('only https is a link', () => {
  expect(isWebLink('https://example.com')).toBe(true);
  expect(isWebLink('javascript:alert(1)')).toBe(false);
  expect(isWebLink('example.com')).toBe(false);
});

it('leads with the most pressing one that is not old', () => {
  const old = insight({ tone: 'act', createdAt: new Date('2026-09-01T00:00:00Z') });
  const watch = insight({ tone: 'watch', createdAt: new Date('2026-12-01T00:00:00Z') });
  expect(leadingInsight([old, insight(), watch], now)).toBe(watch);
  expect(leadingInsight([old], now)).toBe(old);
  expect(leadingInsight([], now)).toBeUndefined();
});
