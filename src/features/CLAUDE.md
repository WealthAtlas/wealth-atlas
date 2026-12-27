# Features: containers and screens

Each feature's own rules are in its folder's `CLAUDE.md`.

**Containers.** Services are plain classes created per container with
`useMemo(() => new XService(), [])`; each `new`s its own repositories. There is no DI container, so
don't add one. Use the hooks in `src/ui/` rather than a hand-rolled `useEffect` load:

- `useLoaded(load, initial, subject)` — read-only data. Reloads when `load` changes and after a sync
  pull or restore; failures become a notification. Wrap `load` in `useCallback`. Its `loading` is
  true until the first load settles: render `CardSkeletons` in a card grid, else a `Skeleton`
  with only a `height` (the theme sets its shape), not the empty state, meanwhile.
- `useDraft(open, initial)` — a dialog's editable copy. Resets on open and adopts a reloaded
  `initial` only while untouched, so a pull never clobbers typing.
- `useSave(onSaved, subject)` — the only way a form writes: a double-submit guard, closes only on
  success, keeps the entries and notifies on failure. Render inside `FormDialog`.
- `useSavedDraft(load, initial, subject, same?)` — a settings form: the saved value plus a draft that
  follows a reload only while unedited. Save, then `reloadAndReset()`.
- `useConfirmDelete()` — every delete is confirmed; the container wraps the callback it hands the
  view. A schedule delete says that it removes the generated history too.

**Screens.** A list loads once and passes entities down; a row never refetches what its parent holds.
A record with sub-records gets a detail route (`/assets/:id`), not dialogs opened from dialogs; its
container mounts each form dialog per use (`{form && <XFormContainer open … />}`). Every page renders
in `PageShell` (one h1, header actions; its `primaryAction` is a FAB on a phone), with no Back button.

**Sharing.** Move a piece into `src/ui/` only when every use must always change together (the
same unit); lint then bans the raw MUI it replaces. Screens that may need to differ (SIP and EMI
dialogs, status chips, the asset and loan lists against `RecordTable`) stay separate and share the
parts underneath. A look that is the same everywhere is a theme default in `src/ui/theme.ts`, not
a component or a repeated `sx`. A SIP or EMI form is `ScheduleFields` plus its own amount row;
neither schedule has a name (its title is the frequency, "Monthly SIP"). A dialog's title is the
button that opened it ("Add payment", "Edit payment") and its submit says "Save" ("Next" in a
wizard step). The one exception is a transaction, whose button names the trade ("Sell X") because
a sell saved as a buy reverses every figure.

**Hierarchy, grid, type.** Each page leads with one figure: `StatRow` sets its first stat large and
the rest on a glass strip, so order stats by importance (the dashboard has its own `NetWorthHero`).
Spacing is 8px steps, 4px (`0.5`) only inside small components; page margins and card gaps are 16
phone, 24 tablet, 48/32 desktop (`{ xs: 2, sm: 3, lg: 4 }` for a card grid). Font sizes come only
from the scale in `src/ui/theme.ts` (12, 14, 16, 20, 24, 32, 40, 64px), never a raw `fontSize`.
`glass()` and the ambient light live in `src/ui/surfaces.ts`: glass is for bars, menus and the figure
strip; cards, tables and form dialogs stay solid. A panel on a page is a `Card`, not a `Paper`.
A chart's x axis takes `height: X_AXIS_HEIGHT`, or its labels vanish.

**Look.** `AppThemeProvider` follows the OS colour scheme. Never hard-code a colour or use a numbered
shade other than `grey.*` (`primary.50` renders nothing); tint with `alpha(theme.palette.X.main, n)`
and use `action.hover`/`divider` for neutral fills. Charts take `chartColors(theme)` and no `width`.
Amounts are typed in `AmountField` and become text only through `src/shared/MoneyFormat.ts`
(via `UIUtils`): `formatCurrency` for money that moved (transactions, EMIs, expenses, loan
balances), `formatValue` (whole units) for computed figures (values, returns, net worth, goals),
`formatCompact` (₹1.2Cr from a lakh up) for headline strips and chart axes only, never a table row,
form or tooltip. Other numbers are typed in `NumberField` (text with a decimals limit, never
`type="number"`) and become text only through `src/shared/NumberFormat.ts`: `formatReturn`
(+12.34%, signed; `ReturnText` and `gainColor` colour it), `formatRate` (8.65%), `formatShare`
(42.5%), `formatUnits`, `formatYears`. Green/red is for returns and P/L only. Dates are typed in
`DateField` (it owns the UTC-day round trip) and render with `UIUtils.formatDate`; machine instants
with `UIUtils.formatTimestamp`. A record's edit/delete pair is `RowActions`. Lint bans
`type="date"`, `type="number"`, `toFixed` and `toLocaleString` in feature views. Text is typed in `TextInput`,
chosen in `SelectField` or `CurrencySelect`, and each takes `errorText` (the validator's message,
shown once the field has been left). `FormDialog` takes `issues` to say why Save is disabled, and
`onBack` for a wizard. Words are set with `Text` (`title`, `subtitle`, `body`, `muted`, `hint`,
`figure`, `headline`, `display`) and a label over a number with `LabelledFigure`. Lint bans MUI's `TextField`,
`Select`, `InputLabel` and `Typography` in `features/` and `app/`.
