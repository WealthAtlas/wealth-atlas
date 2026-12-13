import { describe, expect, it } from 'vitest';
import { fieldState } from './fieldState';

describe('fieldState', () => {
  it('keeps the hint until the field has been left', () => {
    expect(fieldState(false, 'Name is required', 'Who')).toEqual({
      error: false,
      helperText: 'Who',
    });
  });

  it('shows the error in place of the hint after', () => {
    expect(fieldState(true, 'Name is required', 'Who')).toEqual({
      error: true,
      helperText: 'Name is required',
    });
  });

  it('shows the hint when there is no error', () => {
    expect(fieldState(true, undefined, 'Who')).toEqual({ error: false, helperText: 'Who' });
  });
});
