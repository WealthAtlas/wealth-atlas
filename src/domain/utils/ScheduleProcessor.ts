import { withTransaction } from '@/data/database';

/**
 * For each schedule entry, persists all pending occurrences then advances lastGeneratedDate,
 * in one transaction per schedule: rows without the stamp would be generated again.
 * Used by SIP and EMI auto-generation on startup.
 */
export async function processSchedules<TSchedule, TOccurrence extends { date: Date }>(
  entries: { schedule: TSchedule; occurrences: TOccurrence[] }[],
  persistOccurrence: (occurrence: TOccurrence) => Promise<unknown>,
  updateSchedule: (schedule: TSchedule, lastGeneratedDate: Date) => Promise<unknown>
): Promise<void> {
  for (const { schedule, occurrences } of entries) {
    if (occurrences.length === 0) continue;
    await withTransaction(async () => {
      for (const occurrence of occurrences) {
        await persistOccurrence(occurrence);
      }
      await updateSchedule(schedule, occurrences[occurrences.length - 1].date);
    });
  }
}
