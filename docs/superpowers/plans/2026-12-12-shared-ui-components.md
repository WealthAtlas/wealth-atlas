# Shared UI Components and Number Formats Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace hand-built date inputs, number inputs, percent/unit text and row edit/delete buttons with one shared piece each, then lint-ban the old patterns in `src/features/`.

**Architecture:** Pure formatters in `src/shared/NumberFormat.ts` (unit-tested); thin MUI components in `src/ui/` (`DateField`, `NumberField`, `ReturnText`, `RowActions`) that own one rule each; screens switch one feature per commit; a `no-restricted-syntax` block for `src/features/**/*.tsx` stops drift.

**Tech Stack:** React 18, TypeScript, MUI v7, Vitest, ESLint flat config.

**Spec:** `docs/superpowers/specs/2026-12-12-shared-ui-components-design.md` (issue #58)

## Global Constraints

- Return: 2 decimals, always signed (`signDisplay: 'exceptZero'`), green/red. Rate: 2 decimals, no sign, no colour. Share of a whole: 1 decimal. Units: up to 3 decimals, trailing zeros dropped. Years: 1 decimal. No value: `—`.
- Colour only on returns and P/L, never on balances, values or rates.
- All formatting through `Intl.NumberFormat` with the device locale (`undefined`), like money and dates (#55).
- Numeric inputs are `type="text"` + `inputMode`; never `type="number"`.
- MUI v7: use `slotProps`, not `InputLabelProps` / `InputProps` / `inputProps`, in new components.
- Money formatting (`formatMoney` / `formatMoneyWhole` / `formatMoneyCompact`) is unchanged.
- One commit per feature switched; run `pnpm test:run src/features/<x>` and `pnpm quality` before each.
- A container change (prop types from view to container) needs the `invariant-reviewer` agent before commit (root `CLAUDE.md`).

## Review Focus

1. Clearing an optional date (SIP / EMI end date, goal maturity) must give `undefined`, never an Invalid Date or 1 Jan 1970. `parseUtcDay('')` is already tested; Task 2 keeps `DateField` on it.
2. A date picked behind UTC (New York) must save as the same calendar day. Task 2 runs the four-timezone test matrix.
3. A return that rounds to zero (`-0.001`) must read `0.00%` in the neutral colour, not `-0.00%` in red. Tests in Task 1 (`formatReturn`) and Task 4 (`gainColor`).
4. A figure that can't be computed (IRR that didn't converge = `NaN`, share of a zero total = `Infinity`) must read `—`. Tests in Task 1.
5. Typing into a number field: a `.` on its own, too many decimals, or a pasted `1,000` must not produce `NaN` or a silently changed value. Tests in Task 3 (`parseNumberText`).

---

### Task 1: Number formatters

**Files:**
- Create: `src/shared/NumberFormat.ts`
- Test: `src/shared/NumberFormat.test.ts`

**Interfaces:**
- Produces (every function returns `'—'` for `undefined`, `NaN` or `±Infinity`; inputs are percents, so `12.34` means 12.34%):
  - `formatReturn(percent: number | undefined): string`
  - `formatRate(percent: number | undefined): string`
  - `formatShare(percent: number | undefined): string`
  - `formatUnits(quantity: number | undefined): string`
  - `formatYears(years: number | undefined): string`

- [ ] **Step 1: Write the failing tests** (values below 100,000 so en-US, en-GB and en-IN grouping agree)

```ts
describe('formatReturn', () => {
  it('signs and keeps two decimals', () => {
    expect(formatReturn(12.345)).toBe('+12.35%');
    expect(formatReturn(-3.2)).toBe('-3.20%');
  });
  it('shows no sign on zero or on what rounds to zero', () => {
    expect(formatReturn(0)).toBe('0.00%');
    expect(formatReturn(-0.001)).toBe('0.00%');
  });
  it('dashes a figure that cannot be shown', () => {
    expect(formatReturn(undefined)).toBe('—');
    expect(formatReturn(NaN)).toBe('—');
    expect(formatReturn(Infinity)).toBe('—');
  });
});
it('formatRate: two decimals, no sign', () => {
  expect(formatRate(8.65)).toBe('8.65%');
  expect(formatRate(8.5)).toBe('8.50%');
});
it('formatShare: one decimal', () => {
  expect(formatShare(42.46)).toBe('42.5%');
  expect(formatShare(40)).toBe('40.0%');
  expect(formatShare(Infinity)).toBe('—');
});
it('formatUnits: up to three decimals, grouped', () => {
  expect(formatUnits(1234.5678)).toBe('1,234.568');
  expect(formatUnits(50)).toBe('50');
  expect(formatUnits(0.5)).toBe('0.5');
});
it('formatYears: one decimal', () => {
  expect(formatYears(4.46)).toBe('4.5 years');
});
```

If the `-0.001` case fails because the runtime prints `-0.00%`, round to 2 decimals first and add `|| 0` (same trick as `formatMoneyWhole`).

- [ ] **Step 2: Run and see them fail.** `pnpm test:run src/shared/NumberFormat` → FAIL, module not found.
- [ ] **Step 3: Implement** in `src/shared/NumberFormat.ts`, using `Intl.NumberFormat(undefined, { style: 'percent', … })` on `percent / 100`, with formatters cached like `MoneyFormat.ts`.
- [ ] **Step 4: Run and see them pass.** `pnpm test:run src/shared/NumberFormat` → PASS.
- [ ] **Step 5: Commit.** `Add shared number formatters for returns, rates, shares and units (#58)`

### Task 2: DateField, and every date input switched to it

**Files:**
- Create: `src/ui/DateField.tsx`
- Modify: `src/ui/ScheduleDurationFields.tsx`, `src/features/expense/ExpenseFormDialog.tsx`, `src/features/loan/{EMIFormDialog,LoanFormDialog,PaymentFormDialog}.tsx`, `src/features/wealth/{AssetValuationSection,GoalBasicsStepView,InvestmentFormDialog,SIPFormDialog}.tsx`, the containers that feed them, `eslint.config.mjs`

**Interfaces:**
- Produces: `DateField(props: Omit<TextFieldProps, 'value' | 'onChange' | 'type'> & { value: Date | undefined; onValueChange: (day: Date | undefined) => void })`. Renders a `TextField type="date"` with `value={UIUtils.formatDateForInput(value)}`, `onChange` → `onValueChange(parseUtcDay(e.target.value))`, and `slotProps.inputLabel.shrink = true`. Callers pass `label`, `required`, `error`, `helperText` and `fullWidth` as before.

- [ ] **Step 1:** Create `DateField`. Switch `ScheduleDurationFields`, then commit (`ui`).
- [ ] **Step 2:** Switch expense. Drop the `CalendarIcon` adornment; the native picker has its own icon. Where a view's callback passes the raw string up to a container, change the prop to `Date | undefined` and delete the container's own `parseUtcDay` call. Run `pnpm test:run src/features/expense`, then commit.
- [ ] **Step 3:** Same for loan (EMI, Loan, Payment), then commit.
- [ ] **Step 4:** Same for wealth (Asset valuation, Goal basics, Investment, SIP), then commit.
- [ ] **Step 5: Lint ban.** In `eslint.config.mjs`, move the existing date-rule selector objects into a `const dateSyntaxRules = [...]` and spread it into the existing block. Add a block for `files: ['src/features/**/*.tsx']` with `'no-restricted-syntax': ['error', ...dateSyntaxRules, { selector: "JSXAttribute[name.name='type'][value.value='date']", message: 'Use DateField from @/ui.' }]`. Flat config replaces a rule's options per block instead of merging them, so the spread keeps the date bans in features.
- [ ] **Step 6: Verify.** `grep -rn 'type="date"' src/features` → nothing. `pnpm quality` → clean. `for tz in UTC America/New_York Europe/London Asia/Kolkata; do TZ=$tz pnpm test:run; done` → all pass.
- [ ] **Step 7:** Run `invariant-reviewer` on the container diffs, then commit (`Ban hand-built date inputs in features`).

### Task 3: NumberField, with AmountField built on it

**Files:**
- Create: `src/ui/NumberField.tsx`
- Modify: `src/ui/AmountText.ts` (+ `AmountText.test.ts`), `src/ui/AmountField.tsx`, `src/ui/ScheduleDurationFields.tsx`, `src/features/wealth/{SIPFormDialog,InvestmentFormDialog,GoalAllocationStepView,GoalBasicsStepView}.tsx`, the containers that feed them, `eslint.config.mjs`

**Interfaces:**
- Produces, in `AmountText.ts`: `parseNumberText(text: string, decimals: number): { ok: true; value: number | undefined } | { ok: false }`. It accepts digits with at most `decimals` places, and an empty string or a lone `.` gives `value: undefined`. Anything else is `ok: false`, and the field keeps its previous text.
- Produces: `NumberField(props: Omit<TextFieldProps, 'value' | 'onChange' | 'onBlur' | 'type'> & { value: number | undefined; decimals: number; prefix?: ReactNode; suffix?: ReactNode; onValueChange: (value: number | undefined) => void })`. It keeps the text as typed until blur (the `AmountField` logic moves here), uses `inputMode` `'decimal'` (or `'numeric'` when `decimals` is 0), and is right-aligned with the current `AmountField` input style.
- `AmountField` keeps its props and behaviour. It becomes `<NumberField decimals={2} prefix={currency symbol} value={value || undefined} onValueChange={v => onValueChange(v ?? 0)} … />`.

- [ ] **Step 1: Failing tests** in `AmountText.test.ts`:

```ts
describe('parseNumberText', () => {
  it('reads digits within the decimal limit', () => {
    expect(parseNumberText('12.345', 3)).toEqual({ ok: true, value: 12.345 });
    expect(parseNumberText('7', 0)).toEqual({ ok: true, value: 7 });
  });
  it('treats empty and a lone point as no value', () => {
    expect(parseNumberText('', 2)).toEqual({ ok: true, value: undefined });
    expect(parseNumberText('.', 2)).toEqual({ ok: true, value: undefined });
  });
  it('refuses what would change the figure', () => {
    expect(parseNumberText('1.2345', 3)).toEqual({ ok: false });
    expect(parseNumberText('1.5', 0)).toEqual({ ok: false });
    expect(parseNumberText('1,000', 2)).toEqual({ ok: false });
    expect(parseNumberText('1e5', 2)).toEqual({ ok: false });
    expect(parseNumberText('-3', 2)).toEqual({ ok: false });
  });
});
```

- [ ] **Step 2:** `pnpm test:run src/ui/AmountText` → FAIL. Implement `parseNumberText`, then run again → PASS.
- [ ] **Step 3:** Build `NumberField`, and rebuild `AmountField` on it. Existing `AmountField` screens must behave as before: 0 shows empty, and clearing gives 0. Commit.
- [ ] **Step 4: Switch the 7 `type="number"` fields**, one commit for `ui`, one for wealth:

| Field | Becomes |
|---|---|
| `ScheduleDurationFields` Number of Occurrences | `NumberField decimals={0}` |
| SIP Quantity, Investment Quantity / Units | `NumberField decimals={6}` (fractional shares; display still rounds to 3) |
| Investment Price per unit | `NumberField decimals={4}` with the currency symbol as `prefix` |
| Goal Allocation % | `NumberField decimals={2} suffix="%"` |
| Goal Expected Inflation Rate (%) | `NumberField decimals={2} suffix="%"` |
| Goal Target Amount (Today's Value) | `AmountField` with the goal's currency (it is money) |

Where a container parses `e.target.value` itself, the prop becomes `number | undefined` and the parse goes.
- [ ] **Step 5: Lint ban.** Add `{ selector: "JSXAttribute[name.name='type'][value.value='number']", message: 'Use NumberField or AmountField from @/ui.' }` to the features block. `grep -rn 'type="number"' src/features` → nothing. `pnpm quality` → clean.
- [ ] **Step 6:** Run `invariant-reviewer` on the container diffs, then commit.

### Task 4: ReturnText, and every hand-formatted percent, unit and year switched

**Files:**
- Create: `src/ui/ReturnText.tsx`, `src/ui/ReturnText.test.ts`
- Modify: `src/ui/UIUtils.ts` (remove `formatPercentage`, add `formatTimestamp`), the views in the table below, `eslint.config.mjs`

**Interfaces:**
- Consumes: Task 1's formatters.
- Produces: `gainColor(value: number | undefined): 'success.main' | 'error.main' | 'text.secondary'`. It colours by the value rounded to 2 decimals, so it agrees with the text.
- Produces: `ReturnText(props: TypographyProps & { value: number | undefined; suffix?: string })`. It renders `formatReturn(value)` + `suffix` in `gainColor(value)`.
- Produces: `UIUtils.formatTimestamp(date: Date): string`, which is `toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })`. It is for machine instants only and is moved from `PlanPage.tsx:35`.

- [ ] **Step 1: Failing test** `ReturnText.test.ts`: `gainColor(5)` → `'success.main'`, `gainColor(-5)` → `'error.main'`, and each of `gainColor(-0.001)`, `gainColor(0)`, `gainColor(undefined)` and `gainColor(NaN)` → `'text.secondary'`. Run → FAIL. Implement → PASS. Delete the local `gainColor` in `AssetTableView.tsx` and import this one.
- [ ] **Step 2: Switch the call sites**, one commit per feature. Where the slot takes a string (a `StatRow` value or a template), use the formatter; where it renders a `Typography`, use `ReturnText`:

| Site | Figure | Use |
|---|---|---|
| `wealth/AssetsPage.tsx:79`, `AssetDetailPage.tsx:137,143,150`, `AssetTableView.tsx:83,203,303` (`UIUtils.formatPercentage`) | return / IRR | `formatReturn` / `ReturnText` |
| `dashboard/DashboardPage.tsx:231` P/L %, `:234` portfolio XIRR | return | `formatReturn` / `ReturnText` |
| `loan/LoanTableView.tsx:49` loan IRR | cost of the loan | `formatRate` |
| `wealth/GoalReviewStepView.tsx:132`, `GoalView.tsx:106` assumed return | assumption | `formatRate` |
| `dashboard/DashboardPage.tsx:282` actual vs target, `settings/TargetAllocationSettingsView.tsx:119` | share | `formatShare` |
| `wealth/AssetTableView.tsx:91`, `GoalReviewStepView.tsx:78`, `GoalBasicsStepView.tsx:130`, `AssetDetailPage.tsx:270`, `loan/LoanDetailPage.tsx:134`, `GoalView.tsx:125`, `expense/ExpensePage.tsx:78` | share | `formatShare` |
| `wealth/InvestmentView.tsx:47`, `AssetDetailPage.tsx:167` | units | `formatUnits` |
| `wealth/GoalsPage.tsx:59`, `GoalBasicsStepView.tsx:124`, `GoalReviewStepView.tsx:43`, `GoalView.tsx:52` | years | `formatYears` |
| `plan/PlanPage.tsx:35`, `settings/SettingsPage.tsx:68` | timestamp | `UIUtils.formatTimestamp` |
| `settings/TargetAllocationSettingsView.tsx:44` `formatAmount` | money | `UIUtils.formatValue` with the row's currency, if the view has one. If it doesn't, stop and ask. |
| `wealth/AssetScriptSection.tsx:192` script test value | raw diagnostic | `String(value)`, the exact number the script returned |

- [ ] **Step 3:** Remove `UIUtils.formatPercentage`. `pnpm quality` → clean, which proves no caller is left.
- [ ] **Step 4: Lint ban.** Add `{ selector: "CallExpression[callee.property.name=/^(toFixed|toLocaleString)$/]", message: 'Format through shared/NumberFormat, shared/MoneyFormat or UIUtils.' }` to the features block. `pnpm quality` → clean. Commit.

### Task 5: Buttons

**Files:**
- Create: `src/ui/RowActions.tsx`
- Modify: `src/features/expense/ExpenseCardView.tsx`, `src/features/loan/PaymentView.tsx`, `src/features/wealth/{InvestmentView,GoalView,GoalFormDialog}.tsx`

**Interfaces:**
- Produces: `RowActions({ subject, onEdit, onDelete }: { subject: string; onEdit: () => void; onDelete: () => void })`. It renders two `size="small"` `IconButton`s, each in a `Tooltip` ("Edit" / "Delete"), with `aria-label` `Edit ${subject}` / `Delete ${subject}`. Use the icons the 4 current copies use; if they differ, use the majority's.

- [ ] **Step 1:** Create `RowActions` and replace the 4 hand-built edit/delete pairs. Subjects: `expense`, `payment`, `transaction`, and `goal.name`.
- [ ] **Step 2:** In `GoalFormDialog`'s `DialogActions`, match `FormDialog`: Cancel is `color="inherit" size="large"`, submit is `variant="contained" size="large"`, and the label stays "Save Goal". Back and Next stay; a wizard needs them.
- [ ] **Step 3:** `pnpm quality` and `pnpm test:run` → clean. Commit per feature.

### Task 6: Docs and close-out

- [ ] **Step 1:** In `src/features/CLAUDE.md` **Look**, replace the date sentence with: dates are typed in `DateField`; non-money numbers are typed in `NumberField` and become text only through `src/shared/NumberFormat.ts` (return, rate, share, units, years); row edit/delete is `RowActions`. Fix the money names to the real ones (`UIUtils.formatValue` / `formatCompact`).
- [ ] **Step 2:** `graphify update .`, `pnpm quality`, `pnpm test:run`, then commit.
- [ ] **Step 3:** Comment on #58 listing the switched screens, so the owner can check them on phone and laptop after deploy. Close the issue once they confirm.
