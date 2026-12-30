import * as z from 'zod/v4';
import { readOnly, text } from '../tool.js';
import { getMarketFacts } from './facts.js';

/** Public data on funds, ETFs and stocks of any market. Needs no app tab. */
export function registerMarketTools(server) {
  server.registerTool(
    'get_market_facts',
    {
      description:
        "Costs, valuation and holdings from Yahoo Finance, by ISIN or Yahoo symbol (RELIANCE.NS, VUSA.L, VOO). Funds and ETFs: expense ratio, P/E, P/B, stocks/bonds/cash, up to 10 top holdings, sectors. Stocks: sector, P/E, P/B, return on equity, debt to equity, net margin, dividend yield. null is unknown, never 0; a code that fails has an error. Indian ETFs have a P/E at best; gold and crypto have no figures. The figures carry no date, and a fund of funds' expense ratio leaves out the funds it holds. No fund size: Yahoo's is wrong for Indian funds. Check that the name is the holding you meant.",
      inputSchema: z.object({ codes: z.array(z.string().trim().min(1)).min(1).max(30) }),
      annotations: readOnly,
    },
    async ({ codes }) => text(await getMarketFacts(codes))
  );
}
