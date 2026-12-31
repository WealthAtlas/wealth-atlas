import {
  forgetRunner,
  isKeyRefused,
  prepareForKey,
  runnerMode,
  saveRunner,
} from '@/platform/Runner';
import { forgetScriptRuns } from '@/platform/ScriptExecutor';
import { useNotification } from '@/ui/NotificationContext';
import { useState } from 'react';
import { RunnerSettingsView } from './RunnerSettingsView';

const read = () => ({ mode: runnerMode(), refused: isKeyRefused() });

export function RunnerSettingsContainer() {
  const { notify } = useNotification();
  const [state, setState] = useState(read);
  const [busy, setBusy] = useState(false);

  const change = async (work: () => Promise<void> | void, done: string) => {
    setBusy(true);
    try {
      await work();
      // Scripts now run in another place, so an earlier failure says nothing.
      forgetScriptRuns();
      setState(read());
      notify(done, 'success');
    } catch (error) {
      notify(`Not saved: ${(error as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <RunnerSettingsView
      {...state}
      busy={busy}
      onPrepare={prepareForKey}
      onSave={key => void change(() => saveRunner(key), 'The runner is on')}
      onRemove={() => void change(forgetRunner, 'The runner is off')}
    />
  );
}
