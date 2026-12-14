import { BridgeClient, BridgeConfig, BridgeStatus } from './BridgeClient';
import { BridgeService } from './BridgeService';

export type { BridgeConfig, BridgeStatus };

/** Wires the bridge socket to what it may do, and exposes it to Settings. */
export class BridgeConnectionService {
  public start(): void {
    const bridge = new BridgeService(() => BridgeClient.getConfig().allowScripts === true);
    BridgeClient.start((method, params) => bridge.handle(method, params));
  }

  public getConfig(): BridgeConfig {
    return BridgeClient.getConfig();
  }

  public configure(config: BridgeConfig): void {
    BridgeClient.configure(config);
  }

  public getStatus(): BridgeStatus {
    return BridgeClient.getStatus();
  }

  public onStatus(listener: (status: BridgeStatus) => void): () => void {
    return BridgeClient.onStatus(listener);
  }
}
