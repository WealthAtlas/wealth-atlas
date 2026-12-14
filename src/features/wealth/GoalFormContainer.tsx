import { useNotification } from '@/ui/NotificationContext';
import { useSave } from '@/ui/useSave';
import { GoalFormDialog } from './GoalFormDialog';
import { useCurrency } from '@/ui/CurrencyContext';
import { Asset } from './Asset';
import { Goal, IGoal } from './Goal';
import { AssetService } from './AssetService';
import { GoalService } from './GoalService';
import { Logger } from '@/shared/Logger';
import React, { useCallback, useEffect, useState } from 'react';

export interface GoalFormContainerProps {
  goalToEdit?: Goal;
  open: boolean;
  onClose: () => void;
}

export function GoalFormContainer({ goalToEdit, open, onClose }: GoalFormContainerProps) {
  const { converter, currencies } = useCurrency();
  const { notify } = useNotification();
  const [availableAssets, setAvailableAssets] = useState<Asset[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const goalService = React.useMemo(() => new GoalService(), []);
  const assetService = React.useMemo(() => new AssetService(), []);

  const loadAssets = useCallback(async () => {
    try {
      const assets = await assetService.getAssets();
      setAvailableAssets(assets);
      setGoals(await goalService.getAllGoals(assets));
    } catch (error) {
      Logger.error('Failed to load assets:', error);
      notify('Could not load your assets and goals to allocate', 'error');
    }
  }, [assetService, goalService, notify]);

  useEffect(() => {
    if (open) {
      loadAssets();
    }
  }, [open, loadAssets]);

  const { isSubmitting, save } = useSave(onClose, 'goal');

  const handleSave = (
    goalData: IGoal,
    assetAllocations: { assetId: number; percentage: number }[]
  ) =>
    save(() =>
      goalToEdit
        ? goalService.updateGoal(goalToEdit.id!, goalData, assetAllocations)
        : goalService.createGoal(goalData, assetAllocations)
    );

  return (
    <GoalFormDialog
      currencies={currencies}
      goal={goalToEdit}
      availableAssets={availableAssets}
      goals={goals}
      converter={converter}
      open={open}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSave={handleSave}
    />
  );
}
