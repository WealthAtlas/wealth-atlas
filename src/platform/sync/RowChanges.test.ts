import { describe, expect, it } from 'vitest';
import { isNoOpUpdate } from './RowChanges';

describe('isNoOpUpdate', () => {
  const row = { id: 1, name: 'Fund', yearEndValues: { '2023': 4, '2024': 5 } };

  it('is a no-op when every field is as stored', () => {
    expect(isNoOpUpdate({ name: 'Fund', yearEndValues: { '2023': 4, '2024': 5 } }, row)).toBe(true);
  });

  // Dexie's `updating` hook reports a change inside a map as a dotted key path.
  it('reads a dotted key as a path into the stored row', () => {
    expect(isNoOpUpdate({ 'yearEndValues.2024': undefined }, row)).toBe(false);
    expect(isNoOpUpdate({ 'yearEndValues.2024': 6 }, row)).toBe(false);
    expect(isNoOpUpdate({ 'yearEndValues.2024': 5 }, row)).toBe(true);
  });
});
