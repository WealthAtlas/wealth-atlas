# AI import

Loaded when working in this directory. Turns a broker CSV, statement or pasted text into
reviewed writes. Orchestrated by `src/domain/services/DataImportService.ts`; UI is
`ImportContainer` (`/import` route). Uses the same LLM transport as the assistant (`src/data/llm/`).

## Pipeline

1. **`SourceNormalizer`** — prepares the text and records every number that genuinely appears in
   it (`numericTokens`, canonicalised by `canonicaliseNumber`: `1,23,456.78` → `123456.78`).
   `CsvParser` (delimiter sniffing, BOM, quoting) handles tabular input.
2. **`ImportContextBuilder`** — a compact view of existing assets/loans/recent transactions so the
   model can say "attach to asset 12" instead of creating a duplicate. No per-transaction detail.
3. **`ImportPromptBuilder`** — system prompt; allowed categories/value models/currencies are read
   from the real enums and the user's currency list at runtime, so it cannot drift.
4. **`DataImportService.buildPlan`** — chunks the file on row boundaries (header repeated per
   chunk), smaller budget for local runtimes (Ollama truncates silently), halves an oversized part
   a bounded number of times, stops early on non-retryable errors (no provider, bad key, unreachable).
5. **`ImportPlanValidator`** — every op passes here before a human sees it: structure (real ids,
   valid fields via `src/domain/validation/`), **provenance** (each amount must occur in
   `numericTokens`, else flagged `unverified`), and safety (duplicates, deletes). Nothing is
   dropped silently — rejections become plan warnings.
6. **`ImportSelection`** — what the user ticks. Only clean ops start ticked; a child
   (transaction/payment) is never kept without the create it hangs off (`withoutOrphans`).
7. **`ImportPlanExecutor`** — applies through **services, never repositories**, in two passes so a
   transaction can resolve an `EntityRef` to an asset created in the same plan. `applyPlan` wraps
   it all in one `withTransaction`: any throw rolls back the whole batch. Value scripts are skipped
   during the batch (`skipValueUpdate`) and run once after commit.

## Invariants

- The wire shape (`ImportOperation.ts`) equals the stored shape: `totalAmount` positive with
  direction in `type`, ISO currency codes, dates as `YYYY-MM-DD` (calendar days, see root).
- Ops: `createAsset`, `updateAsset`, `deleteAsset`, `addTransaction`, `addExpense`, `createLoan`,
  `addLoanPayment`. Existing rows are addressed **only** by ids the model was shown (asset, loan).
  There is deliberately no op keyed on an investment/expense/payment id — the model never sees
  those, so any it produced would be invented and could hit a real row.
- Retired op types are recognised by the validator and reported with a reason, not as unknown.
- Adding an entity field the importer should set: update the op type, the prompt, the validator
  and the executor together; `ImportPlanValidator.test.ts` / `ImportPlanExecutor.test.ts` pin them.
