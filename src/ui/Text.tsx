import { Typography, TypographyProps } from '@mui/material';
import { ElementType } from 'react';

const KINDS = {
  title: { variant: 'h6', color: undefined },
  subtitle: { variant: 'subtitle1', color: undefined },
  body: { variant: 'body2', color: undefined },
  muted: { variant: 'body2', color: 'text.secondary' },
  hint: { variant: 'caption', color: 'text.secondary' },
  figure: { variant: 'h5', color: undefined },
  headline: { variant: 'h2', color: undefined },
  display: { variant: 'h1', color: undefined },
} as const;

export type TextProps = Omit<TypographyProps, 'variant'> & {
  kind?: keyof typeof KINDS;
  component?: ElementType;
};

/** The one way to set words: a kind says what they are, and the look follows. */
export function Text({ kind = 'body', color, ...props }: TextProps) {
  return <Typography {...props} variant={KINDS[kind].variant} color={color ?? KINDS[kind].color} />;
}
