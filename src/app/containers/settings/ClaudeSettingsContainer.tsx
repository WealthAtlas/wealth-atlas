import { ClaudeSettingsView } from '@/app/components/views/ClaudeSettingsView';
import { BridgeConfig, BridgeConnectionService } from '@/domain/services/BridgeConnectionService';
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
      status={status}
      onEnabledChange={enabled => save({ ...config, enabled })}
      onTokenChange={token => save({ enabled: false, token })}
    />
  );
}
