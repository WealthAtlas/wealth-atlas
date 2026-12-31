# Loans

Loans (`/loans`, `/loans/:id`), their EMI schedules and payments. A `Loan` is built from its row
plus the `payments` and `emis` the service loaded for it; every figure is computed on read.
`EMI` extends `AbstractSchedule` (`shared/`): on startup `LoanService.createEMIPayments`
materialises each occurrence up to today as a `Payment` carrying `emiId`, through
`platform/ScheduleProcessor` (rows + `lastGeneratedDate` in one transaction per schedule).

- Cost is measured against the **whole schedule** (`getScheduledPayments`: every EMI occurrence
  start→end plus manual payments with no `emiId`), not against generated `Payment` rows — so the
  figures do not drift as instalments materialise.
- `getTotalAmount()` is floored at `principalAmount`, so a loan with no EMIs yet is not "paid".
- `getIRR()` is the rate `getRateBasis` solves (the one the balance grows at); `0` until the
  schedule repays the principal.
- Editing an EMI never rewrites generated payments (`planScheduleEdit`): a new amount, frequency or
  start ends it at its last payment and adds a second EMI from the next.
- Overdue = occurrences dated before today that no payment row exists for.
- **Two "outstanding" figures, not interchangeable.** `getOutstandingPrincipal()` is what is owed
  today — principal grown at the schedule's own rate, minus each payment made — and is what net
  worth and loan totals subtract. `getOutstandingAmount()` (scheduled total − paid)
  still includes interest not yet charged; show it as "remaining repayments", never subtract it
  from wealth. The principal's rate is solved so that walking the EMI schedule ends at exactly 0
  (`solveRate`, bisection); manual payments are excluded from the rate, so a
  prepayment lowers the balance instead of reading as a cheaper loan. Unless the EMIs alone fall
  short of the principal (a schedule the lender already shortened after a prepayment): then the
  rate is solved over EMIs + manual payments (`getRateBasis`). Falling back to principal − paid
  there wrote off all interest and showed ₹0 owed on a loan still mid-schedule.
- **Currency.** A loan's own figures are in its currency. Loan totals are in the primary
  currency: outstanding at today's rate; `getPaidAmount(converter)` and
  `getInterestAmount(converter)` at each payment's year rate, the principal at the start year's
  (so interest includes currency movement and can be negative). `getIRR()` stays in the loan's
  currency: it is the loan's interest rate.
- **The statement** (`statementDate`, `statementBalance`, `statementRate`: all or none) replaces every guess above. The EMIs can't tell a
  prepaid loan from a cheap one: ₹10L prepaid on ₹50L with the end date brought forward read as 5.27% and ₹8.8L too little owed. With one,
  what is owed is its balance at its rate less what was paid since, and the EMI that ends last runs until that is repaid, whatever its end
  date. `statementRate` is as lenders quote it (a twelfth a month). `needsStatement()` says when one is missing, or older than the EMI.
- `getAmortisation()` walks the same EMI schedule at the same rate, so its rows split each
  instalment the way `getOutstandingPrincipal` would and its last balance is 0. It lists the
  lender's schedule, not what was paid: manual prepayments are not rows (except in that fallback,
  where they are part of the walk), and after one the real balance runs below the table's. With
  no rate every instalment is all principal.

**Ask Claude** (`LoanCheck.ts`): what lenders ask today, compared by code with `currentRate`, the statement's rate, or undefined where nothing shows it. Never compare `getIRR` with an advertised
rate: it is the yearly growth, higher than the quoted rate of the same loan.

**Module.** One flat folder: entities + validators (`Loan.ts`, `EMI.ts`, `Payment.ts`),
repositories, `LoanService`, the two screen containers (`LoansContainer`, `LoanDetailContainer`)
and one container per form dialog; every other component is presentational. `index.ts` is the
public API (router, startup in `App.tsx`, dashboard, bridge, `database.ts` types). Imports no other
feature. Test: `pnpm vitest run src/features/loan`.
