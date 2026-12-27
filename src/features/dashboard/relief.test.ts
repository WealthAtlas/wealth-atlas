import { describe, expect, it } from 'vitest';
import { reliefLine } from './relief';

describe('reliefLine', () => {
  it('spans the width, with the peak at the top and zero at the bottom', () => {
    expect(reliefLine([0, 50, 100], 200, 80)).toBe('M0,80L100,40L200,0');
  });

  it('keeps a value below zero on the ground', () => {
    expect(reliefLine([-10, 10], 100, 50)).toBe('M0,50L100,0');
  });

  it.each([[[]], [[5]], [[0, 0]]])('draws nothing for %j', values => {
    expect(reliefLine(values, 100, 50)).toBeUndefined();
  });
});
