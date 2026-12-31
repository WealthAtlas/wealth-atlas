import { answerTo, ask } from '@/platform/Claude';
import { withTransaction } from '@/platform/database';
import { InsightService } from '@/platform/InsightService';
import { createEvent } from '@/shared/createEvent';
import { Logger } from '@/shared/Logger';
import { Asset } from './Asset';
import { AssetRepository } from './AssetRepository';
import { holdingQuestion, toInsight } from './HoldingCheck';

/** Questions the runner is still answering, by asset id: a reload goes on waiting for them. This browser only. */
const PENDING = 'holdingChecks.pending';
interface Pending {
  job: string;
  isin: string;
}

function pending(): Record<string, Pending> {
  try {
    return (JSON.parse(localStorage.getItem(PENDING) ?? '{}') as Record<string, Pending>) ?? {};
  } catch {
    return {};
  }
}

function setPending(id: number, value: Pending): void {
  const all = { ...pending(), [id]: value };
  localStorage.setItem(PENDING, JSON.stringify(all));
}

function clearPending(id: number, job: string): void {
  const all = pending();
  if (all[id]?.job !== job) return; // another tab asked since
  delete all[id];
  localStorage.setItem(PENDING, JSON.stringify(all));
}

export interface HoldingCheckState {
  asking: ReadonlySet<number>;
  /** Why the last check of an asset failed, until the next one. */
  failures: ReadonlyMap<number, string>;
}

// Of the whole page: a check goes on while the user looks at another screen.
let state: HoldingCheckState = { asking: new Set(), failures: new Map() };
const changed = createEvent('holding-check');
export const onHoldingCheckChanged = changed.on;

function update(id: number, isAsking: boolean, failure?: string): void {
  const asking = new Set(state.asking);
  const failures = new Map(state.failures);
  if (isAsking) asking.add(id);
  else asking.delete(id);
  if (failure) failures.set(id, failure);
  else failures.delete(id);
  state = { asking, failures };
  changed.emit();
}

export class HoldingCheckService {
  private readonly assetRepository = new AssetRepository();
  private readonly insightService = new InsightService();

  public getState(): HoldingCheckState {
    return state;
  }

  /** Resolves once the answer is saved; throws why it was not. */
  public async check(asset: Asset): Promise<void> {
    const { id, isin } = asset;
    if (id === undefined || !isin || state.asking.has(id)) return;
    await this.track(id, async () => {
      // Asked in another tab, or before a reload: wait for that one.
      const before = pending()[id];
      if (before?.isin === isin) return this.finish(id, before);
      const job = await ask(holdingQuestion(asset, new Date()));
      setPending(id, { job, isin });
      await this.finish(id, { job, isin });
    });
  }

  /** At startup: goes on with what an earlier load of the page asked. Never throws. */
  public async resume(): Promise<void> {
    await Promise.all(
      Object.entries(pending()).map(([id, value]) =>
        this.track(Number(id), () => this.finish(Number(id), value)).catch(error =>
          Logger.warn('A holding check was not finished:', error)
        )
      )
    );
  }

  private async track(id: number, work: () => Promise<void>): Promise<void> {
    update(id, true);
    try {
      await work();
      update(id, false);
    } catch (error) {
      update(id, false, error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  private async finish(id: number, { job, isin }: Pending): Promise<void> {
    const answer = await answerTo(job).finally(() => clearPending(id, job));
    const insight = toInsight(answer, id, new Date());
    await withTransaction(async () => {
      // Minutes passed: the asset may be gone, or a pull may have put another under this id.
      const asset = await this.assetRepository.getById(id);
      if (asset?.isin !== isin) throw new Error('The asset was changed or deleted meanwhile');
      await this.insightService.save(insight);
    });
  }
}
