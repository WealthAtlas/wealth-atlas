import { ClaudeSettingsView } from './ClaudeSettingsView';
import { BridgeConfig, BridgeConnectionService } from '@/features/bridge';
import { useEffect, useMemo, useState } from 'react';

export function ClaudeSettingsContainer() {
  const service = useMemo(() => new BridgeConnectionService(), []);
  const [config, setConfig] = useState(() => service.getConfig());
  const [status, setStatus] = useState(() => service.getStatus());

  useEffect(() => service.onStatus(setStatus), [service]);

  // A changed code switches the connection off, so a half-typed one is never tried.
  const save = (next: BridgeConfig) => {
    setConfig(next);
    service.configure(next);
  };

  return (
    <ClaudeSettingsView
      enabled={config.enabled}
      token={config.token}
      allowScripts={Boolean(config.allowScripts)}
      status={status}
      onAllowScriptsChange={allowScripts => save({ ...config, allowScripts })}
      onEnabledChange={enabled => save({ ...config, enabled })}
      onTokenChange={token => save({ enabled: false, token })}
    />
  );
}
