import { useCurrency } from '@/ui/CurrencyContext';
import { useNotification } from '@/ui/NotificationContext';
import { CurrencySettingsView } from './CurrencySettingsView';
import { Currency } from '@/shared/Currency';
import { parseCurrencyConfig, serializeCurrencyConfig } from '@/shared/CurrencyConfig';
import { CurrencyService } from '@/platform/CurrencyService';
import { Logger } from '@/shared/Logger';
import { useCallback, useMemo, useState } from 'react';
import { useSavedDraft } from '@/ui/useSavedDraft';

export function CurrencySettingsContainer() {
  const { baseCurrency, currencies, reload } = useCurrency();
  const { notify } = useNotification();
  const currencyService = useMemo(() => new CurrencyService(), []);

  // Rebuilt from the currency context, which reloads after a save or a sync
  // pull; the editor adopts it only while it holds no unsaved edits.
  const { draft, setDraft, isDirty, revert } = useSavedDraft(
    useCallback(
      async () =>
        serializeCurrencyConfig(currencies, await currencyService.getRates(), baseCurrency),
      [currencyService, currencies, baseCurrency]
    ),
    '',
    'currency settings'
  );
  const [isSaving, setIsSaving] = useState(false);

  // Parsed on every keystroke so problems are visible before saving, rather
  // than only after the user commits.
  const parsed = useMemo(() => parseCurrencyConfig(draft, baseCurrency), [draft, baseCurrency]);

  const handleSaveConfig = useCallback(async () => {
    if (!parsed.config) return;

    setIsSaving(true);
    try {
      await currencyService.saveConfig(parsed.config);
      await reload();
      notify('Currencies and rates saved', 'success');
    } catch (error) {
      Logger.error('Failed to save currency settings:', error);
      notify('Could not save currencies and rates', 'error');
    } finally {
      setIsSaving(false);
    }
  }, [parsed.config, currencyService, reload, notify]);

  const handleUseLiveRates = useCallback(async () => {
    setIsSaving(true);
    try {
      const failed = await currencyService.useLiveRates();
      await reload();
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
  }, [currencyService, reload, notify]);

  const handleBaseCurrencyChange = useCallback(
    async (currency: Currency) => {
      setIsSaving(true);
      try {
        await currencyService.setBaseCurrency(currency);
        await reload();
        notify(`Base currency is now ${currency}. Re-enter your rates.`, 'info');
      } catch (error) {
        Logger.error('Failed to change base currency:', error);
        notify('Could not change the base currency', 'error');
      } finally {
        setIsSaving(false);
      }
    },
    [currencyService, reload, notify]
  );

  return (
    <CurrencySettingsView
      baseCurrency={baseCurrency}
      currencies={currencies}
      config={draft}
      configIssues={isDirty ? parsed.issues : []}
      isDirty={isDirty}
      isSaving={isSaving}
      onBaseCurrencyChange={handleBaseCurrencyChange}
      onConfigChange={setDraft}
      onSaveConfig={handleSaveConfig}
      onRevertConfig={revert}
      onUseLiveRates={handleUseLiveRates}
    />
  );
}
