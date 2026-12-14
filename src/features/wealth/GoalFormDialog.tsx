import { GoalAllocationStepView } from './GoalAllocationStepView';
import { GoalBasicsStepView } from './GoalBasicsStepView';
import { GoalDraft, GoalMetrics } from './GoalDraft';
import { GoalReviewStepView } from './GoalReviewStepView';
import { useDraft } from '@/ui/useDraft';
import { Asset } from './Asset';
import { Allocation } from './Allocation';
import { Goal, IGoal } from './Goal';
import { computeGoalProgress, projectedAssetValue, sharesByAsset } from './GoalService';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { Step, StepLabel, Stepper } from '@mui/material';
import { FormDialog } from '@/ui/FormDialog';
import { isValid, ValidationIssue } from '@/shared/ValidationIssue';
import { validateGoal } from './EntityValidators';
import { useEffect, useMemo, useState } from 'react';

export interface GoalFormDialogProps {
  goal?: Goal;
  availableAssets: Asset[];
  /** Every saved goal, this one included; the allocation step says which others use each asset. */
  goals: Goal[];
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
  maturityDate: undefined,
  inflationRate: 6, // Default 6%
  currency,
  allocations: [],
});

const draftFrom = (goal: Goal): GoalDraft => ({
  name: goal.name,
  targetAmount: goal.targetAmount,
  maturityDate: goal.maturityDate,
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
  goals,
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

  // The same figures the goal card shows, computed by the same functions on a
  // goal built from the draft, in the goal's currency.
  const preview = useMemo(
    () =>
      new Goal({
        id: goal?.id,
        name: name || 'Draft',
        targetAmount,
        maturityDate: maturityDate ?? new Date(),
        inflationRate: inflationRate / 100,
        currency,
        createdAt: goal?.createdAt ?? new Date(),
        assetAllocations: assetAllocations.flatMap(allocation => {
          const asset = availableAssets.find(candidate => candidate.id === allocation.assetId);
          return asset
            ? [
                new Allocation({
                  id: undefined,
                  assetId: allocation.assetId,
                  goalId: goal?.id ?? 0,
                  allocationPercentage: allocation.percentage,
                  asset,
                }),
              ]
            : [];
        }),
      }),
    [
      goal,
      name,
      targetAmount,
      maturityDate,
      inflationRate,
      currency,
      assetAllocations,
      availableAssets,
    ]
  );
  const valueAtMaturity = (asset: Asset) => projectedAssetValue(asset, preview, converter);
  const otherShares = useMemo(
    () => sharesByAsset(goals, goal?.id, converter, currency),
    [goals, goal?.id, converter, currency]
  );

  const progressMetrics = useMemo((): GoalMetrics => {
    const progress = computeGoalProgress(preview, converter);
    return {
      totalAllocatedValue: progress.projectedValue,
      inflatedTargetAmount: progress.inflationAdjustedTarget,
      progressPercentage: Math.min(progress.progressPercentage, 100),
      yearsToGoal: progress.yearsToMaturity,
      monthlyRequiredSIP: progress.monthlyNeeded,
      assumedReturn: progress.assumedReturn,
      drifts: progress.drifts,
      unratedCurrencies: progress.unratedCurrencies,
    };
  }, [preview, converter]);

  const handleNext = () => {
    setActiveStep(prev => prev + 1);
  };

  const handleBack = () => {
    setActiveStep(prev => prev - 1);
  };

  const handleSubmit = () => {
    if (!maturityDate) return;

    const goalData: IGoal = {
      id: goal?.id,
      name: name.trim(),
      targetAmount,
      maturityDate,
      inflationRate: inflationRate / 100, // Convert to decimal
      currency,
      createdAt: goal?.createdAt || new Date(),
    };

    onSave(goalData, assetAllocations);
  };

  const basicsIssues = validateGoal({
    id: goal?.id,
    name,
    targetAmount,
    // The validator is what rejects a missing date.
    maturityDate: maturityDate!,
    inflationRate: inflationRate / 100,
    currency,
    createdAt: goal?.createdAt ?? new Date(),
  });
  const allocationIssues: ValidationIssue[] =
    assetAllocations.length > 0 && assetAllocations.every(a => a.assetId > 0)
      ? []
      : [{ field: 'allocations', message: 'Choose an asset for each allocation' }];
  const stepIssues = [basicsIssues, allocationIssues, []][activeStep] ?? [];
  const isLastStep = activeStep === steps.length - 1;

  return (
    <FormDialog
      open={open}
      title={goal ? 'Edit Goal' : 'Create New Goal'}
      {...(goal && { tag: 'Editing' })}
      canSubmit={isValid(stepIssues)}
      issues={stepIssues}
      {...(activeStep > 0 && { onBack: handleBack })}
      submitLabel={isLastStep ? 'Save Goal' : 'Next'}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={isLastStep ? handleSubmit : handleNext}
    >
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
          issues={basicsIssues}
          onChange={updateDraft}
        />
      )}
      {activeStep === 1 && (
        <GoalAllocationStepView
          allocations={assetAllocations}
          metrics={progressMetrics}
          currency={currency}
          availableAssets={availableAssets}
          valueAtMaturity={valueAtMaturity}
          otherShares={otherShares}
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
    </FormDialog>
  );
}
