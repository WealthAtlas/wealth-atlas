import { useMemo } from 'react';
import { useDraft } from '@/ui/useDraft';
import { useSave } from '@/ui/useSave';
import { issueFor } from '@/shared/ValidationIssue';
import { Asset } from './Asset';
import { AssetService } from './AssetService';
import { validateAsset } from './EntityValidators';
import { YearEndValuesFormDialog } from './YearEndValuesFormDialog';

export interface YearEndValuesFormContainerProps {
  open: boolean;
  asset: Asset;
  onClose: () => void;
}

/** Blank years are left out, which removes them. */
function toValues(texts: Record<string, string>): Record<string, number> {
  return Object.fromEntries(
    Object.entries(texts)
      .filter(([, text]) => text.trim() !== '')
      .map(([year, text]) => [year, Number(text)])
  );
}

export function YearEndValuesFormContainer({
  open,
  asset,
  onClose,
}: YearEndValuesFormContainerProps) {
  const years = useMemo(() => asset.getYearEndYears(new Date()), [asset]);
  const initial = useMemo(
    () =>
      Object.fromEntries(
        years.map(year => [String(year), asset.yearEndValues[String(year)]?.toString() ?? ''])
      ),
    [asset, years]
  );
  const [texts, setTexts] = useDraft(open, initial);
  const assetService = useMemo(() => new AssetService(), []);
  const { isSubmitting, save } = useSave(onClose, 'year-end values');
  const values = toValues(texts);
  const error = issueFor(validateAsset({ ...asset, yearEndValues: values }), 'yearEndValues');

  return (
    <YearEndValuesFormDialog
      open={open}
      assetName={asset.name}
      currency={asset.currency}
      years={years}
      values={texts}
      error={error}
      isSubmitting={isSubmitting}
      onChange={(year, text) => setTexts({ ...texts, [String(year)]: text })}
      onClose={onClose}
      onSubmit={() => save(() => assetService.setYearEndValues(asset.id!, values))}
    />
  );
}
