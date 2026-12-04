---
name: wealth-record
description: Use when the user asks to add, correct or delete an expense, holding, transaction, SIP, loan, EMI, payment, goal or decision in Wealth Atlas.
---

# Record or fix data in Wealth Atlas

Uses the `wealth-atlas` MCP tools.

1. `list_records` to find the record, its parent's id, and the category spellings already in use.
2. One clear addition or fix: you may `apply_changes` directly, then say what changed.
3. Deletes, several records, or anything ambiguous: `preview_changes`, show old and new values and
   what a delete takes with it, ask, then `apply_changes` with the fingerprint.
4. A standing "just do it" from the user removes the question, not the honesty: still say what
   changed.

Ask for a missing amount, date or currency; never invent one. Asset value scripts cannot be read or
changed from here.
