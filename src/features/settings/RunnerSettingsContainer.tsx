import { claudeSettings, EFFORTS, MODELS, saveClaudeSettings, testClaude } from '@/platform/Claude';
import { forgetRunner, prepareForKey, runnerMode, runnerUrl, saveRunner } from '@/platform/Runner';
import { forgetScriptRuns } from '@/platform/ScriptExecutor';
import { useNotification } from '@/ui/NotificationContext';
import { useState } from 'react';
import { RunnerDraft, RunnerSettingsView } from './RunnerSettingsView';

export function RunnerSettingsContainer() {
  const { notify } = useNotification();
  const [draft, setDraft] = useState<RunnerDraft>(() => ({
    url: runnerUrl(),
    key: '',
    ...claudeSettings(),
  }));
  const [mode, setMode] = useState(runnerMode);
  const [busy, setBusy] = useState<'saving' | 'testing'>();

  const attempt = async (what: 'saving' | 'testing', work: () => Promise<void>, done: string) => {
    setBusy(what);
    try {
      await work();
      notify(done, 'success');
    } catch (error) {
      notify((error as Error).message, 'error');
    } finally {
      setBusy(undefined);
    }
  };

  const setRunner = async (change: () => Promise<void> | void) => {
    await change();
    // Scripts now run in another place, so an earlier failure says nothing.
    forgetScriptRuns();
    setMode(runnerMode());
    setDraft(current => ({ ...current, url: runnerUrl(), key: '' }));
  };

  const save = async () => {
    saveClaudeSettings(draft);
    // An empty field is no wish to remove the key that is there.
    if (draft.key.trim()) await setRunner(() => saveRunner(draft.url, draft.key));
    else if (draft.url !== runnerUrl()) {
      throw new Error('Paste the access key too when the address changes');
    }
  };

  return (
    <RunnerSettingsView
      draft={draft}
      mode={mode}
      models={MODELS}
      efforts={EFFORTS}
      busy={busy}
      onChange={change => setDraft(current => ({ ...current, ...change }))}
      onSave={() => void attempt('saving', save, 'Saved')}
      onPrepare={prepareForKey}
      onRemoveKey={() =>
        void attempt('saving', () => setRunner(forgetRunner), 'The access key is removed')
      }
      onTest={() => void attempt('testing', testClaude, 'Claude answered')}
    />
  );
}
