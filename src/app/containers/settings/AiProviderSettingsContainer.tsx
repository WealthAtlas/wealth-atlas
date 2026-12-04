import { AiProviderSettingsView } from '@/app/components/views/AiProviderSettingsView';
import { useNotification } from '@/app/components/providers/NotificationContext';
import { useSavedDraft } from '@/app/utils/useSavedDraft';
import {
  AiProviderForm,
  AiProviderService,
  isSameAiProviderForm,
} from '@/domain/services/AiProviderService';
import { Logger } from '@/domain/utils/Logger';
import { useCallback, useMemo, useState } from 'react';

/**
 * The provider configuration is a synced row, so it is edited as a draft and
 * committed on Save — the same shape as the currency editor next to it. Writing
 * per keystroke would schedule a snapshot push while the user is still typing
 * their key.
 */
export function AiProviderSettingsContainer() {
  const { notify } = useNotification();
  const service = useMemo(() => new AiProviderService(), []);
  const { draft, setDraft, isDirty, revert, reloadAndReset } = useSavedDraft(
    useCallback(() => service.getForm(), [service]),
    useMemo(() => service.currentForm(), [service]),
    'AI provider settings',
    isSameAiProviderForm
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | undefined>();

  const update = useCallback(
    (changes: Partial<AiProviderForm>) => {
      setDraft(current => ({ ...current, ...changes }));
      setTestResult(undefined);
    },
    [setDraft]
  );

  const commit = useCallback(
    async (write: () => Promise<void>, message: string) => {
      setIsSaving(true);
      try {
        await write();
        // What the fields should show is the stored row with the preset blanks filled back in.
        await reloadAndReset();
        setTestResult(undefined);
        notify(message, 'success');
      } catch (error) {
        Logger.error('Failed to save AI provider settings:', error);
        notify('Could not save the AI provider settings', 'error');
      } finally {
        setIsSaving(false);
      }
    },
    [reloadAndReset, notify]
  );

  const handleTest = useCallback(async () => {
    setIsTesting(true);
    setTestResult(undefined);
    try {
      setTestResult({ ok: true, message: await service.testConnection() });
    } catch (error) {
      Logger.warn('LLM connection test failed:', error);
      setTestResult({ ok: false, message: (error as Error).message });
    } finally {
      setIsTesting(false);
    }
  }, [service]);

  return (
    <AiProviderSettingsView
      presets={service.presets}
      presetId={draft.presetId}
      baseUrl={draft.baseUrl}
      apiKey={draft.apiKey}
      model={draft.model}
      configured={service.isConfigured()}
      needsApiKey={service.needsApiKey(draft.baseUrl)}
      isDirty={isDirty}
      isSaving={isSaving}
      isTesting={isTesting}
      testResult={testResult}
      onPresetChange={presetId => update(service.formForPreset(presetId))}
      onBaseUrlChange={baseUrl => update({ baseUrl })}
      onApiKeyChange={apiKey => update({ apiKey })}
      onModelChange={model => update({ model })}
      onSave={() => commit(() => service.saveForm(draft), 'AI provider saved')}
      onRevert={() => {
        revert();
        setTestResult(undefined);
      }}
      onTest={handleTest}
      onClear={() => commit(() => service.clear(), 'AI provider cleared')}
    />
  );
}
