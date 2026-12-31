# App shell

Container conventions and the look are in `src/features/CLAUDE.md`; startup failure handling is in
`containers/shell/CLAUDE.md`.

- `router/navigation.ts` is the one list of destinations (`NAV_ITEMS`); the settings sections are
  `features/settings/settingsSections.ts`, routed as `/settings/:section`. `router/AppRouter.tsx`
  nests every route under `MainContainer`: a sidebar on `md+`, a bottom bar plus a "More" sheet on a
  phone. A link to a page with a setup step goes to its section (`/settings/runner`).
- `App.tsx` startup order matters (`src/platform/sync/CLAUDE.md`): pull, then the SIP/EMI
  conversions inside `withoutScheduling`, then the value scripts, unawaited. Value-script failures
  surface through the wealth feature's `onAssetValuesRefreshed` → `shell/AssetValueFailureReporter`.
  `App` also starts `BridgeConnectionService`, and goes on with Claude's checks that a reload cut off.
- Providers (`src/ui/`): `CurrencyProvider` (`useCurrency()` → `converter`, base currency, currency
  list; re-reads on `emitDatabaseReplaced`) and `NotificationProvider` (`useNotification().notify`).
- The app imports features only through their `index.ts`.
