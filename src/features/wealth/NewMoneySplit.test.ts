import { expect, test } from 'vitest';
import { splitNewMoney } from './NewMoneySplit';

const split = (amount: number, gaps: number[], values: number[]) => {
  const { goals, groups } = splitNewMoney({
    amount,
    goalGaps: gaps.map((gap, i) => ({ name: `goal ${i}`, gap })),
    groups: values.map((value, i) => ({ name: `group ${i}`, value })),
  });
  return [goals.map(g => g.amount), groups.map(g => g.amount)];
};

test('goal gaps are filled first, in the order given', () => {
  expect(split(100, [30, 20], [0, 0])).toEqual([
    [30, 20],
    [25, 25],
  ]);
  expect(split(40, [30, 20], [0, 0])).toEqual([
    [30, 10],
    [0, 0],
  ]);
});

test('an amount smaller than the first gap leaves nothing for the rest', () => {
  expect(split(10, [30, 5], [0, 0])).toEqual([
    [10, 0],
    [0, 0],
  ]);
});

test('the smallest group is raised to the next, then they share', () => {
  expect(split(100, [], [500, 100, 150])).toEqual([[], [0, 75, 25]]);
  expect(split(40, [], [500, 100, 150])).toEqual([[], [0, 40, 0]]);
});

test('parts are whole units and add up to the amount', () => {
  for (const [amount, gaps, values] of [
    [100, [], [7, 7, 7]],
    [50_000, [12_345.67], [100_000.4, 3.3, 99_999.9]],
    [1, [], [0, 0, 0]],
  ] as [number, number[], number[]][]) {
    const parts = split(amount, gaps, values).flat();
    expect(parts.reduce((sum, part) => sum + part, 0)).toBe(amount);
    expect(parts.every(part => Number.isInteger(part) && part >= 0)).toBe(true);
  }
});

test('nonsense is refused rather than guessed at', () => {
  expect(() => split(100, [], [])).toThrow(/group/);
  expect(() => split(100, [-1], [0])).toThrow(/gap/);
  expect(() => split(100, [], [NaN])).toThrow(/value/);
  expect(() => split(0, [], [0])).toThrow(/amount/);
  expect(() => split(10.5, [], [0])).toThrow(/amount/);
});
