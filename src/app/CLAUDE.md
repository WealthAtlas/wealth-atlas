# App layer (React UI)

Loaded when working under `src/app/`. The container/presentational split and "no custom CSS" are
in the root `CLAUDE.md`; startup failure handling is in `containers/shell/CLAUDE.md`.

## Shape

- `router/navigation.ts` is the one list of destinations (`NAV_ITEMS`) and settings sections
  (`SETTINGS_SECTIONS`, routed as `/settings/:section`). `router/AppRouter.tsx` nests every route
  under `MainContainer`, the shell: sidebar on `md+`, bottom bar plus a "More" sheet on a phone,
  and `ChatContainer` — a side panel beside the page on desktop, a bottom sheet on a phone — so the
  assistant is on every route. A link to a page with a setup step goes to its section
  (`/settings/ai`), not to `/settings`.
- Lists load once and pass entities down; a row is presentational and never refetches what its
  parent already holds (the old per-row `*ViewContainer` loaders made every list O(N²) and
  reloaded it after each value refresh). A record with sub-records gets a detail route
  (`/assets/:id`) instead of dialogs opened from dialogs; its container loads the entity once and
  mounts each form dialog per use (`{form && <XFormContainer open … />}`) so it starts from the
  row it was given.
- Every page renders in `common/PageShell` (one h1, header actions, max width). Its
  `primaryAction` is a header button on desktop and a FAB on a phone; no page positions its own
  FAB or fixed AppBar, and none has a Back button — the nav is always there.
- `App.tsx` startup order matters (see `src/data/sync/CLAUDE.md`): pull → SIP/EMI conversion
  (inside `withoutScheduling`) → value scripts, unawaited. Value-script failures surface through
  `src/data/assetValueEvents.ts` → `shell/AssetValueFailureReporter`.
- Providers: `CurrencyProvider` (`useCurrency()` → `converter`, base currency, currency list;
  re-reads on `emitDatabaseReplaced`) and `NotificationProvider` (`useNotification().notify`).

## Container conventions

- Services are plain classes, created per container with `useMemo(() => new XService(), [])`;
  each service `new`s its own repositories. There is no DI container — don't add one.
- Domain code may import `@/data` **only** from `src/domain/services/` (repositories,
  `withTransaction`) and the few orchestrators that already do (`ScheduleProcessor`, chat agents,
  memory curator). Entities, validation and `src/domain/import/` stay pure.
- Use the shared hooks in `utils/` rather than hand-rolled `useEffect` loading:
  - `useLoaded(load, initial, subject)` — read-only data; reloads on `load` change and after a
    sync pull/restore; failures go to a notification. Wrap `load` in `useCallback`.
  - `useDraft(open, initial)` — a dialog's editable copy; resets on open, adopts a reloaded
    `initial` only while the draft is untouched (so a pull never clobbers typing).
  - `useSave(onSaved, subject)` — the only way a form writes: double-submit guard, closes only
    on success, keeps entries and notifies on failure. Render inside `FormDialog`.
  - `useSavedDraft(load, initial, subject, same?)` — a settings form: the saved value
    (via `useLoaded`) plus a draft that follows a reload only while unedited. Save, then
    `reloadAndReset()` to show what was stored. Settings containers reach services, not
    `@/data` (`AiProviderService` wraps `src/data/llm/state`).
  - `useLoaded` also returns `loading`, true until the first load settles: render
    `common/CardSkeletons` (not the empty state) while it is.
  - `useConfirmDelete()` — every delete is confirmed. The container wraps the callback it hands
    the view (`id => confirmDelete(title, message, () => remove(id))`) and renders the dialog;
    a schedule delete says that it removes the generated history too.
- Look: `theme/AppThemeProvider.tsx` (follows the OS colour scheme; no in-app toggle, since a
  Settings preference must sync). Never hard-code a colour or use a numbered shade other than
  `grey.*` — `primary.50` is not a palette key and renders nothing; tint with
  `alpha(theme.palette.X.main, n)` and use `action.hover`/`divider` for neutral fills, so both
  modes work. Charts take `chartColors(theme)` and no `width`, so they fill their container.
  Shared pieces live in `components/common/` (`EmptyState`, `UnratedCurrencyAlert`, `StatRow`).
- Amount inputs use `components/dialogs/AmountField`; dates render with `UIUtils.formatDate`
  (UTC) and date inputs round-trip through `UIUtils.formatDateForInput` / `parseUtcDay`.
  `formatMoney` (`src/domain/utils/MoneyFormat.ts`) is the one place an amount becomes a string.
