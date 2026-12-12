import { describe, expect, it } from 'vitest';
import { gainColor } from './gainColor';

describe('gainColor', () => {
  it('greens a gain and reds a loss', () => {
    expect(gainColor(5)).toBe('success.main');
    expect(gainColor(-5)).toBe('error.main');
  });

  it('stays neutral when the shown figure is zero or missing', () => {
    expect(gainColor(-0.001)).toBe('text.secondary');
    expect(gainColor(0)).toBe('text.secondary');
    expect(gainColor(undefined)).toBe('text.secondary');
    expect(gainColor(NaN)).toBe('text.secondary');
  });
});
