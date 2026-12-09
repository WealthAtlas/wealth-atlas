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
3. Expenses are reported per currency and **never converted**. A currency listed as unrated counted
   as zero in totals; say so.
4. There is no income record, so surplus cannot be computed: ask what is available to invest.
5. For market facts, funds or stocks, search the web and cite sources. Do not quote prices or events
   from memory.
6. Lead with a recommendation and its reason. You are not a licensed adviser; say so when
   recommending. Prefer closing an allocation gap with new money over selling.
7. When the user decides something, or part of the plan no longer holds, offer to rewrite the plan:
   follow `wealth-record`'s plan rule.
