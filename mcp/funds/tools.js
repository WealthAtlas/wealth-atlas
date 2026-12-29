import * as z from 'zod/v4';
import { readOnly, text } from '../tool.js';
import { getFund, searchFunds } from './funds.js';
import { loadHistory } from './market.js';
import { overlap } from './screen.js';

/** Public data on Indian mutual funds. Needs no app tab. */
export function registerFundTools(server) {
  server.registerTool(
    'search_funds',
    {
      description:
        'Find Indian mutual fund schemes by name (mfapi.in). Returns schemeCode and schemeName; pick the Direct or Regular, Growth or IDCW plan the user holds.',
      inputSchema: z.object({ query: z.string().min(2).describe('e.g. "parag parikh flexi"') }),
      annotations: readOnly,
    },
    async ({ query }) => text(await searchFunds(query))
  );

  server.registerTool(
    'get_fund',
    {
      description:
        'One mutual fund scheme from AMFI NAVs (mfapi.in): category, fund house, latest NAV and its date, trailing returns (6m and 1y absolute, longer ones CAGR, in percent), max drawdown over 5 years, and signals: the mean of the last 10 month-end NAVs and how far the latest NAV is from it in percent (trend, null under 10 months), percent below the all-time high, and the share of 3-year month-end windows with a gain (null under 12 windows). No expense ratio, AUM, holdings or manager: search the web for those.',
      inputSchema: z.object({ schemeCode: z.number().int().positive() }),
      annotations: readOnly,
    },
    async ({ schemeCode }) => text(await getFund(schemeCode))
  );

  server.registerTool(
    'fund_overlap',
    {
      description:
        'How alike Indian mutual funds move: the correlation of monthly returns over the last 3 years for each pair, nearlyIdentical at 0.95 or more. null when a fund has under 3 years of clean NAVs. It does not compare holdings: funds of one market often move alike, so check the holdings before calling one a duplicate.',
      inputSchema: z.object({ schemeCodes: z.array(z.number().int().positive()).min(2).max(30) }),
      annotations: readOnly,
    },
    async ({ schemeCodes }) => {
      const funds = [];
      for (const schemeCode of new Set(schemeCodes)) {
        funds.push({ schemeCode, months: await loadHistory(schemeCode) });
      }
      return text(overlap(funds));
    }
  );
}
