import { alpha, CSSObject, Theme } from '@mui/material/styles';

/** Paper left in the glass: `thin` for bars and strips, `thick` where a list must be read over a page. */
const GLASS = {
  thin: { opacity: 0.64, blur: 20 },
  thick: { opacity: 0.88, blur: 32 },
} as const;

/**
 * Frosted paper that shows what passes behind it. Solid wherever the browser cannot blur or the
 * device asks for less transparency, because unblurred text behind text is unreadable.
 */
export function glass(theme: Theme, kind: keyof typeof GLASS): CSSObject {
  const { opacity, blur } = GLASS[kind];
  const filter = `blur(${blur}px) saturate(160%)`;
  const paper = theme.palette.background.paper;
  // Overrides, not one `not (…)` condition: a browser that knows neither query must get the glass.
  const solid = { backgroundColor: paper, WebkitBackdropFilter: 'none', backdropFilter: 'none' };
  return {
    backgroundColor: paper,
    '@supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))': {
      backgroundColor: alpha(paper, opacity),
      WebkitBackdropFilter: filter,
      backdropFilter: filter,
    },
    '@media (prefers-reduced-transparency: reduce)': solid,
    '@media (prefers-contrast: more)': solid,
  };
}

/**
 * Still light behind every page, in the map's sea, relief and vegetation. Decoration only, so it
 * has its own tints rather than the palette's: pale on paper and deep on ink, which is what keeps
 * text and gain colours at AA on top (`surfaces.test.ts`).
 */
export const GLOWS = {
  light: { opacity: 0.8, sea: '#CFF1FB', relief: '#FFE8C2', vegetation: '#DCF3E6' },
  dark: { opacity: 0.26, sea: '#17607C', relief: '#6B4C14', vegetation: '#16483A' },
} as const;

export function ambientLight(theme: Theme): CSSObject {
  const { opacity, sea, relief, vegetation } = GLOWS[theme.palette.mode];
  const glow = (color: string, at: string) =>
    `radial-gradient(${at}, ${alpha(color, opacity)}, ${alpha(color, 0)})`;
  return {
    backgroundColor: theme.palette.background.default,
    backgroundImage: [
      glow(sea, '56rem 32rem at 24% -4rem'),
      glow(relief, '40rem 28rem at 100% 0'),
      glow(vegetation, '48rem 28rem at 64% 28rem'),
    ].join(', '),
  };
}
