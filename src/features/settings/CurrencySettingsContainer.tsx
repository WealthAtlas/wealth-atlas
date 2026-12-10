import { useCurrency } from '@/ui/CurrencyContext';
import { useNotification } from '@/ui/NotificationContext';
import { CurrencySettingsView } from './CurrencySettingsView';
import { Currency } from '@/shared/Currency';
import { parseCurrencyConfig, serializeCurrencyConfig } from '@/shared/CurrencyConfig';
import { CurrencyService } from '@/platform/CurrencyService';
import { Logger } from '@/shared/Logger';
import { useCallback, useMemo, useState } from 'react';
import { useSavedDraft } from '@/ui/useSavedDraft';
import { useLoaded } from '@/ui/useLoaded';
import { DashboardService } from '@/features/dashboard';

export function CurrencySettingsContainer() {
  const { baseCurrency, converter, currencies, reload } = useCurrency();
  const rateCurrency = converter.getRateCurrency();
  const { notify } = useNotification();
  const currencyService = useMemo(() => new CurrencyService(), []);
  const dashboardService = useMemo(() => new DashboardService(), []);

  // Rebuilt from the currency context, which reloads after a save or a sync
  // pull; the editor adopts it only while it holds no unsaved edits.
  const { draft, setDraft, isDirty, revert } = useSavedDraft(
    useCallback(
      async () =>
        serializeCurrencyConfig(currencies, await currencyService.getRates(), rateCurrency),
      [currencyService, currencies, rateCurrency]
    ),
    '',
    'currency settings'
  );
  const [isSaving, setIsSaving] = useState(false);
  // A pull or a bridge write reloads it on its own; a save here reloads it with the context.
  const [missingRateYears, reloadMissingRateYears] = useLoaded(
    useCallback(
      async () => currencyService.getMissingRateYears(await dashboardService.getFirstUseYears()),
      [currencyService, dashboardService]
    ),
    {},
    'missing yearly rates'
  );
  const reloadAll = useCallback(async () => {
    await Promise.all([reload(), reloadMissingRateYears()]);
  }, [reload, reloadMissingRateYears]);

  // Parsed on every keystroke so problems are visible before saving, rather
  // than only after the user commits.
  const parsed = useMemo(() => parseCurrencyConfig(draft, rateCurrency), [draft, rateCurrency]);

  const handleSaveConfig = useCallback(async () => {
    if (!parsed.config) return;

    setIsSaving(true);
    try {
      await currencyService.saveConfig(parsed.config);
      await reloadAll();
      notify('Currencies and rates saved', 'success');
    } catch (error) {
      Logger.error('Failed to save currency settings:', error);
      notify('Could not save currencies and rates', 'error');
    } finally {
      setIsSaving(false);
    }
  }, [parsed.config, currencyService, reloadAll, notify]);

  const handleUseLiveRates = useCallback(async () => {
    setIsSaving(true);
    try {
      const failed = await currencyService.useLiveRates();
      await reloadAll();
      if (failed.length === 0) notify('Rates now refresh daily from the ECB', 'success');
      else
        notify(
          `Could not fetch a live rate for ${failed.join(', ')}; their old rate stays in use`,
          'warning'
        );
    } catch (error) {
      Logger.error('Failed to switch to live rates:', error);
      notify('Could not switch to live rates', 'error');
    } finally {
      setIsSaving(false);
    }
  }, [currencyService, reloadAll, notify]);

  const handlePrimaryCurrencyChange = useCallback(
    async (currency: Currency) => {
      setIsSaving(true);
      try {
        await currencyService.setPrimaryCurrency(currency);
        await reloadAll();
      } catch (error) {
        Logger.error('Failed to change primary currency:', error);
        notify('Could not change the primary currency', 'error');
      } finally {
        setIsSaving(false);
      }
    },
    [currencyService, reloadAll, notify]
  );

  return (
    <CurrencySettingsView
      primaryCurrency={baseCurrency}
      rateCurrency={rateCurrency}
      currencies={currencies}
      missingRateYears={missingRateYears}
      config={draft}
      configIssues={isDirty ? parsed.issues : []}
      isDirty={isDirty}
      isSaving={isSaving}
      onPrimaryCurrencyChange={handlePrimaryCurrencyChange}
      onConfigChange={setDraft}
      onSaveConfig={handleSaveConfig}
      onRevertConfig={revert}
      onUseLiveRates={handleUseLiveRates}
    />
  );
}
