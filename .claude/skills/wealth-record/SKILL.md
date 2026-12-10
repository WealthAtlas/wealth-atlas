---
name: wealth-record
description: Use when the user asks to add, correct or delete an expense, holding, transaction, SIP, loan, EMI, payment, goal, target allocation or the investment plan in Wealth Atlas.
---

# Record or fix data in Wealth Atlas

Uses the `wealth-atlas` MCP tools.

1. `list_records` to find the record, its parent's id, and the category spellings already in use.
2. One clear addition or fix: you may `apply_changes` directly, then say what changed.
3. Deletes, several records, or anything ambiguous: `preview_changes`, show old and new values and
   what a delete takes with it, ask, then `apply_changes` with the fingerprint.
4. The plan: `create` kind `plan` with the whole new `text` and a `note` saying what changed and
   why. Always `preview_changes` first and show the user a diff against the current plan (from
   `get_overview`), never just the new text. Drop what no longer holds and keep the user's wording
   elsewhere. Old versions stay in the history; nothing edits or deletes one.
5. A standing "just do it" from the user removes the question, not the honesty: still say what
   changed.

The target allocation: `update` kind `targetAllocation` with the whole `targets` list (read it with
`list_records` first). Always preview and ask; never propose shares the user did not give as theirs.

Ask for a missing amount, date or currency; never invent one. Asset value scripts cannot be read or
changed from here.

A fund or listed security gets its `isin` (12 characters, upper case, from the statement or
factsheet; for an Indian fund, `get_fund` returns it). Land, jewellery and deposits have none: leave
it unset rather than invent one.

A new asset gets an `assetClass` (Equity, Debt, Cash, Real Estate, Gold, Crypto, Other): what it is
exposed to, not its wrapper (a UK pension in index funds is Equity, EPF is Debt). Land and personal
jewellery also get `excludeFromAllocation: true`: still in net worth, out of the target allocation.
Set `account` (Zerodha, Vanguard ISA, NRE FD) when the user names where it is held, spelled as an
existing asset spells it: the list groups by that exact text.
