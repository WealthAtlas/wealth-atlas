import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { executeValueScript } from '@/platform/ScriptExecutor';
import { alphaVantageStockTemplate } from './ScriptTemplate';

function quoting(price: string) {
  vi.spyOn(window, 'fetch').mockResolvedValue(
    new Response(JSON.stringify({ 'Global Quote': { '05. price': price } }))
  );
}

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });

describe('the AlphaVantage stock template', () => {
  afterEach(() => vi.restoreAllMocks());

  it('returns the quoted price as it is by default', async () => {
    quoting('139.74');
    await expect(executeValueScript(alphaVantageStockTemplate)).resolves.toBe(139.74);
  });

  it('converts a London GBP quote from pence to pounds when told to', async () => {
    // AlphaVantage quotes .LON GBP lines in pence: £109.40 a unit arrives as 10940.
    quoting('10940');
    const london = alphaVantageStockTemplate.replace(
      'const QUOTED_IN_PENCE = false;',
      'const QUOTED_IN_PENCE = true;'
    );
    await expect(executeValueScript(london)).resolves.toBeCloseTo(109.4, 6);
  });
});
