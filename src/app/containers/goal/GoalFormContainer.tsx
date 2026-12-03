import { useNotification } from '@/app/components/providers/NotificationContext';
import { useSave } from '@/app/utils/useSave';
import { GoalFormDialog } from '@/app/components/dialogs/GoalFormDialog';
import { useCurrency } from '@/app/components/providers/CurrencyContext';
import { Asset } from '@/domain/entities/assets/Asset';
import { Goal, IGoal } from '@/domain/entities/goals/Goal';
import { AssetService } from '@/domain/services/AssetService';
import { GoalService } from '@/domain/services/GoalService';
import { Logger } from '@/domain/utils/Logger';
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
  const goalService = React.useMemo(() => new GoalService(), []);
  const assetService = React.useMemo(() => new AssetService(), []);

  const loadAssets = useCallback(async () => {
    try {
      const assets = await assetService.getAssets();
      setAvailableAssets(assets);
    } catch (error) {
      Logger.error('Failed to load assets:', error);
      notify('Could not load your assets to allocate', 'error');
    }
  }, [assetService, notify]);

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
      converter={converter}
      open={open}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSave={handleSave}
    />
  );
}
