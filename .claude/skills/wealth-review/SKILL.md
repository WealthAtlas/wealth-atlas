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
7. Lead with a recommendation and its reason. You are not a licensed adviser; say so when
   recommending. Prefer closing an allocation gap with new money over selling.
8. When the user decides something, or part of the plan no longer holds, offer to rewrite the plan:
   follow `wealth-record`'s plan rule.
