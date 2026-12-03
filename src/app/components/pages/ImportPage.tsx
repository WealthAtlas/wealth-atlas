import { PageShell } from '@/app/components/common/PageShell';

import { Box, CircularProgress, Stack, Step, StepLabel, Stepper, Typography } from '@mui/material';
import { ReactNode } from 'react';

export type ImportStep = 'source' | 'analysing' | 'review' | 'done';

const STEP_ORDER: ImportStep[] = ['source', 'analysing', 'review', 'done'];
const STEP_LABELS: Record<ImportStep, string> = {
  source: 'File',
  analysing: 'Analyse',
  review: 'Review',
  done: 'Done',
};

export interface ImportPageProps {
  step: ImportStep;
  providerHost: string;
  onCancelAnalysis: () => void;
  children: ReactNode;
}

export function ImportPage(props: ImportPageProps) {
  const activeStep = STEP_ORDER.indexOf(props.step);

  return (
    <PageShell title="Import statement">
      <Box sx={{ maxWidth: 960 }}>
        <Stepper activeStep={activeStep} sx={{ mb: 3 }}>
          {STEP_ORDER.map(step => (
            <Step key={step}>
              <StepLabel>{STEP_LABELS[step]}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {props.step === 'analysing' ? (
          <Stack spacing={2} alignItems="center" sx={{ py: 6 }}>
            <CircularProgress />
            <Typography variant="body2" color="text.secondary">
              Reading your file with {props.providerHost}…
            </Typography>
            <Typography
              variant="caption"
              color="primary"
              sx={{ cursor: 'pointer' }}
              onClick={props.onCancelAnalysis}
            >
              Cancel
            </Typography>
          </Stack>
        ) : (
          props.children
        )}
      </Box>
    </PageShell>
  );
}
