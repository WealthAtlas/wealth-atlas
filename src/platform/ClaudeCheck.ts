import { createEvent } from '@/shared/createEvent';
import { IInsight, InsightSubject } from '@/shared/Insight';
import { Logger } from '@/shared/Logger';
import { answerTo, ask, Question } from './Claude';
import { withTransaction } from './database';
import { InsightService } from './InsightService';

/** One question that a feature has on its items: what it asks, and what it makes of the answer. */
export interface CheckSpec<T> {
  subject: Exclude<InsightSubject, 'portfolio'>;
  /** Of a second question on the same kind of item: it is waited for by itself. */
  topic?: string;
  load: (id: number) => Promise<T | undefined>;
  /** What the question named. When it is another one by the time of the answer, nothing is saved. */
  stamp: (item: T) => string;
  question: (item: T, now: Date) => Question;
  /** `item`: as it is stored when the answer came. */
  toInsight: (answer: Record<string, unknown>, id: number, now: Date, item: T) => IInsight;
}

/** A question the runner is still answering. */
interface Pending {
  job: string;
  stamp: string;
}

export interface CheckState {
  asking: ReadonlySet<number>;
  /** Why the last check of an item failed, until the next one. */
  failures: ReadonlyMap<number, string>;
}

/** Asks, waits and saves. One per question for the whole page: a check goes on while the user looks at another screen. */
export class ClaudeCheck<T extends { id?: number }> {
  private state: CheckState = { asking: new Set(), failures: new Map() };
  private readonly changed;
  private readonly insightService = new InsightService();
  /** What is waited for, by the item's id: a reload goes on with it. This browser only. */
  private readonly key: string;

  constructor(private readonly spec: CheckSpec<T>) {
    const name = [spec.subject, ...(spec.topic ? [spec.topic] : [])].join('.');
    this.key = `claudeChecks.${name}`;
    this.changed = createEvent(`claude-check-${name}`);
  }

  public getState(): CheckState {
    return this.state;
  }

  public onChange(listener: () => void): () => void {
    return this.changed.on(listener);
  }

  /** Resolves once the answer is saved; throws why it was not. */
  public async check(item: T): Promise<void> {
    const { id } = item;
    if (id === undefined || this.state.asking.has(id)) return;
    const stamp = this.spec.stamp(item);
    await this.track(id, async () => {
      // Asked in another tab, or before a reload: wait for that one.
      const before = this.pending()[id];
      if (before?.stamp === stamp) return this.finish(id, before);
      const job = await ask(this.spec.question(item, new Date()));
      this.savePending({ ...this.pending(), [id]: { job, stamp } });
      await this.finish(id, { job, stamp });
    });
  }

  /** At startup: goes on with what an earlier load of the page asked. Never throws. */
  public async resume(): Promise<void> {
    await Promise.all(
      Object.entries(this.pending()).map(([id, value]) =>
        this.track(Number(id), () => this.finish(Number(id), value)).catch(
          () => undefined // logged and shown by `track`
        )
      )
    );
  }

  private async track(id: number, work: () => Promise<void>): Promise<void> {
    this.update(id, true);
    const start = performance.now();
    try {
      await work();
      const seconds = Math.round((performance.now() - start) / 1000);
      Logger.info(`Claude checked ${this.spec.subject} ${id} in ${seconds} s`);
      this.update(id, false);
    } catch (error) {
      Logger.warn(`Claude's check of ${this.spec.subject} ${id} failed:`, error);
      this.update(id, false, error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  private async finish(id: number, { job, stamp }: Pending): Promise<void> {
    let isOurs = false;
    const answer = await answerTo(job).finally(() => {
      isOurs = this.clearPending(id, job);
    });
    // Another tab waited for the same answer and saves it, or asked again since.
    if (!isOurs) return;
    await withTransaction(async () => {
      // Minutes passed: the item may be gone, or a pull may have put another under this id.
      const item = await this.spec.load(id);
      if (!item || this.spec.stamp(item) !== stamp)
        throw new Error(`The ${this.spec.subject} was changed or deleted meanwhile`);
      await this.insightService.save(this.spec.toInsight(answer, id, new Date(), item));
    });
  }

  private update(id: number, isAsking: boolean, failure?: string): void {
    const asking = new Set(this.state.asking);
    const failures = new Map(this.state.failures);
    if (isAsking) asking.add(id);
    else asking.delete(id);
    if (failure) failures.set(id, failure);
    else failures.delete(id);
    this.state = { asking, failures };
    this.changed.emit();
  }

  private pending(): Record<string, Pending> {
    try {
      return (JSON.parse(localStorage.getItem(this.key) ?? '{}') as Record<string, Pending>) ?? {};
    } catch {
      return {};
    }
  }

  private savePending(all: Record<string, Pending>): void {
    localStorage.setItem(this.key, JSON.stringify(all));
  }

  /** False when it was no longer waited for. */
  private clearPending(id: number, job: string): boolean {
    const all = this.pending();
    if (all[id]?.job !== job) return false;
    delete all[id];
    this.savePending(all);
    return true;
  }
}
