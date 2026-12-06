import { withTransaction } from './database';

/**
 * For each schedule entry, persists all pending occurrences then advances lastGeneratedDate,
 * in one transaction per schedule: rows without the stamp would be generated again.
 * Used by SIP and EMI auto-generation on startup.
 *
 * The occurrences were computed from a read made before the transaction, so another tab starting
 * at the same time may have generated them already. `loadStored` re-reads the schedule inside the
 * transaction (as the entity, so dates compare truncated like `schedule`'s); a deleted row, or one
 * whose `lastGeneratedDate` moved, is skipped, and the stamp is written onto the stored copy so a
 * concurrent edit is not overwritten.
 */
export async function processSchedules<
  TSchedule extends { lastGeneratedDate?: Date },
  TOccurrence extends { date: Date },
>(
  entries: { schedule: TSchedule; occurrences: TOccurrence[] }[],
  loadStored: (schedule: TSchedule) => Promise<TSchedule | undefined>,
  persistOccurrence: (occurrence: TOccurrence) => Promise<unknown>,
  updateSchedule: (schedule: TSchedule, lastGeneratedDate: Date) => Promise<unknown>
): Promise<void> {
  for (const { schedule, occurrences } of entries) {
    if (occurrences.length === 0) continue;
    await withTransaction(async () => {
      const stored = await loadStored(schedule);
      if (!stored || stored.lastGeneratedDate?.getTime() !== schedule.lastGeneratedDate?.getTime())
        return;
      for (const occurrence of occurrences) {
        await persistOccurrence(occurrence);
      }
      await updateSchedule(stored, occurrences[occurrences.length - 1].date);
    });
  }
}
