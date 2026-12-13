import { Box } from '@mui/material';
import { ReactNode } from 'react';
import { Text } from './Text';

export interface LabelledFigureProps {
  label: ReactNode;
  value: ReactNode;
  /** A palette colour for the figure, e.g. gain/loss. */
  color?: string | undefined;
}

/** A figure under its name, as a `StatRow` item reads. */
export function LabelledFigure({ label, value, color }: LabelledFigureProps) {
  return (
    <Box>
      <Text kind="muted">{label}</Text>
      <Text kind="figure" component="div" sx={{ mt: 0.5 }} color={color}>
        {value}
      </Text>
    </Box>
  );
}
