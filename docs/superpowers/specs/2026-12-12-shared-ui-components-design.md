# Shared UI components and number formats (#58)

## Intent

Eliminate duplicated input and formatting code, and make every screen show numbers, dates and
actions the same way. Agreed with the owner on 2026-12-12; the owner does the visual check on
phone and laptop after each step deploys.

## Approaches

- **Chosen: shared components and formatters in `src/ui/` + `src/shared/`, then lint bans.** Each
  pattern gets one owner (DateField owns the UTC-day rule, NumberFormat owns rounding), screens
  switch one feature per commit, and a lint ban stops the old pattern coming back.
- Theme `defaultProps` only: unifies the look, but can't own the date conversion or number
  rounding, so the duplicated code stays.
- One generic `FormField` with a `type` prop: merges unrelated rules (money, units, dates) into one
  component that every change has to reason about.

## Non-goals

- Wrappers for plain text and select fields (no rule to protect; they would only rename props).
- Changing money formatting: `formatMoney` / `formatMoneyWhole` / `formatMoneyCompact` stand.

### 1. Number formats

| Kind | Rule | Example | Why |
|---|---|---|---|
| **Return** (XIRR, IRR, P/L %) | 2 decimals, always signed, green/red | `+12.34%`, `−3.20%`, `0.00%` | Funds and brokers quote XIRR to 2 dp. The sign means it doesn't depend on colour alone (accessibility). |
| **Rate** (loan interest, assumed return, inflation) | 2 decimals, no sign, no colour | `8.65%` | Banks quote rates to 2 dp, and 8.6% vs 8.65% is a real difference on a 20-year loan. |
| **Share of a whole** (allocation, goal progress, term passed, principal repaid) | 1 decimal, no sign, no colour | `42.5%` | A weight or progress figure, not a performance figure. 0 dp hides drift; 2 dp is noise. |
| **Units / quantity** | up to 3 decimals, trailing zeros dropped | `1,234.567`, `50` | CAS statements give MF units to 3 dp. Whole shares print whole. |
| **Price per unit (NAV)** | up to 4 decimals | `₹123.4567` | NAVs are published to 4 dp. |
| **Years** | 1 decimal | `4.5 years` | Unchanged. |
| **No value** | `—` | | Already the convention. Never `0%` or `NaN`. |

- Colour is used **only** on returns and P/L, never on balances, values or rates. A balance isn't good or bad.
- All of these go through `Intl.NumberFormat` (`signDisplay: 'exceptZero'`), so they follow the device locale like money and dates (#55).
- They live in `src/shared/NumberFormat.ts` beside `MoneyFormat.ts`, with unit tests. That's where the rounding gets tested, since UI isn't.

### 2. Components (`src/ui/`)

| Component | Replaces | Where |
|---|---|---|
| `DateField` | 9 hand-built `type="date"` `TextField`s and 19 hand-written `formatDateForInput`/`parseUtcDay` calls | Expense, EMI, Payment, Loan, Goal basics, SIP, Investment, Asset valuation, `ScheduleDurationFields` |
| `NumberField` | 10 `type="number"` fields (units, rates, tenure) | Investment, SIP, Goal basics + allocation, Asset valuation, `ScheduleDurationFields` |
| `ReturnText` | hand-built `+x.x%` / `toFixed(2)%` with ad hoc colour | Dashboard, Loan table, Asset detail, Goals |
| `formatRate` / `formatShare` / `formatUnits` | 21 `toFixed` / `toLocaleString` calls in views | everywhere a non-money number is shown |

- **`DateField`** owns the UTC-calendar-day conversion: `value: Date`, `onValueChange: (Date) => void`. It uses the native date picker (the phone's own wheel) and `slotProps` (the `InputLabelProps` / `InputProps` it replaces are deprecated in MUI v7). Rules such as "not in the future" stay with the entity's validation, not in the field.
- **`NumberField`** is like `AmountField`: `type="text"` + `inputMode="decimal"`, a `decimals` limit (units 3, rate 2) and an optional `%` / unit suffix. **Never `type="number"`**: the scroll wheel silently changes the value on laptop, and it accepts `e`/`-`. A finance form must not change a figure without the user noticing.
- `TextInput` / `SelectField` are **dropped** from the first pass. A plain `TextField` for a name or note has no money or date rule to protect, so a wrapper would only rename props.

### 3. Buttons

Most of this is already decided by `FormDialog` and `PageShell`. The rule is to use them, not rebuild them:

| Role | Form |
|---|---|
| Add (one per screen) | `PageShell.primaryAction`: contained header button on laptop, Fab on phone. Never hand-built. |
| Save / submit | `FormDialog`'s contained button with a verb label ("Add payment", "Save"), never "OK". Disabled while saving, so a payment can't be recorded twice. |
| Cancel | `FormDialog`'s text button, left of submit. |
| Delete | Error colour, always behind `ConfirmDeleteDialog` / `useConfirmDelete`. Never a one-click delete. |
| Row action (edit, delete) | `IconButton` with an `aria-label` and a `Tooltip`. |

### 4. Enforcement

Lint bans in `features/`, each added once the last feature has migrated off the pattern:
- the JSX attribute `type="date"` and `type="number"` on `TextField`
- `.toFixed(` and `.toLocaleString(` in `*.tsx`

### 5. Order

1. `NumberFormat.ts` + tests
2. `DateField`
3. `NumberField`
4. `ReturnText`, then switching views to the formatters
5. Buttons audit
6. Lint bans

One commit per feature, each checked with `pnpm test:run src/features/<x>`.

