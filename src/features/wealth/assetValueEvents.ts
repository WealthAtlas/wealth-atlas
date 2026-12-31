import { createEvent } from '@/shared/createEvent';

/**
 * "The value scripts have finished running", with what failed: the startup
 * refresh is unawaited, and a failing script must reach the user, not only a log.
 */
export interface AssetValueFailure {
  asset: string;
  message: string;
}

export interface AssetValueRefreshReport {
  /** Assets whose stored value the run actually rewrote. */
  updated: number;
  failures: AssetValueFailure[];
  /** The runner could not run them: no fault of any script. */
  runnerProblem?: string;
}

const refreshed = createEvent<AssetValueRefreshReport>('asset-values-refreshed');

export const onAssetValuesRefreshed = refreshed.on;
export const emitAssetValuesRefreshed = refreshed.emit;
