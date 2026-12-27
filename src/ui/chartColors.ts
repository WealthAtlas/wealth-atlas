import { Theme } from '@mui/material/styles';

/**
 * Chart series colours, in the order a chart should use them: the map's water,
 * vegetation and relief, kept distinguishable from each other in both modes.
 * Charts take colours as plain strings, so the series live here beside the palette.
 */
const SERIES = {
  light: ['#2B6F8E', '#3F8B5F', '#B88A2E', '#6B67A6', '#B5584F', '#7E9A3E', '#A5527F', '#8A6A4E'],
  dark: ['#6FB0CC', '#73BF8E', '#E0B45E', '#A09CDC', '#E58A80', '#A8C46A', '#D98BB8', '#C4A07E'],
};

export function chartColors(theme: Theme): string[] {
  return SERIES[theme.palette.mode];
}

/**
 * Room for one line of labels. The default 25 leaves them 16px and Manrope needs 17, so every
 * label vanished whenever the font had loaded before the chart measured it.
 */
export const X_AXIS_HEIGHT = 32;
