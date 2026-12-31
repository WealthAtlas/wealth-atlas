import { createEvent } from '@/shared/createEvent';
import { Logger } from '@/shared/Logger';
import {
  backupError,
  changeMark,
  recordFailed,
  recordSaved,
  savedAt,
  savedMark,
} from './BackupMarks';
import { BackupService, type BackupData } from './BackupService';
import { db } from './database';
import { hasRunnerKey, lastStored, store } from './Runner';
import { TABLE_NAMES, type TableName } from './tables';

/** A dev server has its own: its made-up data must never be the copy the live app is offered. */
const PLACE = import.meta.env.DEV ? 'wealth-atlas-dev' : 'wealth-atlas';
/** Stock Baskets is at the same origin: another name than there. */
const LOCK = 'wealth-atlas backup';
const LOOK = 30_000;
const DAY = 86_400_000;
/** What a browser fills in by itself; everything else is the user's. */
const NOT_RECORDS: TableName[] = ['settings', 'currencyRates'];
const RECORDS = TABLE_NAMES.filter(name => !NOT_RECORDS.includes(name));

export interface AutoBackupState {
  /** This browser has the runner's key, so copies are made. */
  on: boolean;
  /** There is nothing of the user in this browser. */
  empty: boolean;
  savedAt?: string;
  error?: string;
}

const looked = createEvent('auto-backup');

/** One at a time, between tabs too: the tab that comes second finds that nothing is due. */
function exclusively<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  return locks ? (locks.request(LOCK, fn) as Promise<T>) : fn();
}

async function isEmpty(): Promise<boolean> {
  const counts = await Promise.all(RECORDS.map(name => db.table(name).count()));
  return counts.every(count => count === 0);
}

/** Plain files on the disk, so without the secrets. The same content as an exported file. Undefined without records. */
async function copy(): Promise<BackupData | undefined> {
  const file = JSON.parse(await BackupService.exportData({ withoutSecrets: true })) as BackupData;
  return RECORDS.some(name => file.data[name]?.length) ? file : undefined;
}

/** An empty database is never written: it would become the last copy. */
async function write(): Promise<void> {
  try {
    const mark = changeMark();
    const file = await copy();
    if (!file) return;
    const start = performance.now();
    const { at } = await store(PLACE, file);
    Logger.info(`Backed up to the Mac in ${Math.round(performance.now() - start)} ms`);
    recordSaved(mark, at);
  } catch (error) {
    recordFailed(error instanceof Error ? error.message : String(error));
    throw error;
  }
}

/** What is about to be replaced. Under its own name, or the automatic copies of the same day would push it out. */
async function writeReplaced(): Promise<void> {
  const file = await copy();
  if (file) await store(`${PLACE}/replaced`, file);
}

function isDue(): boolean {
  const last = savedAt();
  return (
    !last ||
    Boolean(backupError()) ||
    changeMark() !== savedMark() ||
    Math.abs(Date.now() - Date.parse(last)) > DAY
  );
}

/**
 * Copies of the whole database on the Mac's disk, through the wealth-runner: within a minute of a change and once a day,
 * while the app is open in a browser that has the runner's key. The runner keeps the last 10, and the last of each of 30 days.
 */
export class AutoBackupService {
  private static started = false;

  /** After the first pull, or an empty browser would be offered a copy that sync is about to replace. */
  static start(): void {
    if (AutoBackupService.started) return;
    AutoBackupService.started = true;
    const look = () =>
      AutoBackupService.saveIfDue()
        .catch(error => Logger.warn('The backup to the Mac failed:', error))
        .finally(() => looked.emit());
    void look();
    setInterval(() => void look(), LOOK);
  }

  /** Every half minute once started, and after a save. */
  static readonly onLooked = looked.on;

  static async state(): Promise<AutoBackupState | undefined> {
    if (!AutoBackupService.started) return undefined;
    return {
      on: hasRunnerKey(),
      empty: await isEmpty(),
      savedAt: savedAt(),
      error: backupError(),
    };
  }

  static async saveIfDue(): Promise<void> {
    if (!hasRunnerKey()) return;
    await exclusively(async () => {
      if (isDue()) await write();
    });
  }

  static async save(): Promise<void> {
    await exclusively(write);
    looked.emit();
  }

  /** Before the cloud's copy takes the place of what is here. Does nothing in a browser without the key. */
  static async saveBeforeReplacing(): Promise<void> {
    if (hasRunnerKey()) await exclusively(writeReplaced);
  }

  /** When the last copy was made; undefined when there is none. */
  static async lastAt(): Promise<string | undefined> {
    return (await lastStored(PLACE))?.at;
  }

  /**
   * Puts the copy of `at` in the place of everything. What is here is saved first, and when that fails nothing is restored.
   * `at` is what the user agreed to: another tab may have saved a newer one since.
   */
  static async restore(at: string): Promise<void> {
    await exclusively(async () => {
      const last = await lastStored(PLACE);
      if (last?.at !== at) throw new Error('There is a newer copy now. Look again, then restore');
      const mark = changeMark();
      await writeReplaced();
      await BackupService.importData(JSON.stringify(last.value), () => {
        if (changeMark() !== mark) throw new Error('Something changed meanwhile. Try again');
      });
    });
  }
}
