import { SettingsRepository } from '@/platform/SettingsRepository';
import { withTransaction } from '@/platform/database';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { assetClassesOf, IAssetClass, ICategoryTarget } from '@/shared/Settings';
import { AllocationDrift, computeAllocationDrift } from './AllocationDrift';
import { summariseIssues } from '@/shared/ValidationIssue';
import { validateAssetClasses } from './EntityValidators';
import { AssetService } from './AssetService';

/**
 * The user's asset classes, the share intended for each, and how far the portfolio has drifted.
 *
 * Owns a piece of the settings singleton rather than a table of its own: the shares are only
 * meaningful as a set, so they are read and written whole. A list that breaks a rule is refused,
 * not corrected: targets adding up to 130% would make every drift figure wrong.
 */
export class AllocationPolicyService {
  private readonly settingsRepository: SettingsRepository;
  private readonly assetService: AssetService;

  constructor() {
    this.settingsRepository = new SettingsRepository();
    this.assetService = new AssetService();
  }

  public async getAssetClasses(): Promise<IAssetClass[]> {
    return assetClassesOf(await this.settingsRepository.get());
  }

  /** The classes that have a target. Empty until the user sets one, which is a state, not a failure. */
  public async getTargetAllocation(): Promise<ICategoryTarget[]> {
    return (await this.getAssetClasses()).filter(
      (entry): entry is ICategoryTarget => entry.targetPercent !== undefined
    );
  }

  /** The class of every asset, one entry per asset: what `validateAssetClasses` checks against. */
  public async getClassesInUse(): Promise<string[]> {
    return (await this.assetService.getAssets()).map(asset => asset.assetClass);
  }

  /** Replaces the whole list: changing one class's share changes what every other share means. */
  public async saveAssetClasses(classes: IAssetClass[]): Promise<void> {
    await withTransaction(async () => {
      const issues = validateAssetClasses(classes, await this.getClassesInUse());
      if (issues.length > 0) throw new Error(summariseIssues(issues));
      await this.settingsRepository.patch({
        // Field by field: the bridge passes on whatever it was sent.
        targetAllocation: classes.map(({ category, targetPercent, bandPercent }) => ({
          category,
          ...(targetPercent !== undefined && { targetPercent }),
          ...(bandPercent !== undefined && { bandPercent }),
        })),
      });
    });
  }

  /**
   * Drift against the stored policy, or undefined when none is set. Undefined
   * rather than an all-zero report: "you are on target" and "you never said what
   * the target was" are different answers, and only one of them permits acting.
   */
  public async getDrift(converter: CurrencyConverter): Promise<AllocationDrift | undefined> {
    const targets = await this.getTargetAllocation();
    if (targets.length === 0) return undefined;

    return computeAllocationDrift(await this.assetService.getAssets(), targets, converter);
  }
}
