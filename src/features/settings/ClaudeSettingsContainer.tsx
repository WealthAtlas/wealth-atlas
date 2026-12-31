import { BridgeConfig, BridgeConnectionService } from '@/features/bridge';
import { claudeSettings, EFFORTS, MODELS, saveClaudeSettings, testClaude } from '@/platform/Claude';
import { hasRunnerKey, isKeyRefused } from '@/platform/Runner';
import { useNotification } from '@/ui/NotificationContext';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AskClaudeSettingsView } from './AskClaudeSettingsView';
import { ClaudeCodeSettingsView } from './ClaudeCodeSettingsView';

export function ClaudeSettingsContainer() {
  return (
    <>
      <AskClaude />
      <ClaudeCode />
    </>
  );
}

function AskClaude() {
  const { notify } = useNotification();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(claudeSettings);
  const [isTesting, setIsTesting] = useState(false);

  const save = (): boolean => {
    try {
      saveClaudeSettings(draft);
      return true;
    } catch (error) {
      notify(`Not saved: ${(error as Error).message}`, 'error');
      return false;
    }
  };

  const onTest = async () => {
    if (!save()) return;
    setIsTesting(true);
    const start = performance.now();
    try {
      await testClaude();
      const seconds = Math.round((performance.now() - start) / 1000);
      notify(`Saved. Claude answered in ${seconds} s`, 'success');
    } catch (error) {
      notify((error as Error).message, 'error');
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <AskClaudeSettingsView
      draft={draft}
      models={MODELS}
      efforts={EFFORTS}
      isReady={hasRunnerKey() && !isKeyRefused()}
      isTesting={isTesting}
      onChange={change => setDraft(current => ({ ...current, ...change }))}
      onSave={() => {
        if (save()) notify('Saved', 'success');
      }}
      onTest={() => void onTest()}
      onSetUpRunner={() => navigate('/settings/runner')}
    />
  );
}

function ClaudeCode() {
  const service = useMemo(() => new BridgeConnectionService(), []);
  const [config, setConfig] = useState(() => service.getConfig());
  const [status, setStatus] = useState(() => service.getStatus());

  useEffect(() => service.onStatus(setStatus), [service]);

  const save = (next: BridgeConfig) => {
    setConfig(next);
    service.configure(next);
  };

  return (
    <ClaudeCodeSettingsView
      allowScripts={Boolean(config.allowScripts)}
      status={status}
      onAllowScriptsChange={allowScripts => save({ ...config, allowScripts })}
      // A new code, or none, takes the permission for scripts back.
      onTurnOn={token => save({ enabled: true, token })}
      onTurnOff={() => save({ enabled: false, token: '' })}
    />
  );
}
