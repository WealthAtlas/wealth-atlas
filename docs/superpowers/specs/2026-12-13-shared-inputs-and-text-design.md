# Shared inputs, dropdowns and text styles

Follows `2026-12-12-shared-ui-components-design.md` (#58) and reverses one decision in it: plain
text and select fields were left unwrapped. They have since drifted.

## Intent

The same kind of thing looks and behaves the same on every screen, and a form says which field is
wrong. The owner checks the look on phone and laptop after each step deploys.

## Today

- 11 dropdowns built several ways; currency reads `INR - ₹`, `₹ INR` or `INR`; EMI frequency is the
  browser's list, SIP frequency the app's.
- 182 `Typography` uses, with weight and colour chosen per screen.
- EMI and Payment forms show a yellow "fill in all fields" box; the SIP form marks the field.
- The goal wizard builds its own dialog and buttons.

## Approaches

- **Theme only:** smallest, but dropdowns and form feedback stay different.
- **Shared components where there is a rule (chosen by the owner):** one owner per pattern, then
  lint bans.
- **Wrap every MUI element:** much more code; most wrappers would only rename props.

## Design

### Inputs (`src/ui/`)

Every input (`TextInput`, `SelectField`, `CurrencySelect`, `NumberField`, `AmountField`,
`DateField`) takes `errorText?: string`, the validator's message from `issueFor(issues, field)`.

- It shows in red in place of the hint, **only after the field has been left once**, so a new form
  does not open covered in red. The input owns that state; containers do not track it.
- One helper decides `error` and `helperText` for all of them, and has the unit test.

| Component | What it owns |
|---|---|
| `TextInput` | full width, `errorText`; passes `multiline`, `type="password"` and Autocomplete params through |
| `SelectField` | `options: { value, label }[]`, `onValueChange`, optional empty choice; always the app's list, never the browser's |
| `CurrencySelect` | `SelectField` over the configured currencies, each shown as `₹  INR` |

The Target and Band % cells in Settings move to `NumberField` (2 decimals, `%`); blank stays blank.
Switches, radio buttons and toggle groups stay as they are.

### Forms

- `FormDialog` takes `issues`. While Save is disabled it shows the first message beside the buttons,
  so an untouched required field is never a mystery. This replaces the yellow boxes.
- `FormDialog` takes an optional `onBack`, and the goal wizard uses it instead of its own dialog.

### Text

`Text` with a `kind`, in `src/ui/`. Colour can still be passed (gain, loss, warning).

| `kind` | Use | Style today |
|---|---|---|
| `title` | section and card heading | `h6` |
| `subtitle` | group heading inside a card | `subtitle1` / `subtitle2` |
| `body` | ordinary text | `body2` |
| `muted` | labels and secondary lines | `body2`, secondary colour |
| `hint` | small print under a thing | `caption`, secondary colour |

A label over a figure (detail pages, goal review) is one component, `LabelledFigure`, styled as a
`StatRow` item is now.

Page titles stay in `PageShell`.

### Enforcement

Lint bans these imports from `@mui/material` in `features/` and `app/`, added after the last screen
has moved: `TextField`, `Select`, `FormControl`, `InputLabel`, `Typography`.

## Non-goals

- A visual redesign, new colours or a new font.
- Wrappers for `Alert`, `Chip`, `Card` and buttons. `Alert` and buttons are already consistent once
  the form warnings and the wizard are fixed. (This drops the "notice box" from the proposal.)
- Changing money, number or date formats.

## Order

1. Field helper, `errorText`, `TextInput`, `SelectField`, `CurrencySelect`.
2. Move inputs over: expense, loan, wealth, settings, plan.
3. `FormDialog` `issues` and `onBack`.
4. `Text` and `LabelledFigure`, one feature at a time.
5. Lint bans and `src/features/CLAUDE.md`.

One commit per feature, each checked with `pnpm test:run src/features/<x>`. No UI tests (repo rule).

## Left to the builder

Prop names beyond those above, and spacing inside each form.
