# Shared Inputs, Dropdowns and Text Styles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Inputs, dropdowns and text look and behave the same on every screen, and a form says which field is wrong.

**Architecture:** One owner per pattern in `src/ui/`, screens moved one feature per commit, then a lint ban on the raw MUI imports.

**Tech Stack:** React 18, TypeScript, MUI v7, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-shared-inputs-and-text-design.md`

## Global Constraints

- Branch `shared-inputs-and-text`. Commit per task or feature; do not push without the owner's word.
- `pnpm quality` passes before every commit; `pnpm test:run src/features/<x>` for the feature touched.
- No UI or repository tests. MUI only, no custom CSS. Feature dialogs and views only render props.
- A field error shows only after that field has been left once.
- No new colours or font; no change to money, number or date formats.
- All inputs use MUI's normal input text size (remove `NumberField`'s `1.1rem` / `500`); numbers stay right-aligned.

## Review Focus

- Opening a dropdown moves focus to its list: that must not count as leaving the field, so no red text while the list is open.
- Editing a saved record whose currency, frequency or asset is no longer in the options: the dropdown still shows the stored value, not blank.
- A new form with required fields empty: nothing red, Save disabled, the first reason shown beside the buttons.
- Autocomplete (asset type, account): suggestions, free typing and the dropdown arrow still work through `TextInput`.
- Target % cells: clearing a target still removes it (blank is not 0).

---

### Task 1: Commit the pending number fix

**Files:** the nine files already modified in the working tree, plus this plan and the spec.

- [ ] `git switch -c shared-inputs-and-text`
- [ ] `pnpm quality && pnpm test:run` → all pass
- [ ] Commit the nine `src/` files: `Number fields group digits and accept pasted formatted amounts`
- [ ] Commit the two docs: `Design and plan for shared inputs and text styles`

### Task 2: Field errors and the three new inputs

**Files:**
- Create: `src/ui/fieldState.ts`, `src/ui/fieldState.test.ts`, `src/ui/useFieldError.ts`, `src/ui/TextInput.tsx`, `src/ui/SelectField.tsx`, `src/ui/CurrencySelect.tsx`
- Modify: `src/ui/NumberField.tsx`, `src/ui/AmountField.tsx`, `src/ui/DateField.tsx`, `src/ui/ScheduleDurationFields.tsx`, and the `error` / `helperText` call sites in `SIPFormDialog.tsx` and `InvestmentFormDialog.tsx`

**Interfaces (produces):**
- `fieldState(left: boolean, errorText: string | undefined, hint: ReactNode): { error: boolean; helperText: ReactNode }`
- `useFieldError(errorText, hint): { error, helperText, leave: () => void }`
- `TextInput(props: Omit<TextFieldProps, 'error'> & { errorText?: string | undefined })` — `fullWidth` by default; calls a passed `onBlur` as well as `leave`
- `SelectField<T extends string | number>({ value: T | '', options: { value: T; label: ReactNode }[], onValueChange: (value: T) => void, emptyLabel?: string, errorText?, ...TextInput props })`
- `CurrencySelect({ value: Currency, currencies: Currency[], onValueChange, label?: string /* 'Currency' */, ...SelectField props })`
- `NumberField`, `AmountField`, `DateField`, `ScheduleDurationFields`: take `errorText` (replaces `error` and `endDateError`)

- [ ] Write `fieldState.test.ts`:

```ts
it('keeps the hint until the field has been left', () => {
  expect(fieldState(false, 'Name is required', 'Who')).toEqual({ error: false, helperText: 'Who' });
});
it('shows the error in place of the hint after', () => {
  expect(fieldState(true, 'Name is required', 'Who')).toEqual({ error: true, helperText: 'Name is required' });
});
it('shows the hint when there is no error', () => {
  expect(fieldState(true, undefined, 'Who')).toEqual({ error: false, helperText: 'Who' });
});
```

- [ ] `pnpm test:run src/ui/fieldState` → FAIL (module not found); implement; → PASS
- [ ] Build the components. `SelectField` is a `TextInput` with `select`; it calls `leave` from the menu's `onClose`, not from blur. A `value` missing from `options` is added as its own option. Options render with `MenuProps={{ disablePortal: true }}`, as the asset form does today.
- [ ] `CurrencySelect` labels each option `` `${getCurrencySymbol(code)} ${code}` ``.
- [ ] Move the existing inputs to `errorText`; `pnpm quality && pnpm test:run` → pass; commit.

### Task 3: Move every input over

One commit per feature. No raw `TextField`, `Select`, `FormControl` or `InputLabel` remains in the files listed. Every input with a validator field passes `errorText={issueFor(issues, '<field>')}`; the dialog computes `const issues = validateX(entity)` and `canSubmit={isValid(issues)}`.

- [ ] **expense:** `ExpenseFormDialog` (amount, date, category, currency, description), `ExpensePage`, `ExpenseChartsView` (month). Drop the now-unused `handleSelectChange`. Commit.
- [ ] **loan:** `LoanFormDialog` (name, principalAmount, startDate, currency), `EMIFormDialog` (name, amount; frequency becomes `SelectField` with `emptyLabel="Select Frequency"`), `PaymentFormDialog` (amount, date). Commit.
- [ ] **wealth:** `AssetBasicsSection` (name, isin, assetClass; both Autocompletes render `TextInput`), `AssetValuationSection`, `AssetScriptSection` (template `SelectField`; code is `TextInput multiline`, `errorText={validateScript(script)}`), `AssetsPage`, `GoalBasicsStepView`, `GoalAllocationStepView`, `SIPFormDialog`. Commit.
- [ ] **settings:** `SettingsPage`, `ClaudeSettingsView`, `CurrencySettingsView` (primary currency → `CurrencySelect`), `TargetAllocationSettingsView` (both cells → `NumberField decimals={2} suffix="%"`, `value` is `undefined` for a blank draft, width 90). Commit.
- [ ] **plan:** `PlanPage`. Commit.

### Task 4: Form dialog reasons, and the goal wizard

**Files:** Modify `src/ui/FormDialog.tsx`; `ExpenseFormDialog`, `LoanFormDialog`, `EMIFormDialog`, `PaymentFormDialog`, `SIPFormDialog`, `InvestmentFormDialog`, `AssetFormDialog`, `GoalFormDialog` and its step views; `validateGoal` in `src/features/wealth/EntityValidators.ts`

**Interfaces (produces):** `FormDialogProps` gains `issues?: ValidationIssue[]` and `onBack?: () => void`.

- [ ] `FormDialog`: when `!canSubmit && !isSubmitting`, show `issues[0].message` as secondary caption text at the left of the actions, in an `aria-live="polite"` region. `onBack` renders a `Back` button between Cancel and submit.
- [ ] Pass `issues` from each dialog; delete the yellow "fill in all fields" / "ensure all required fields" boxes in `EMIFormDialog` and `PaymentFormDialog`.
- [ ] `GoalFormDialog` renders `FormDialog` (`submitLabel` `Next` before the last step, then `Save Goal`). Step 0 is valid when `validateGoal` of the draft is (inflation divided by 100), and passes its issues. Step 1 keeps today's rule, with the issue `Choose an asset for each allocation`. `GoalBasicsStepView` passes `errorText` for name, targetAmount, maturityDate, inflationRate.
- [ ] Change the inflation message to `Inflation must be from 0% to under 100%`, since a user now reads it.
- [ ] `pnpm quality && pnpm test:run` → pass; commit.

### Task 5: Text styles

**Files:** Create `src/ui/Text.tsx`, `src/ui/LabelledFigure.tsx`; modify every `.tsx` under `src/features/` and `src/app/` that imports `Typography`.

**Interfaces (produces):**
- `Text({ kind?: 'title' | 'subtitle' | 'body' | 'muted' | 'hint', ...Omit<TypographyProps, 'variant'> })`, default `body`. `title` = `h6`, `subtitle` = `subtitle1`, `body` = `body2`, `muted` = `body2` + `text.secondary`, `hint` = `caption` + `text.secondary`. A passed `color` wins.
- `LabelledFigure({ label: string, value: ReactNode, color?: string })` — label `muted`, figure `h5`, as a `StatRow` item; `StatRow` renders it.

- [ ] Create both. Map old variants: `h6` → `title`; `subtitle1`/`subtitle2` → `subtitle`; `body1`/`body2` → `body`; with `color="text.secondary"` → `muted`; `caption` → `hint`. A hand-built label-over-figure pair becomes `LabelledFigure`.
- [ ] Move one feature per commit: expense, loan, wealth, dashboard, settings, plan, app.

### Task 6: Lint bans and docs

**Files:** `eslint.config.mjs`, `src/features/CLAUDE.md`

- [ ] In a new block for `src/features/**/*.tsx` and `src/app/**/*.tsx`, core `no-restricted-imports` bans `TextField`, `Select`, `FormControl`, `InputLabel`, `Typography` from `@mui/material`, message `Use the shared inputs and Text from @/ui.` (The boundary rule is the `@typescript-eslint/` one, so this does not replace it.)
- [ ] Add one `import { Typography } from '@mui/material';` to a feature file, run `pnpm lint` → fails with that message; remove it → passes.
- [ ] Add to the Look paragraph of `src/features/CLAUDE.md`: the new components, `errorText`, `FormDialog issues`, and the ban.
- [ ] `pnpm quality && pnpm test:run && pnpm build` → pass; `graphify update .`; commit.
