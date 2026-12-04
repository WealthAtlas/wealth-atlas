import { describe, expect, it, vi } from 'vitest';

const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
});
import { executeValueScript, recentlyFailed } from './ScriptExecutor';

describe('executeValueScript', () => {
  it('runs a script whose text is not Latin-1', async () => {
    // The cache key used to be `btoa(scriptCode)`, which throws
    // `InvalidCharacterError` on anything outside Latin-1 — before the script
    // ran, so a single ₹ or curly quote in a comment meant that asset silently
    // never got a value while its neighbours worked.
    const script = `
      // Fetches the ₹ value — “as at” today.
      exports.getValue = async function () { return 42; };
    `;

    await expect(executeValueScript(script)).resolves.toBe(42);
  });

  it('rejects a script that does not return a number', async () => {
    const script = `exports.getValue = async function () { return 'nope'; };`;

    await expect(executeValueScript(script)).rejects.toThrow('valid number');
  });
});

describe('recentlyFailed', () => {
  it('remembers a failing script, and only that exact text', async () => {
    const broken = `exports.getValue = async function () { throw new Error('404'); };`;
    await expect(executeValueScript(broken)).rejects.toThrow('404');

    expect(recentlyFailed(broken)).toBe(true);
    // A rewritten script is a fresh attempt.
    expect(recentlyFailed(broken + ' ')).toBe(false);
  });

  it('forgets the failure once the script works', async () => {
    let fail = true;
    (globalThis as { flaky?: () => boolean }).flaky = () => fail;
    const flaky = `exports.getValue = async function () { if (flaky()) throw new Error('down'); return 1; };`;
    await expect(executeValueScript(flaky)).rejects.toThrow('down');

    fail = false;
    await expect(executeValueScript(flaky)).resolves.toBe(1);
    expect(recentlyFailed(flaky)).toBe(false);
  });
});
