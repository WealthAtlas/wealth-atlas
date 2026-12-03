import { GoalAllocationStepView } from '@/app/components/views/GoalAllocationStepView';
import { GoalBasicsStepView } from '@/app/components/views/GoalBasicsStepView';
import { GoalDraft, GoalMetrics } from '@/app/components/views/GoalDraft';
import { GoalReviewStepView } from '@/app/components/views/GoalReviewStepView';
import { useDraft } from '@/app/utils/useDraft';
import { Asset } from '@/domain/entities/assets/Asset';
import { Goal, IGoal } from '@/domain/entities/goals/Goal';
import { Currency } from '@/domain/entities/shared/Currency';
import { CurrencyConverter } from '@/domain/entities/shared/CurrencyConverter';
import { parseUtcDay, utcDay } from '@/domain/utils/DateUtils';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Step,
  StepLabel,
  Stepper,
  Typography,
} from '@mui/material';
import React, { useEffect, useMemo, useState } from 'react';

export interface GoalFormDialogProps {
  goal?: Goal;
  availableAssets: Asset[];
  /** Codes the user has configured; the picker offers these. */
  currencies: Currency[];
  /**
   * Allocated assets can be in a different currency from the goal being
   * authored, so their values are translated into the goal's currency before
   * they are summed or compared against the target.
   */
  converter: CurrencyConverter;
  open: boolean;
  onClose: () => void;
  onSave: (goalData: IGoal, assetAllocations: { assetId: number; percentage: number }[]) => void;
  isSubmitting: boolean;
}

const steps = ['Basic Details', 'Asset Allocation', 'Review & Save'];

const emptyDraft = (currency: Currency): GoalDraft => ({
  name: '',
  targetAmount: 0,
  maturityDate: '',
  inflationRate: 6, // Default 6%
  currency,
  allocations: [],
});

const draftFrom = (goal: Goal): GoalDraft => ({
  name: goal.name,
  targetAmount: goal.targetAmount,
  maturityDate: goal.maturityDate.toISOString().split('T')[0],
  inflationRate: goal.inflationRate * 100, // Convert to percentage
  currency: goal.currency,
  allocations: goal.allocations.map(allocation => ({
    assetId: allocation.assetId,
    percentage: allocation.allocationPercentage,
  })),
});

export function GoalFormDialog({
  goal,
  availableAssets,
  currencies,
  converter,
  open,
  onClose,
  onSave,
  isSubmitting,
}: GoalFormDialogProps) {
  const [activeStep, setActiveStep] = useState(0);
  // Keyed on the code, not `converter`, which is rebuilt by every currency reload.
  const baseCurrency = converter.getBaseCurrency();
  const initialDraft = useMemo(
    () => (goal ? draftFrom(goal) : emptyDraft(baseCurrency)),
    [goal, baseCurrency]
  );
  const [draft, setDraft] = useDraft(open, initialDraft);
  const { name, targetAmount, maturityDate, inflationRate, currency } = draft;
  const assetAllocations = draft.allocations;
  const updateDraft = (patch: Partial<GoalDraft>) => setDraft(prev => ({ ...prev, ...patch }));

  useEffect(() => {
    if (open) setActiveStep(0);
  }, [open]);

  /** An asset's value, translated into the goal's currency. */
  const inGoalCurrency = (asset: Asset, value: number | undefined) =>
    converter.convert(value || 0, asset.currency, currency);
  const valueAtMaturity = (asset: Asset) =>
    inGoalCurrency(asset, asset.getValueOn(parseUtcDay(maturityDate) ?? new Date(), true));

  // Calculate progress metrics based on current form values
  const computeMetrics = (): GoalMetrics => {
    const currentDate = new Date();
    const goalDate = parseUtcDay(maturityDate) ?? currentDate;
    const yearsToGoal = Math.max(
      0,
      (goalDate.getTime() - currentDate.getTime()) / (1000 * 60 * 60 * 24 * 365.25)
    );

    // Calculate inflation-adjusted target
    const inflatedTargetAmount =
      yearsToGoal > 0
        ? targetAmount * Math.pow(1 + inflationRate / 100, yearsToGoal)
        : targetAmount;

    // Calculate total allocated value from assets
    const totalAllocatedValue = assetAllocations.reduce((sum, allocation) => {
      const asset = availableAssets.find(a => a.id === allocation.assetId);
      if (!asset) return sum;

      return sum + (valueAtMaturity(asset) * allocation.percentage) / 100;
    }, 0);

    // Calculate progress percentage
    const progressPercentage =
      inflatedTargetAmount > 0
        ? Math.min((totalAllocatedValue / inflatedTargetAmount) * 100, 100)
        : 0;

    const calculateMonthlySIP = (
      futureValue: number,
      years: number,
      annualRate: number
    ): number => {
      const monthlyRate = annualRate / 100 / 12;
      const months = years * 12;

      if (monthlyRate === 0) return futureValue / months;

      return (futureValue * monthlyRate) / (Math.pow(1 + monthlyRate, months) - 1);
    };

    // Calculate required monthly SIP (assuming 12% average return)
    const monthlyRequiredSIP =
      yearsToGoal > 0 && inflatedTargetAmount > totalAllocatedValue
        ? calculateMonthlySIP(inflatedTargetAmount - totalAllocatedValue, yearsToGoal, 12)
        : 0;

    return {
      totalAllocatedValue,
      inflatedTargetAmount,
      progressPercentage,
      yearsToGoal,
      monthlyRequiredSIP,
    };
  };
  const progressMetrics = computeMetrics();

  const handleNext = () => {
    setActiveStep(prev => prev + 1);
  };

  const handleBack = () => {
    setActiveStep(prev => prev - 1);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const goalData: IGoal = {
      id: goal?.id,
      name: name.trim(),
      targetAmount,
      maturityDate: utcDay(new Date(maturityDate)),
      inflationRate: inflationRate / 100, // Convert to decimal
      currency,
      createdAt: goal?.createdAt || new Date(),
    };

    onSave(goalData, assetAllocations);
  };

  const isStepValid = (step: number): boolean => {
    switch (step) {
      case 0:
        return !!(name.trim() && targetAmount > 0 && maturityDate && inflationRate >= 0);
      case 1:
        return assetAllocations.length > 0 && assetAllocations.every(a => a.assetId > 0);
      case 2:
        return true;
      default:
        return false;
    }
  };

  return (
    <Dialog open={open} onClose={() => !isSubmitting && onClose()} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="h5">{goal ? 'Edit Goal' : 'Create New Goal'}</Typography>
          {goal && <Chip label="Editing" size="small" color="primary" variant="outlined" />}
        </Box>
      </DialogTitle>

      <DialogContent>
        <Stepper activeStep={activeStep} sx={{ mb: 4 }}>
          {steps.map(label => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {activeStep === 0 && (
          <GoalBasicsStepView
            draft={draft}
            metrics={progressMetrics}
            currencies={currencies}
            onChange={updateDraft}
          />
        )}
        {activeStep === 1 && (
          <GoalAllocationStepView
            allocations={assetAllocations}
            metrics={progressMetrics}
            currency={currency}
            availableAssets={availableAssets}
            currentValue={asset => inGoalCurrency(asset, asset.getValue())}
            onChange={allocations => updateDraft({ allocations })}
          />
        )}
        {activeStep === 2 && (
          <GoalReviewStepView
            draft={draft}
            metrics={progressMetrics}
            availableAssets={availableAssets}
            valueAtMaturity={valueAtMaturity}
          />
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>

        {activeStep > 0 && <Button onClick={handleBack}>Back</Button>}

        {activeStep < steps.length - 1 ? (
          <Button variant="contained" onClick={handleNext} disabled={!isStepValid(activeStep)}>
            Next
          </Button>
        ) : (
          <Button
            variant="contained"
            onClick={handleSubmit}
            disabled={isSubmitting || !isStepValid(activeStep)}
          >
            {isSubmitting ? 'Saving...' : 'Save Goal'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
