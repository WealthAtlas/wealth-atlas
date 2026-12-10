import { Currency } from '@/shared/Currency';
import { CurrencyExchange } from '@mui/icons-material';
import {
  Alert,
  AlertTitle,
  Button,
  Divider,
  FormControl,
  FormHelperText,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

export interface CurrencySettingsViewProps {
  primaryCurrency: Currency;
  /** What every rate is quoted in; fixed once a rate is stored. */
  rateCurrency: Currency;
  currencies: Currency[];
  /** Per currency, the closed years with no stored average rate. */
  missingRateYears: Partial<Record<Currency, number[]>>;
  /** The whole configuration as JSON text, which is what the user edits. */
  config: string;
  configIssues: string[];
  isDirty: boolean;
  isSaving: boolean;
  onPrimaryCurrencyChange: (currency: Currency) => void;
  onConfigChange: (config: string) => void;
  onSaveConfig: () => void;
  onRevertConfig: () => void;
  /** Gives every currency without a rate script the keyless daily one. */
  onUseLiveRates: () => void;
}

export function CurrencySettingsView({
  primaryCurrency,
  rateCurrency,
  currencies,
  missingRateYears,
  config,
  configIssues,
  isDirty,
  isSaving,
  onPrimaryCurrencyChange,
  onConfigChange,
  onSaveConfig,
  onRevertConfig,
  onUseLiveRates,
}: CurrencySettingsViewProps) {
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
      <Stack spacing={2}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <CurrencyExchange color="primary" />
          <Typography variant="h6">Currency</Typography>
        </Stack>

        <Typography variant="body2" color="text.secondary">
          Every total that spans more than one holding — your dashboard, assets, loans and goals —
          is reported in the primary currency. Change it any time; no stored figure changes.
          Individual assets and loans keep the currency you entered them in. Expenses are never
          converted: spending is shown in the currency it was paid in.
        </Typography>

        <FormControl fullWidth>
          <InputLabel>Primary currency</InputLabel>
          <Select
            value={primaryCurrency}
            label="Primary currency"
            // Unsaved rates are read in the rate currency, which may move with the primary.
            disabled={isSaving || isDirty}
            onChange={event => onPrimaryCurrencyChange(event.target.value as Currency)}
          >
            {currencies.map(currency => (
              <MenuItem key={currency} value={currency}>
                {currency}
              </MenuItem>
            ))}
          </Select>
          {isDirty && <FormHelperText>Save or revert the rates below first.</FormHelperText>}
        </FormControl>

        <Divider />

        <Typography variant="subtitle2">Currencies and rates</Typography>
        <Typography variant="body2" color="text.secondary">
          Add a currency by putting its ISO code in <code>currencies</code>, and give it a rate: how
          many {rateCurrency} one unit is worth. Rates stay in {rateCurrency} whatever the primary
          currency, so the primary currency needs a rate too. A rate can also be{' '}
          <code>{'{ "rate": 88.42, "script": "…" }'}</code>, where the script exports{' '}
          <code>getValue()</code> and is re-run daily. Add each closed year&apos;s average rate as{' '}
          <code>{'"byYear": { "2023": 102.68 }'}</code>: what you paid converts at the rate of its
          year, what you hold at today&apos;s.
        </Typography>

        <TextField
          value={config}
          onChange={event => onConfigChange(event.target.value)}
          error={configIssues.length > 0}
          multiline
          minRows={8}
          fullWidth
          spellCheck={false}
          inputProps={{ style: { fontFamily: 'monospace', fontSize: '0.85rem' } }}
        />

        {configIssues.length > 0 && (
          <Alert severity="error">
            <AlertTitle>Nothing saved yet</AlertTitle>
            <Stack component="ul" sx={{ pl: 2, m: 0 }} spacing={0.5}>
              {configIssues.map(issue => (
                <li key={issue}>
                  <Typography variant="body2">{issue}</Typography>
                </li>
              ))}
            </Stack>
          </Alert>
        )}

        <Stack direction="row" spacing={1}>
          <Button
            variant="contained"
            onClick={onSaveConfig}
            disabled={!isDirty || isSaving || configIssues.length > 0}
          >
            Save
          </Button>
          <Button onClick={onRevertConfig} disabled={!isDirty || isSaving}>
            Revert
          </Button>
          <Button onClick={onUseLiveRates} disabled={isDirty || isSaving} sx={{ ml: 'auto' }}>
            Use live rates
          </Button>
        </Stack>
        <Typography variant="body2" color="text.secondary">
          <strong>Use live rates</strong> gives every currency without a script one that fetches the
          day&apos;s European Central Bank rate (no key needed; about 30 major currencies, INR among
          them). Only today&apos;s rate is kept.
        </Typography>

        {Object.keys(missingRateYears).length > 0 && (
          <Alert severity="info">
            <AlertTitle>Yearly rates missing</AlertTitle>
            <Typography variant="body2">
              These years use an estimate between the nearest known years (today&apos;s rate counts
              as this year&apos;s). Add them under <code>byYear</code>, or ask Claude to fill them.
            </Typography>
            <Stack component="ul" sx={{ pl: 2, m: 0, mt: 1 }} spacing={0.5}>
              {Object.entries(missingRateYears).map(([currency, years]) => (
                <li key={currency}>
                  <Typography variant="body2">
                    {currency}: {yearRanges(years ?? [])}
                  </Typography>
                </li>
              ))}
            </Stack>
          </Alert>
        )}

        <Alert severity="info" variant="outlined">
          A currency with no rate contributes zero to every total, and the pages that aggregate say
          so — it is never guessed at 1:1.
        </Alert>
      </Stack>
    </Paper>
  );
}

/** [2016, 2017, 2018, 2021] reads "2016–2018, 2021". */
function yearRanges(years: number[]): string {
  const runs: number[][] = [];
  for (const year of years) {
    const run = runs[runs.length - 1];
    if (run && run[run.length - 1] === year - 1) run.push(year);
    else runs.push([year]);
  }
  return runs
    .map(run => (run.length > 1 ? `${run[0]}–${run[run.length - 1]}` : `${run[0]}`))
    .join(', ');
}
