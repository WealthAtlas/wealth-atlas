# Pending work

As of 3 Dec 2026. The fixes made after commit `fe03b65` are in the working tree, not yet committed.

## Check yourself

- [ ] Review loans and net worth. A loan with no EMIs, or EMIs adding up to less than the principal,
      now counts the unpaid principal as debt.
- [ ] Open the main forms in your own browser and on a phone.

## Security

Dependabot reported 80 alerts (44 critical or high). Only `react-router` and the old `zod` reached the
browser bundle and none the deployed Lambda. The in-range updates are done (`zod`, `vite` and others).

- [ ] In `sync/`, replace `serverless` with the `osls` fork and drop the unused `serverless-offline`
      (about 30 critical/high). Changes the deploy tool: verify with a `dev` deploy.
- [ ] Upgrade `vitest` to 4 in root and `sync/` (2 critical, dev only).
- [ ] Upgrade `react-router-dom` to 7 (1 high, 3 moderate; ships in the app).
- [ ] `@mui/x-charts` is pinned to 8.27.4: later versions log a `styled("g")` warning with MUI 5.
      Unpin when `@mui/material` is upgraded.

## Bugs

- [ ] `LoanView` "Next Payment": the urgency block disappears for a payment due today, and an EMI
      with no end date never shows a future payment.
- [ ] A rolled-back write still marks the device as having unpushed changes, because the sync hooks
      fire per operation, not on commit.
- [ ] Goal allocations orphaned before the `deleteAsset` fix are skipped on read but stay stored.
      Consider removing them on restore and sync import.
- [ ] Two tabs starting together could convert the same SIP/EMI instalment twice (from reading code).
- [ ] The importer does not run `validateInvestment` or `validatePayment`, and loan payments get no
      future-date warning.
- [ ] The goal allocation step values each row today, while its total and the review step use the
      target date.

## Decide

- [ ] Interest-free or partly forgiven loans: repaying less than the principal now leaves a balance.
      Is a way to close such a loan needed?
- [ ] Instalments dated up to today are assumed paid and turned into payments on startup. Keep?
- [ ] Move `PaymentListDialog` to `RecordListDialog`? It would then look like the EMI and
      transaction lists.

## Refactoring

- [ ] Drive `Syncer`, `BackupService` and the table hooks from `ALL_TABLES` (about 160 fewer lines).
      First add a round-trip unit test that seeds every table; a mistake here loses data.

## Not verified

- [ ] Editing records, failed saves and deletes, import, the assistant and phone layout have no
      complete test result. Cover with unit tests where there is logic to test.

## Docs

- [ ] `.github/technical-guide.md` and `workflow-guide.md` name classes that do not exist, and the
      Sync section contradicts `CLAUDE.md`.
