import { useCurrency } from '@/ui/CurrencyContext';
import { useNotification } from '@/ui/NotificationContext';
import { TargetAllocationRow, TargetAllocationSettingsView } from './TargetAllocationSettingsView';
import { useLoaded } from '@/ui/useLoaded';
import { useSavedDraft } from '@/ui/useSavedDraft';
import { IAssetClass } from '@/shared/Settings';
import {
  AllocationDrift,
  DriftRow,
  AllocationPolicyService,
  validateAssetClasses,
} from '@/features/wealth';
import { Logger } from '@/shared/Logger';
import { round } from '@/shared/MoneyFormat';
import { useCallback, useMemo, useState } from 'react';

/** A class as typed: a blank target keeps it out of the policy, a blank band uses the default. */
type Draft = { category: string; targetPercent: string; bandPercent: string }[];

const NO_DRAFT: Draft = [];

function toDraft(classes: IAssetClass[]): Draft {
  return classes.map(({ category, targetPercent, bandPercent }) => ({
    category,
    targetPercent: String(targetPercent ?? ''),
    bandPercent: String(bandPercent ?? ''),
  }));
}

function isSameDraft(a: Draft, b: Draft): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function toClasses(draft: Draft): IAssetClass[] {
  return draft.map(({ category, targetPercent, bandPercent }) => ({
    category,
    ...(targetPercent !== '' && { targetPercent: Number(targetPercent) }),
    ...(targetPercent !== '' && bandPercent !== '' && { bandPercent: Number(bandPercent) }),
  }));
}

const EMPTY = { inUse: [] as string[], drift: undefined as AllocationDrift | undefined };

export function TargetAllocationSettingsContainer() {
  const { converter, baseCurrency } = useCurrency();
  const { notify } = useNotification();
  const service = useMemo(() => new AllocationPolicyService(), []);

  // What the list is checked and measured against; the editor works on a draft of the list alone.
  const [saved, reload] = useLoaded(
    useCallback(
      async () => ({
        inUse: await service.getClassesInUse(),
        drift: await service.getDrift(converter),
      }),
      [service, converter]
    ),
    EMPTY,
    'target allocation'
  );
  const { draft, setDraft, isDirty, revert, reloadAndReset } = useSavedDraft(
    useCallback(async () => toDraft(await service.getAssetClasses()), [service]),
    NO_DRAFT,
    'asset classes',
    isSameDraft
  );
  const { drift, inUse } = saved;
  const [newClass, setNewClass] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const classes = useMemo(() => toClasses(draft), [draft]);

  // Checked on every change, so a problem is visible before saving rather than after a refusal.
  const issues = useMemo(
    () => (isDirty ? validateAssetClasses(classes, inUse).map(issue => issue.message) : []),
    [isDirty, classes, inUse]
  );

  const totalPercent = useMemo(
    () => round(classes.reduce((sum, { targetPercent }) => sum + (targetPercent ?? 0), 0)),
    [classes]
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
      draft.map(entry => ({
        ...entry,
        actualPercent: actualByCategory.get(entry.category),
        drift: driftByCategory.get(entry.category),
      })),
    [draft, actualByCategory, driftByCategory]
  );

  const onChange = useCallback(
    (category: string, field: 'targetPercent' | 'bandPercent', value: string) =>
      setDraft(current =>
        current.map(entry => (entry.category === category ? { ...entry, [field]: value } : entry))
      ),
    [setDraft]
  );

  const onAdd = () => {
    setDraft(current => [
      ...current,
      { category: newClass.trim(), targetPercent: '', bandPercent: '' },
    ]);
    setNewClass('');
  };

  const canAdd =
    newClass.trim() !== '' &&
    !draft.some(entry => entry.category.toLowerCase() === newClass.trim().toLowerCase());

  const onSave = useCallback(async () => {
    setIsSaving(true);
    try {
      await service.saveAssetClasses(classes);
      await Promise.all([reloadAndReset(), reload()]);
      notify('Target allocation saved', 'success');
    } catch (error) {
      Logger.error('Failed to save target allocation:', error);
      notify(error instanceof Error ? error.message : 'Could not save the allocation', 'error');
    } finally {
      setIsSaving(false);
    }
  }, [service, classes, reloadAndReset, reload, notify]);

  return (
    <TargetAllocationSettingsView
      rows={rows}
      totalPercent={totalPercent}
      issues={issues}
      isDirty={isDirty}
      isSaving={isSaving}
      hasSavedPolicy={drift !== undefined}
      currency={baseCurrency}
      onChange={onChange}
      newClass={newClass}
      canAdd={canAdd}
      onNewClassChange={setNewClass}
      onAdd={onAdd}
      onRemove={category =>
        setDraft(current => current.filter(entry => entry.category !== category))
      }
      onSave={onSave}
      onRevert={revert}
    />
  );
}
