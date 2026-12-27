import { getContrastRatio } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';
import { GLOWS } from './surfaces';
import { buildTheme } from './theme';

const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

/** `color` laid over `ground` at `opacity`. */
function over(ground: number[], color: string, opacity: number): number[] {
  return channels(color).map((channel, i) => channel * opacity + ground[i] * (1 - opacity));
}

describe('ambientLight', () => {
  it.each(['light', 'dark'] as const)('keeps every %s text colour at AA on the glows', mode => {
    const { background, success, error, warning, text } = buildTheme(mode).palette;
    const { opacity, sea, relief, vegetation } = GLOWS[mode];
    // The worst ground: the brightest point of all three glows on top of each other.
    const ground = [vegetation, relief, sea].reduce(
      (below, color) => over(below, color, opacity),
      channels(background.default)
    );
    const rgb = `rgb(${ground.map(Math.round).join(', ')})`;
    for (const color of [text.primary, text.secondary, success.main, error.main, warning.main]) {
      expect(getContrastRatio(color, rgb), color).toBeGreaterThanOrEqual(4.5);
    }
  });
});
