import { useNotification } from '@/app/components/providers/NotificationContext';
import { NewsProviderSettingsView } from '@/app/components/views/NewsProviderSettingsView';
import { useSavedDraft } from '@/app/utils/useSavedDraft';
import { NewsService } from '@/domain/services/NewsService';
import { Logger } from '@/domain/utils/Logger';
import { useCallback, useMemo, useState } from 'react';

export function NewsProviderSettingsContainer() {
  const { notify } = useNotification();
  const service = useMemo(() => new NewsService(), []);

  const { draft, setDraft, isDirty, reloadAndReset } = useSavedDraft(
    useCallback(async () => (await service.getSettings()).apiKey ?? '', [service]),
    '',
    'news settings'
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | undefined>();

  const onSave = useCallback(async () => {
    setIsSaving(true);
    setTestResult(undefined);
    try {
      await service.saveSettings({ apiKey: draft });
      await reloadAndReset();
      notify(draft.trim() === '' ? 'Market news turned off' : 'News key saved', 'success');
    } catch (error) {
      Logger.error('Failed to save news provider settings:', error);
      notify('Could not save the news key', 'error');
    } finally {
      setIsSaving(false);
    }
  }, [service, draft, reloadAndReset, notify]);

  const onTest = useCallback(async () => {
    setIsTesting(true);
    setTestResult(undefined);
    try {
      setTestResult({ ok: true, message: await service.testConnection(draft) });
    } catch (error) {
      // Shown inline rather than as a toast: the user is about to act on it.
      setTestResult({
        ok: false,
        message: error instanceof Error ? error.message : 'The key could not be verified',
      });
    } finally {
      setIsTesting(false);
    }
  }, [service, draft]);

  return (
    <NewsProviderSettingsView
      apiKey={draft}
      isDirty={isDirty}
      isSaving={isSaving}
      isTesting={isTesting}
      testResult={testResult}
      onApiKeyChange={setDraft}
      onSave={onSave}
      onTest={onTest}
    />
  );
}
