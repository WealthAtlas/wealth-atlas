import { Alert, Box, Stack } from '@mui/material';
import { ReactNode } from 'react';
import { IScheduleBase } from '@/shared/AbstractSchedule';
import { formatFrequency, Frequency } from '@/shared/Frequency';
import { issueFor, ValidationIssue } from '@/shared/ValidationIssue';
import { DateField } from './DateField';
import { ScheduleDurationFields } from './ScheduleDurationFields';
import { SelectField } from './SelectField';
import { Text } from './Text';
import { UIUtils } from './UIUtils';

export interface ScheduleFieldsProps {
  schedule: IScheduleBase;
  /** Plural noun for one occurrence: "investments", "EMI payments". */
  occurrenceNoun: string;
  issues: ValidationIssue[];
  onChange: (patch: Partial<IScheduleBase>) => void;
  /** What each occurrence moves, e.g. "₹5,000 a month"; undefined until an amount is typed. */
  summary: string | undefined;
  /** The amount row, which is the only part a SIP and an EMI ask differently. */
  children: ReactNode;
}

/** The timing half of a SIP or EMI form, so both schedules are entered and edited alike. */
export function ScheduleFields({
  schedule,
  occurrenceNoun,
  issues,
  onChange,
  summary,
  children,
}: ScheduleFieldsProps) {
  return (
    <Stack spacing={3}>
      {schedule.id !== undefined && (
        <Alert severity="info">
          Changes apply from the next instalment. Past records stay as they are.
        </Alert>
      )}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <DateField
          label="Start Date"
          value={schedule.startDate}
          onValueChange={startDate => startDate && onChange({ startDate })}
          required
          fullWidth
          errorText={issueFor(issues, 'startDate')}
          helperText={`When the ${occurrenceNoun} begin`}
        />
        <SelectField
          label="Frequency"
          value={schedule.frequency}
          onValueChange={frequency => onChange({ frequency })}
          options={Object.values(Frequency).map(value => ({
            value,
            label: formatFrequency(value),
          }))}
          required
          fullWidth
          errorText={issueFor(issues, 'frequency')}
          helperText="How often it repeats"
        />
      </Stack>

      <ScheduleDurationFields
        startDate={schedule.startDate}
        endDate={schedule.endDate}
        frequency={schedule.frequency}
        occurrenceNoun={occurrenceNoun}
        errorText={issueFor(issues, 'endDate')}
        onEndDateChange={endDate => onChange({ endDate })}
      />

      {children}

      {summary && (
        <Box sx={{ bgcolor: 'action.hover', p: 2, borderRadius: 1 }}>
          <Text kind="muted" gutterBottom>
            Schedule summary:
          </Text>
          <Text fontWeight="medium">{summary}</Text>
          <Text kind="muted">
            Starting from {UIUtils.formatDate(schedule.startDate)}
            {schedule.endDate && ` until ${UIUtils.formatDate(schedule.endDate)}`}
          </Text>
        </Box>
      )}
    </Stack>
  );
}
