import {
  AssetValueFailure,
  AssetValueRefreshReport,
  emitAssetValuesRefreshed,
} from './assetValueEvents';
import { withTransaction } from '@/platform/database';
import { InsightRepository } from '@/platform/InsightRepository';
import { emitDatabaseReplaced } from '@/platform/databaseEvents';
import { AutoSyncService } from '@/platform/sync/AutoSyncService';
import { AssetRepository } from './AssetRepository';
import { InvestmentRepository } from './InvestmentRepository';
import { AllocationRepository } from './AllocationRepository';
import { SIPRepository } from './SIPRepository';
import { Asset, IAsset, needsScriptExecution } from './Asset';
import { IInvestment, Investment } from './Investment';
import { ISIP, SIP } from './SIP';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { mapWithConcurrency } from '@/shared/Concurrency';
import { Logger } from '@/shared/Logger';
import { processSchedules } from '@/platform/ScheduleProcessor';
import { planScheduleEdit } from '@/shared/AbstractSchedule';
import { executeValueScript, recentlyFailed } from '@/platform/ScriptExecutor';
import { RunnerError } from '@/platform/Runner';
import { validateAsset } from './EntityValidators';
import { issueFor } from '@/shared/ValidationIssue';

/**
 * Portfolio totals across assets that may each be in a different currency, so
 * every amount converts to the base currency before it is summed.
 */
export interface AssetPortfolioTotals {
  totalValue: number;
  totalInvested: number;
  /** Gifted or inherited, at its value on the day it came; not part of `totalInvested`. */
  totalReceived: number;
  totalProfitLoss: number;
  totalProfitLossPercentage: number;
  currency: Currency;
  /** Currencies with no rate, whose holdings contributed 0 to the figures above. */
  unratedCurrencies: Currency[];
}

export function computeAssetPortfolioTotals(
  assets: Asset[],
  converter: CurrencyConverter
): AssetPortfolioTotals {
  const totalValue = assets.reduce(
    (sum, asset) => sum + converter.toBase(asset.getValue() || 0, asset.currency),
    0
  );
  const totalInvested = assets.reduce(
    (sum, asset) => sum + asset.getTotalInvestedAmount(undefined, false, converter),
    0
  );
  const totalReceived = assets.reduce(
    (sum, asset) => sum + asset.getTotalReceivedAmount(undefined, false, converter),
    0
  );
  const costBasis = totalInvested + totalReceived;
  const totalProfitLoss = totalValue - costBasis;

  return {
    totalValue,
    totalInvested,
    totalReceived,
    totalProfitLoss,
    totalProfitLossPercentage: costBasis > 0 ? (totalProfitLoss / costBasis) * 100 : 0,
    currency: converter.getBaseCurrency(),
    unratedCurrencies: converter.getUnratedCurrencies(assets.map(asset => asset.currency)),
  };
}

/**
 * What one script run did: wrote a value, failed, or was not due one. The three
 * are kept apart because a run skipped by the retry throttle must not be counted
 * as a refresh — that is the difference between "nothing needed doing" and
 * "everything is quietly broken".
 */
interface AssetValueOutcome {
  /** The runner was away, so nothing is known of the script. */
  runnerProblem?: string;
  updated?: boolean;
  failure?: AssetValueFailure;
}

/** What a manual "Test Script" run produced, for the dialog that asked for it. */
export interface ScriptTestOutcome {
  value?: number;
  scriptValueUpdatedAt?: Date;
  error?: string;
}

/** Value scripts in flight at once: modest, since they hit third-party APIs, often the same host. */
const SCRIPT_CONCURRENCY = 6;

/** Stored as the entity reads it, so a form loaded from the entity saves the same row back. */
function trimAccount(asset: IAsset): IAsset {
  return { ...asset, account: asset.account?.trim() || undefined };
}

export class AssetService {
  private readonly assetRepository: AssetRepository;
  private readonly investmentRepository: InvestmentRepository;
  private readonly sipRepository: SIPRepository;
  private readonly allocationRepository: AllocationRepository;
  private readonly insightRepository = new InsightRepository();

  constructor() {
    this.assetRepository = new AssetRepository();
    this.investmentRepository = new InvestmentRepository();
    this.sipRepository = new SIPRepository();
    this.allocationRepository = new AllocationRepository();
  }

  /**
   * `refreshValue: false` skips the value script, for a caller inside a
   * transaction: a network wait there ends the transaction under it.
   */
  public async createAsset(asset: IAsset, { refreshValue = true } = {}): Promise<Asset> {
    const createdAsset = await this.assetRepository
      .create(trimAccount(asset))
      .then(a => this.toAsset(a));
    if (refreshValue) this.announceFailure(await this.updateValue(createdAsset));
    return createdAsset;
  }

  /**
   * A changed script discards the old script's value, so the new one runs now
   * instead of the old price showing for up to a day.
   */
  public async updateAsset(asset: IAsset, { refreshValue = true } = {}): Promise<Asset> {
    const stored =
      asset.id === undefined ? undefined : await this.assetRepository.getById(asset.id);
    const scriptChanged = stored !== undefined && stored.script !== asset.script;

    const updatedAsset = await this.assetRepository
      .update(
        scriptChanged
          ? { ...trimAccount(asset), scriptValue: undefined, scriptValueUpdatedAt: undefined }
          : trimAccount(asset)
      )
      .then(a => this.toAsset(a));
    if (refreshValue) this.announceFailure(await this.updateValue(updatedAsset));
    return updatedAsset;
  }

  /** Replaces the asset's stored year-end values (a year left out is removed). */
  public async setYearEndValues(id: number, yearEndValues: Record<string, number>): Promise<void> {
    const stored = await this.assetRepository.getById(id);
    if (!stored) throw new Error(`Asset ${id} no longer exists`);
    const issue = issueFor(validateAsset({ ...stored, yearEndValues }), 'yearEndValues');
    if (issue) throw new Error(issue);
    // Empty is stored as absent, so clearing nothing over nothing is no change to push.
    const values = Object.keys(yearEndValues).length > 0 ? yearEndValues : undefined;
    await this.assetRepository.updateYearEndValues(id, values);
  }

  public async deleteAsset(id: number): Promise<void> {
    await withTransaction(async () => {
      await this.assetRepository.delete(id);
      await this.investmentRepository.deleteByAssetId(id);
      await this.sipRepository.deleteByAssetId(id);
      await this.allocationRepository.deleteByAssetId(id);
      // With it: on another device a new asset can be given this id.
      await this.insightRepository.deleteBySubject('asset', id);
    });
  }

  /**
   * Drops allocations whose asset no longer exists. `deleteAsset` removes them now; this clears
   * the ones left by older builds, at startup. One a pull or restore brings back mid-session is
   * skipped on read and swept at the next launch.
   */
  public async removeOrphanedAllocations(): Promise<void> {
    await withTransaction(async () => {
      const assetIds = new Set((await this.assetRepository.getAll()).map(asset => asset.id));
      const orphans = (await this.allocationRepository.getAll()).filter(
        allocation => !assetIds.has(allocation.assetId)
      );
      await this.allocationRepository.deleteByIds(orphans.map(allocation => allocation.id!));
    });
  }

  public async getAssetById(id: number): Promise<Asset> {
    const asset = await this.findAssetById(id);
    if (!asset) throw new Error(`Asset ${id} no longer exists`);
    return asset;
  }

  /** Like `getAssetById`, for a reference that may outlive its asset. */
  public async findAssetById(id: number): Promise<Asset | undefined> {
    const asset = await this.assetRepository.getById(id);
    return asset && this.toAsset(asset);
  }

  /** Names by id, from the asset rows alone: no investments or SIPs are loaded. */
  public async getAssetNames(): Promise<Map<number | undefined, string>> {
    return new Map((await this.assetRepository.getAll()).map(asset => [asset.id, asset.name]));
  }

  /** Accounts already named, for the form to suggest: one spelling keeps a group together. */
  public async getAccounts(): Promise<string[]> {
    const rows = await this.assetRepository.getAll();
    return [...new Set(rows.flatMap(row => row.account?.trim() || []))].sort();
  }

  public async getAssets(): Promise<Asset[]> {
    // By name: a stable order between loads.
    const assets = (await this.assetRepository.getAll()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    return Promise.all(
      assets.map(async asset => {
        return this.toAsset(asset);
      })
    );
  }

  public async addInvestment(investment: IInvestment): Promise<Investment> {
    const createdTransaction = await this.investmentRepository.create(investment);
    return new Investment({
      ...createdTransaction,
    });
  }

  public async updateInvestment(investment: IInvestment): Promise<Investment> {
    const updatedTransaction = await this.investmentRepository.update(investment);
    return new Investment({
      ...updatedTransaction,
    });
  }

  public async getInvestmentByAssetId(assetId: number): Promise<Investment[]> {
    return (await this.investmentRepository.getByAssetId(assetId))
      .map(investment => {
        return new Investment({
          ...investment,
        });
      })
      .sort((a, b) => b.date.getTime() - a.date.getTime());
  }

  public async deleteInvestment(id: number): Promise<void> {
    await this.investmentRepository.delete(id);
  }

  public async addSIP(sip: ISIP): Promise<SIP> {
    const createdTransaction = await this.sipRepository.create(sip);
    return new SIP({
      ...createdTransaction,
    });
  }

  /** Applies from the next instalment on: see `planScheduleEdit`. */
  public async updateSIP(sip: ISIP): Promise<SIP> {
    const saved = await withTransaction(async () => {
      const stored = await this.sipRepository.getById(sip.id!);
      if (!stored) throw new Error(`SIP ${sip.id} no longer exists`);
      const { update, add } = planScheduleEdit<ISIP>(new SIP(stored), sip, ['price', 'quantity']);
      if (add) await this.sipRepository.create(add as ISIP);
      return this.sipRepository.update(update);
    });
    return new SIP(saved);
  }

  public async getSIPsByAssetId(assetId: number): Promise<SIP[]> {
    return (await this.sipRepository.getByAssetId(assetId)).map(sip => {
      return new SIP({
        ...sip,
      });
    });
  }

  public async deleteSIP(id: number): Promise<void> {
    await withTransaction(async () => {
      await this.investmentRepository.deleteBySipId(id);
      await this.sipRepository.delete(id);
    });
  }

  /** Toasts a failed run from a save: the user is looking at the script they just wrote. */
  private announceFailure(outcome: AssetValueOutcome): void {
    const { failure, runnerProblem } = outcome;
    if (!failure && !runnerProblem) return;
    emitAssetValuesRefreshed({ updated: 0, failures: failure ? [failure] : [], runnerProblem });
  }

  /**
   * Refreshes one asset's script value. Only the write is suppressed, never the
   * network wait: suppression is process-wide, and a user edit inside it would
   * go unmarked. `updateScriptValue` writes two columns, so an edit made while
   * the script ran is not overwritten. Stamped even when unchanged: the stamp is
   * the freshness gate.
   */
  private async updateValue(asset: IAsset): Promise<AssetValueOutcome> {
    if (asset.id === undefined || !needsScriptExecution(asset)) return {};

    // A failure writes no stamp, so without this a broken script runs every launch.
    if (recentlyFailed(asset.script!)) return {};

    try {
      const newValue = await executeValueScript(asset.script!);
      Logger.info(`Updating script value for ${asset.name} to ${newValue}`);
      await AutoSyncService.withoutScheduling(() =>
        this.assetRepository.updateScriptValue(asset.id!, newValue, new Date())
      );
      return { updated: true };
    } catch (error) {
      Logger.warn(`Failed to update script value for ${asset.name}:`, error);
      if (error instanceof RunnerError) return { runnerProblem: error.message };
      return {
        failure: {
          asset: asset.name,
          message: error instanceof Error ? error.message : String(error),
        },
      };
    }
  }

  /**
   * "Test Script": runs now, bypassing the staleness gate and the failure
   * throttle, and writes the value for an existing asset so the page shows it.
   */
  public async testScript(asset: IAsset): Promise<ScriptTestOutcome> {
    if (!asset.script || asset.script.trim() === '') {
      return { error: 'No script to test. Please enter a script first.' };
    }

    try {
      const value = await executeValueScript(asset.script);
      const scriptValueUpdatedAt = new Date();
      if (asset.id !== undefined) {
        await AutoSyncService.withoutScheduling(() =>
          this.assetRepository.updateScriptValue(asset.id!, value, scriptValueUpdatedAt)
        );
        emitDatabaseReplaced();
      }
      return { value, scriptValueUpdatedAt };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }

  /** Runs every stale value script, a few at a time, and announces what happened. */
  public async updateValues(): Promise<AssetValueRefreshReport> {
    const stale = (await this.assetRepository.getAll()).filter(needsScriptExecution);

    const outcomes = await mapWithConcurrency(
      stale,
      asset => this.updateValue(asset),
      SCRIPT_CONCURRENCY
    );

    const failures: AssetValueFailure[] = [];
    let updated = 0;
    let runnerProblem: string | undefined;
    for (const outcome of outcomes) {
      // `updateValue` swallows its own errors, so a rejection here would be a
      // bug rather than a bad script; count it as neither.
      if (outcome.status !== 'fulfilled') continue;
      runnerProblem ??= outcome.value.runnerProblem;
      if (outcome.value.failure) failures.push(outcome.value.failure);
      else if (outcome.value.updated) updated++;
    }

    // Containers reload on `databaseReplaced`; the report is for the toast.
    if (updated > 0) emitDatabaseReplaced();

    const report = { updated, failures, runnerProblem };
    if (updated > 0 || failures.length > 0 || runnerProblem) emitAssetValuesRefreshed(report);
    return report;
  }

  public async createSIPInvestments(): Promise<void> {
    // A SIP whose asset is gone is skipped.
    const [assets, sips] = await Promise.all([
      this.assetRepository.getAll(),
      this.sipRepository.getAll(),
    ]);
    const assetIds = new Set(assets.map(asset => asset.id));
    const allSips = sips.filter(sip => assetIds.has(sip.assetId)).map(sip => new SIP(sip));
    const entries = allSips.map(sip => ({
      schedule: sip,
      occurrences: sip.getPendingOccurrences(new Date()),
    }));
    await processSchedules(
      entries,
      async sip => {
        const row = await this.sipRepository.getById(sip.id!);
        return row && new SIP(row);
      },
      investment => this.investmentRepository.create(investment),
      (sip, lastGeneratedDate) => this.sipRepository.update({ ...sip, lastGeneratedDate })
    );
  }

  private async toAsset(data: IAsset): Promise<Asset> {
    const [investments, sips] = await Promise.all([
      this.getInvestmentByAssetId(data.id!),
      this.getSIPsByAssetId(data.id!),
    ]);
    return new Asset({ ...data, investments, sips });
  }
}
