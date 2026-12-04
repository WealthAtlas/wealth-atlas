import { useCurrency } from '@/app/components/providers/CurrencyContext';
import { useNotification } from '@/app/components/providers/NotificationContext';
import {
  TargetAllocationRow,
  TargetAllocationSettingsView,
} from '@/app/components/views/TargetAllocationSettingsView';
import { useLoaded } from '@/app/utils/useLoaded';
import { useSavedDraft } from '@/app/utils/useSavedDraft';
import { AssetCategory } from '@/domain/entities/assets/AssetCategory';
import { ICategoryTarget } from '@/domain/entities/shared/Settings';
import { AllocationDrift, DriftRow } from '@/domain/market/AllocationDrift';
import { AllocationPolicyService } from '@/domain/services/AllocationPolicyService';
import { Logger } from '@/domain/utils/Logger';
import { validateTargetAllocation } from '@/domain/validation/EntityValidators';
import { useCallback, useMemo, useState } from 'react';

/** One draft row per category, so a category is left out by clearing its field. */
type Draft = Record<string, { targetPercent: string; bandPercent: string }>;

function emptyDraft(): Draft {
  return Object.fromEntries(
    Object.values(AssetCategory).map(category => [category, { targetPercent: '', bandPercent: '' }])
  );
}

function toDraft(targets: ICategoryTarget[]): Draft {
  const draft = emptyDraft();
  targets.forEach(target => {
    draft[target.category] = {
      // A 0% target is deliberate and must survive the round trip, so this
      // checks for undefined rather than falsiness.
      targetPercent: String(target.targetPercent),
      bandPercent: target.bandPercent === undefined ? '' : String(target.bandPercent),
    };
  });
  return draft;
}

function isSameDraft(a: Draft, b: Draft): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

const EMPTY = { targets: [] as ICategoryTarget[], drift: undefined as AllocationDrift | undefined };

/** Empty target means "not part of the policy"; a blank band means "use the default". */
function toTargets(draft: Draft): ICategoryTarget[] {
  return Object.entries(draft)
    .filter(([, fields]) => fields.targetPercent.trim() !== '')
    .map(([category, fields]) => {
      const band = Number(fields.bandPercent);
      return {
        category,
        targetPercent: Number(fields.targetPercent),
        ...(fields.bandPercent.trim() === '' || !Number.isFinite(band)
          ? {}
          : { bandPercent: band }),
      };
    });
}

export function TargetAllocationSettingsContainer() {
  const { converter, baseCurrency } = useCurrency();
  const { notify } = useNotification();
  const service = useMemo(() => new AllocationPolicyService(), []);

  // The saved policy and the drift measured against it load together; the
  // editor works on a draft of the policy alone.
  const [saved, reload] = useLoaded(
    useCallback(async () => {
      const targets = await service.getTargetAllocation();
      return { targets, drift: await service.getDrift(converter) };
    }, [service, converter]),
    EMPTY,
    'target allocation'
  );
  const { draft, setDraft, isDirty, revert, reloadAndReset } = useSavedDraft(
    useCallback(async () => toDraft(await service.getTargetAllocation()), [service]),
    useMemo(() => emptyDraft(), []),
    'target allocation',
    isSameDraft
  );
  const drift = saved.drift;
  const hasSavedPolicy = saved.targets.length > 0;
  const [isSaving, setIsSaving] = useState(false);

  const targets = useMemo(() => toTargets(draft), [draft]);

  // Validated on every keystroke so an over-100 total is visible before saving
  // rather than only after the write is refused.
  const issues = useMemo(
    () => (isDirty ? validateTargetAllocation(targets).map(issue => issue.message) : []),
    [isDirty, targets]
  );

  const totalPercent = useMemo(
    () =>
      Math.round(
        targets.reduce(
          (sum, target) => sum + (Number.isFinite(target.targetPercent) ? target.targetPercent : 0),
          0
        ) * 100
      ) / 100,
    [targets]
  );

  const driftByCategory = useMemo(() => {
    const map = new Map<string, DriftRow>();
    drift?.rows.forEach(row => map.set(row.category, row));
    return map;
  }, [drift]);

  const actualByCategory = useMemo(() => {
    const map = new Map<string, number>();
    drift?.rows.forEach(row => map.set(row.category, row.actualPercent));
    drift?.untargeted.forEach(row => map.set(row.category, row.actualPercent));
    return map;
  }, [drift]);

  const rows: TargetAllocationRow[] = useMemo(
    () =>
      Object.values(AssetCategory).map(category => ({
        category,
        targetPercent: draft[category]?.targetPercent ?? '',
        bandPercent: draft[category]?.bandPercent ?? '',
        actualPercent: actualByCategory.get(category),
        drift: driftByCategory.get(category),
      })),
    [draft, actualByCategory, driftByCategory]
  );

  const onChange = useCallback(
    (category: string, field: 'targetPercent' | 'bandPercent', value: string) => {
      setDraft(current => ({
        ...current,
        [category]: { ...current[category], [field]: value },
      }));
    },
    [setDraft]
  );

  const onSave = useCallback(async () => {
    setIsSaving(true);
    try {
      await service.saveTargetAllocation(targets);
      await Promise.all([reloadAndReset(), reload()]);
      notify('Target allocation saved', 'success');
    } catch (error) {
      Logger.error('Failed to save target allocation:', error);
      notify(error instanceof Error ? error.message : 'Could not save the allocation', 'error');
    } finally {
      setIsSaving(false);
    }
  }, [service, targets, reloadAndReset, reload, notify]);

  return (
    <TargetAllocationSettingsView
      rows={rows}
      totalPercent={totalPercent}
      issues={issues}
      isDirty={isDirty}
      isSaving={isSaving}
      hasSavedPolicy={hasSavedPolicy}
      currency={baseCurrency}
      onChange={onChange}
      onSave={onSave}
      onRevert={revert}
    />
  );
}
