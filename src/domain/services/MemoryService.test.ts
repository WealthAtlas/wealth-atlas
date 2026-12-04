import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/data/database';
import { MemoryKind } from '../entities/memory/Memory';
import { MemoryService } from './MemoryService';

// The jsdom here has no localStorage, and the sync state reads it on every write.
const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
  clear: () => stored.clear(),
});

/**
 * The curator's operations are untrusted model output applied to the real
 * store, so these run against Dexie (fake-indexeddb) and check what is in it.
 */
const service = new MemoryService();

async function texts(): Promise<string[]> {
  return (await service.getMemories()).map(memory => memory.text).sort();
}

beforeEach(async () => {
  await db.memories.clear();
});

describe('MemoryService.applyOperations', () => {
  it('applies the good operations and reports the bad one, rather than dropping the batch', async () => {
    const result = await service.applyOperations([
      { op: 'add', kind: MemoryKind.Preference, text: 'Prefers index funds' },
      { op: 'add', kind: MemoryKind.Context, text: 'x'.repeat(1000) },
      { op: 'add', kind: MemoryKind.Constraint, text: 'Will not hold crypto' },
    ]);

    expect(await texts()).toEqual(['Prefers index funds', 'Will not hold crypto']);
    expect(result.changes).toHaveLength(2);
    expect(result.warnings).toHaveLength(1);
  });

  it('does not add a repeat of what is already remembered, whatever its case', async () => {
    await service.createMemory(MemoryKind.Preference, 'Prefers index funds');

    const result = await service.applyOperations([
      { op: 'add', kind: MemoryKind.Preference, text: 'prefers INDEX funds' },
    ]);

    expect(await texts()).toEqual(['Prefers index funds']);
    expect(result.warnings[0]).toMatch(/Already remembered/);
  });

  it('lets a delete free its text for a re-add in the same batch', async () => {
    const memory = await service.createMemory(MemoryKind.Context, 'Retires in 2040');

    await service.applyOperations([
      { op: 'delete', id: memory.id! },
      { op: 'add', kind: MemoryKind.Context, text: 'Retires in 2040' },
    ]);

    expect(await texts()).toEqual(['Retires in 2040']);
  });

  it('keeps a user-written memory the user’s when the curator rewords it', async () => {
    const memory = await service.createMemory(MemoryKind.Context, 'Retires in 2040');

    await service.applyOperations([{ op: 'update', id: memory.id!, text: 'Retires in 2042' }]);

    const [updated] = await service.getMemories();
    expect(updated).toMatchObject({ text: 'Retires in 2042', source: 'user' });
  });

  it('warns instead of failing when the row to update is already gone', async () => {
    const result = await service.applyOperations([{ op: 'update', id: 404, text: 'Anything' }]);

    expect(result.changes).toEqual([]);
    expect(result.warnings[0]).toMatch(/gone/);
  });
});
