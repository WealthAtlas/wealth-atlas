---
name: wealth-review
description: Use when the user asks about their wealth, spending, loans or goals, or wants fund, stock or allocation suggestions.
---

# Review the user's wealth

Uses the `wealth-atlas` MCP tools.

1. Start with `get_overview`. Its `plan` is the user's investment plan (markdown): their strategy,
   rules and open questions. Respect it, and say when part of it looks outdated. `list_records`
   kind `plan` holds the older versions with a note on each change, for "why did I…" questions.
2. Fetch the detail the question needs. Quote the app's computed figures rather than recomputing.
3. Totals, spending included, are in the primary currency; past amounts convert at their year's
   average rate. A currency listed as unrated counted as zero in totals; say so.
4. There is no income record, so surplus cannot be computed: ask what is available to invest.
5. Identify a holding by its `isin` when it has one, never by name alone. For an Indian mutual fund,
   held or proposed, call `search_funds` with its name, pick the plan whose ISIN matches (or, with
   none recorded, the plan the user holds: Direct or Regular, Growth or IDCW), then `get_fund`, and
   offer to record a missing ISIN. Compare it with two or three
   peers from the same `category` before giving an opinion. Search the web for its expense ratio,
   AUM, manager changes and overlap with the user's other funds, and cite sources. For stocks and
   other market facts, search the web. Never quote prices, returns or events from memory.
6. For "what do I invest this month": read the plan's targets and the overview's drift, ask the
   amount available, then split it to close the gaps. Judge each chosen fund as in step 5, and name a
   better fund in the same category when one clearly is.
7. For a lump to invest ("I have ₹X"), the seasonal deploy: step 6, tilted by timing signals.
   - If the plan has no "Seasonal deploy" section, propose one first (`wealth-record`'s plan rule):
     the band, ±10 percentage points per target category, never below 0, and one proxy fund
     (scheme code) per category. Defaults: Nifty 50 → 120716, gold → 119788, US → 148381,
     liquid/debt → 143269. Ask for any category without one.
   - Ask whether any of it may be needed within two years; that part goes to liquid/debt, untilted.
   - Plain split: close the target gaps as in step 6.
   - `get_fund` each proxy for its `signals`: `trend` (`average10m`, `percentFromAverage`,
     `aboveTrend`), `fromPeakPercent`, `rolling3yPositivePercent`. For each equity class, search the
     web for its own index's P/E and historical range (Nifty for Indian equity, S&P 500 for US), and
     cite it.
   - Tilt the targets in this order, so the same signals always give the same split:
     1. Per class, add up its reasons: below trend −5; its index's P/E in the top fifth of its
        history −5; a one-line macro thesis (war, rates, a sector shift) ±5.
     2. Cap each class's sum at ±10 and its target at 0.
     3. The targets must still total 100: give the freed weight to classes above trend in proportion
        to their targets, none past +10 in total; the rest goes to liquid/debt, which alone may pass
        +10. A net excess (more raised than cut) comes out of liquid/debt.
   - Split the lump to close gaps against the tilted targets; choose funds as in step 5.
   - Present the recommendation first, then a table per class (target, trend, from peak, rolling
     3-year, P/E for equity, tilt and its reason), the tilted and the plain split.
   - Once the user decides, append the deploy to the plan's "Deploy log" (`wealth-record`'s plan
     rule): date, amount, signals, tilted split, plain split, macro thesis.
8. Lead with a recommendation and its reason. You are not a licensed adviser; say so when
   recommending. Prefer closing an allocation gap with new money over selling.
9. When the user decides something, or part of the plan no longer holds, offer to rewrite the plan:
   follow `wealth-record`'s plan rule.
