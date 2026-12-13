import { useMemo } from 'react';
import { useDraft } from '@/ui/useDraft';
import { useSave } from '@/ui/useSave';
import { issueFor } from '@/shared/ValidationIssue';
import { round } from '@/shared/MoneyFormat';
import { Asset } from './Asset';
import { AssetService } from './AssetService';
import { validateAsset } from './EntityValidators';
import { YearEndValuesFormDialog } from './YearEndValuesFormDialog';

export interface YearEndValuesFormContainerProps {
  open: boolean;
  asset: Asset;
  onClose: () => void;
}

/** A price per unit typed for a year; never stored, only fills in that year's total. */
const NO_PRICES: Record<string, number | undefined> = {};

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
  const [prices, setPrices] = useDraft(open, NO_PRICES);
  // Units held on each 31 Dec; a year with none gets no price-per-unit field.
  const units = useMemo(
    () =>
      Object.fromEntries(
        years.map(year => [String(year), asset.getUnitsOn(new Date(Date.UTC(year, 11, 31)))])
      ),
    [asset, years]
  );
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
      units={units}
      prices={prices}
      error={error}
      isSubmitting={isSubmitting}
      onChange={(year, text) => setTexts({ ...texts, [String(year)]: text })}
      onPriceChange={(year, price) => {
        const key = String(year);
        setPrices({ ...prices, [key]: price });
        const held = units[key];
        if (price !== undefined && held) setTexts({ ...texts, [key]: String(round(price * held)) });
      }}
      onClose={onClose}
      onSubmit={() => save(() => assetService.setYearEndValues(asset.id!, values))}
    />
  );
}
