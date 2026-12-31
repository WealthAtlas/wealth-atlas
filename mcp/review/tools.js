import * as z from 'zod/v4';
import { readOnly, text } from '../tool.js';
// The app's own, so that a review in a terminal splits as the button does.
import { splitNewMoney } from '../../src/features/wealth/NewMoneySplit.ts';

/** The arithmetic of the investment review (`wealth-review` skill). Pure: no app tab, no network. */
export function registerReviewTools(server) {
  server.registerTool(
    'split_new_money',
    {
      description:
        "Splits new money by the plan's review rules, in whole units of one currency. goalGaps: what each goal due soon still lacks in safe assets, nearest date first; these are filled in order. The rest raises the smallest growth group to the next, then both, and so on; value is what each group is worth today. Every figure in the same currency.",
      inputSchema: z.object({
        amount: z.number().int().positive(),
        goalGaps: z
          .array(z.object({ name: z.string(), gap: z.number().nonnegative() }))
          .default([]),
        groups: z.array(z.object({ name: z.string(), value: z.number().nonnegative() })).min(1),
      }),
      annotations: readOnly,
    },
    async input => text(splitNewMoney(input))
  );
}
