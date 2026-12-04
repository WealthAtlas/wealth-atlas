import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { db } from '@/platform/database';
import type { ISIP } from '@/features/wealth/SIP';
import type { IEMI } from '@/features/loan/EMI';
import { AssetService } from '@/features/wealth/AssetService';
import { LoanService } from '@/features/loan/LoanService';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });

// A function cannot be stored, so IndexedDB itself rejects the schedule update.
const unstorable = { broken: () => {} };
const date = new Date('2026-01-01');

describe('editing a schedule', () => {
  it('keeps the generated investments when the SIP update fails', async () => {
    await db.sips.add({ id: 1, assetId: 1 } as ISIP);
    await db.investments.add({ assetId: 1, sipId: 1, date } as never);
    const service = new AssetService();

    await expect(
      service.updateSIP({ id: 1, assetId: 1, ...unstorable } as never)
    ).rejects.toThrow();
    expect(await db.investments.count()).toBe(1);

    await service.updateSIP({ id: 1, assetId: 2, startDate: date } as ISIP);
    expect(await db.investments.count()).toBe(0);
  });

  it('keeps the generated payments when the EMI update fails', async () => {
    await db.emis.add({ id: 1, loanId: 1 } as IEMI);
    await db.payments.add({ loanId: 1, emiId: 1, date } as never);
    const service = new LoanService();

    await expect(service.updateEMI({ id: 1, loanId: 1, ...unstorable } as never)).rejects.toThrow();
    expect(await db.payments.count()).toBe(1);

    await service.updateEMI({ id: 1, loanId: 2, startDate: date } as IEMI);
    expect(await db.payments.count()).toBe(0);
  });
});
